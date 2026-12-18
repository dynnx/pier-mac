use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use edge_tts_rust::{Boundary, EdgeTtsClient, SpeakOptions, SynthesisEvent, SynthesisResult};
use futures_util::{stream::FuturesUnordered, StreamExt};
use serde::Serialize;
use std::{
    collections::HashMap,
    future::Future,
    sync::{Mutex, OnceLock},
    time::Duration,
};
use tauri::ipc::Channel;
use tokio_util::sync::CancellationToken;

const MAX_CHAPTER_CHARS: usize = 500_000;
const MAX_CHUNK_BYTES: usize = 3_600;
const OUTPUT_FORMAT: &str = "audio-24khz-48kbitrate-mono-mp3";

/// Plain voices answer in about a second. The "Multilingual" ones are made at
/// roughly the speed they are spoken, with pauses of several seconds. A request
/// can also hang, so nothing here may wait on one connection forever.
const MAX_ATTEMPTS: usize = 4;
const FIRST_AUDIO_LIMIT: Duration = Duration::from_secs(12);
const STALL_LIMIT: Duration = Duration::from_secs(8);

/// rustls 0.23 needs a process-wide crypto provider before the first TLS
/// handshake; the client crate does not install one itself.
fn install_tls_provider() {
    let _ = rustls::crypto::ring::default_provider().install_default();
}

fn jobs() -> &'static Mutex<HashMap<String, CancellationToken>> {
    static JOBS: OnceLock<Mutex<HashMap<String, CancellationToken>>> = OnceLock::new();
    JOBS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn valid_request_id(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 96
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EBookTtsProgress {
    completed: usize,
    total: usize,
    percent: u8,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EBookWordBoundary {
    offset_ms: f64,
    duration_ms: f64,
    text: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EBookTtsResult {
    audio_base64: String,
    boundaries: Vec<EBookWordBoundary>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EBookTtsVoice {
    id: String,
    locale: String,
    gender: String,
    name: String,
}

#[tauri::command]
pub async fn ebook_tts_voices() -> Result<Vec<EBookTtsVoice>, String> {
    install_tls_provider();
    let client = EdgeTtsClient::new().map_err(|error| format!("voice list client: {error}"))?;
    let voices = client
        .list_voices()
        .await
        .map_err(|error| format!("Could not load Edge TTS voices: {error}"))?;
    Ok(voices
        .into_iter()
        .map(|voice| EBookTtsVoice {
            id: voice.short_name,
            locale: voice.locale,
            gender: voice.gender,
            name: voice.friendly_name.unwrap_or(voice.name),
        })
        .collect())
}

fn valid_voice(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 96
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

fn valid_locale(value: &str) -> bool {
    (2..=24).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphabetic() || byte == b'-')
}

fn chapter_chunks(text: &str) -> Vec<&str> {
    let mut chunks = Vec::new();
    let mut start = 0;
    while start < text.len() {
        let mut end = (start + MAX_CHUNK_BYTES).min(text.len());
        while end > start && !text.is_char_boundary(end) {
            end -= 1;
        }
        if end < text.len() {
            let window = &text[start..end];
            if let Some(split) = window
                .rmatch_indices(|character: char| {
                    character.is_whitespace() || matches!(character, '.' | '!' | '?' | '؟' | '؛')
                })
                .map(|(index, character)| index + character.len())
                .find(|index| *index >= MAX_CHUNK_BYTES / 2)
            {
                end = start + split;
            }
        }
        let chunk = text[start..end].trim();
        if !chunk.is_empty() {
            chunks.push(chunk);
        }
        start = end;
        while start < text.len() {
            let Some(character) = text[start..].chars().next() else {
                break;
            };
            if !character.is_whitespace() {
                break;
            }
            start += character.len_utf8();
        }
    }
    chunks
}

/// How long the service may stay silent before a second connection is tried.
/// Slow voices pause for up to six seconds, and extra connections slow them more.
const SECOND_TRY_AFTER: Duration = Duration::from_millis(6_500);

/// How long all the tries for one piece of text may take together.
fn give_up_after(chunk_len: usize) -> Duration {
    Duration::from_millis(20_000 + chunk_len as u64 * 60)
}

/// Runs `attempt`, starting another one when the first fails or stays silent,
/// and returns whichever finishes first. The others are dropped. `silent_for`
/// says how long ago audio last arrived, so steady work is left alone.
async fn first_to_finish<T, F, Fut>(
    attempt: F,
    silent_for: impl Fn() -> Option<Duration>,
    patience: Duration,
    limit: Duration,
) -> Result<T, String>
where
    F: Fn() -> Fut,
    Fut: Future<Output = Result<T, String>>,
{
    let race = async {
        let mut running = FuturesUnordered::new();
        running.push(attempt());
        let mut started = 1;
        let mut next_try = tokio::time::Instant::now() + patience;
        loop {
            tokio::select! {
                Some(result) = running.next() => match result {
                    Ok(value) => return Ok(value),
                    Err(error) => {
                        if started >= MAX_ATTEMPTS {
                            if running.is_empty() {
                                return Err(error);
                            }
                        } else {
                            // Failed outright: don't wait out the patience, but
                            // leave the service a moment.
                            next_try = next_try
                                .min(tokio::time::Instant::now() + Duration::from_millis(400));
                        }
                    }
                },
                _ = tokio::time::sleep_until(next_try), if started < MAX_ATTEMPTS => {
                    let silent = silent_for().unwrap_or(patience);
                    if silent < patience && !running.is_empty() {
                        next_try = tokio::time::Instant::now() + (patience - silent);
                        continue;
                    }
                    running.push(attempt());
                    started += 1;
                    next_try = tokio::time::Instant::now() + patience * 2;
                }
            }
        }
    };
    tokio::time::timeout(limit, race)
        .await
        .unwrap_or_else(|_| Err("the voice service did not answer in time".into()))
}

/// One connection, with a limit on silence. `heard` gets the bytes so far.
async fn synthesize_once(
    chunk: &str,
    options: SpeakOptions,
    heard: &(dyn Fn(usize) + Sync),
) -> Result<SynthesisResult, String> {
    let client = EdgeTtsClient::new().map_err(|error| error.to_string())?;
    let mut events = client
        .stream(chunk, options)
        .await
        .map_err(|error| error.to_string())?;
    let mut audio = Vec::new();
    let mut boundaries = Vec::new();
    loop {
        let limit = if audio.is_empty() {
            FIRST_AUDIO_LIMIT
        } else {
            STALL_LIMIT
        };
        match tokio::time::timeout(limit, events.next()).await {
            Err(_) => return Err("the voice service went quiet".into()),
            Ok(None) => break,
            Ok(Some(Err(error))) => return Err(error.to_string()),
            Ok(Some(Ok(SynthesisEvent::Audio(bytes)))) => {
                audio.extend_from_slice(&bytes);
                heard(audio.len());
            }
            Ok(Some(Ok(SynthesisEvent::Boundary(boundary)))) => boundaries.push(boundary),
        }
    }
    if audio.is_empty() {
        return Err("the voice service sent no audio".into());
    }
    Ok(SynthesisResult { audio, boundaries })
}

/// Progress inside a piece: speech runs at roughly 330 bytes a character here.
fn percent_done(completed: usize, total: usize, heard: usize, characters: usize) -> u8 {
    let share = (heard as f64 / (characters.max(1) as f64 * 330.0)).min(0.99);
    let percent = (completed as f64 + share) * 100.0 / total.max(1) as f64;
    percent.clamp(0.0, 99.0) as u8
}

#[tauri::command]
pub async fn ebook_tts_synthesize(
    request_id: String,
    text: String,
    voice: String,
    locale: String,
    rate: Option<i16>,
    on_progress: Channel<EBookTtsProgress>,
) -> Result<EBookTtsResult, String> {
    if !valid_request_id(&request_id) {
        return Err("Invalid Edge TTS request identifier".into());
    }
    let text = text.trim();
    if text.is_empty() || text.chars().count() > MAX_CHAPTER_CHARS {
        return Err("Chapter text must contain between 1 and 500,000 characters".into());
    }
    if !valid_voice(&voice) {
        return Err("Invalid Edge TTS voice identifier".into());
    }
    if !valid_locale(&locale) {
        return Err("Invalid Edge TTS locale".into());
    }
    let rate = rate.unwrap_or(0).clamp(-50, 100);
    let options = SpeakOptions {
        voice: voice.clone(),
        rate: format!("{rate:+}%"),
        volume: "+0%".to_owned(),
        pitch: "+0Hz".to_owned(),
        boundary: Boundary::Word,
        output_format: OUTPUT_FORMAT.to_owned(),
    };
    let chunks = chapter_chunks(text);
    let total = chunks.len();
    let mut audio = Vec::new();
    let mut boundaries = Vec::new();
    let mut timeline_ticks = 0_u64;

    let cancellation = CancellationToken::new();
    if let Some(previous) = jobs()
        .lock()
        .map_err(|_| "Edge TTS job registry failed")?
        .insert(request_id.clone(), cancellation.clone())
    {
        previous.cancel();
    }
    install_tls_provider();
    let outcome = async {
        for (index, chunk) in chunks.into_iter().enumerate() {
            let characters = chunk.chars().count();
            let shown = Mutex::new(0_u8);
            let last_heard = Mutex::new(None::<std::time::Instant>);
            let heard = |bytes: usize| {
                if let Ok(mut last_heard) = last_heard.lock() {
                    *last_heard = Some(std::time::Instant::now());
                }
                let percent = percent_done(index, total, bytes, characters);
                // Tries can overlap, so the number only ever goes up.
                if let Ok(mut shown) = shown.lock() {
                    if percent > *shown {
                        *shown = percent;
                        let _ = on_progress.send(EBookTtsProgress {
                            completed: index,
                            total,
                            percent,
                        });
                    }
                }
            };
            let result = tokio::select! {
                _ = cancellation.cancelled() => return Err("Edge TTS generation cancelled".into()),
                result = first_to_finish(
                    || synthesize_once(chunk, options.clone(), &heard),
                    || last_heard.lock().ok().and_then(|at| at.map(|at| at.elapsed())),
                    SECOND_TRY_AFTER,
                    give_up_after(chunk.len()),
                ) => result?,
            };
            audio.extend_from_slice(&result.audio);
            let mut chunk_end = 0_u64;
            for boundary in result.boundaries {
                if boundary.kind != Boundary::Word {
                    continue;
                }
                let end = boundary
                    .offset_ticks
                    .saturating_add(boundary.duration_ticks);
                chunk_end = chunk_end.max(end);
                boundaries.push(EBookWordBoundary {
                    offset_ms: (timeline_ticks + boundary.offset_ticks) as f64 / 10_000.0,
                    duration_ms: boundary.duration_ticks as f64 / 10_000.0,
                    text: boundary.text,
                });
            }
            timeline_ticks = timeline_ticks.saturating_add(chunk_end);
            let completed = index + 1;
            let _ = on_progress.send(EBookTtsProgress {
                completed,
                total,
                percent: ((completed * 100) / total.max(1)) as u8,
            });
        }
        if audio.is_empty() {
            return Err("Edge TTS returned no audio".into());
        }
        Ok(EBookTtsResult {
            audio_base64: BASE64.encode(audio),
            boundaries,
        })
    }
    .await;
    jobs()
        .lock()
        .map_err(|_| "Edge TTS job registry failed")?
        .remove(&request_id);
    outcome
}

#[tauri::command]
pub fn ebook_tts_cancel(request_id: String) -> Result<(), String> {
    if !valid_request_id(&request_id) {
        return Err("Invalid Edge TTS request identifier".into());
    }
    if let Some(cancellation) = jobs()
        .lock()
        .map_err(|_| "Edge TTS job registry failed")?
        .remove(&request_id)
    {
        cancellation.cancel();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chunks_preserve_unicode_text_and_limit_bytes() {
        let text = format!(
            "{} {}",
            "مرحبا بالعالم. ".repeat(300),
            "hello world ".repeat(300)
        );
        let chunks = chapter_chunks(&text);
        assert!(chunks.len() > 1);
        assert!(chunks.iter().all(|chunk| chunk.len() <= MAX_CHUNK_BYTES));
        assert_eq!(
            chunks.join(" ").split_whitespace().collect::<Vec<_>>(),
            text.split_whitespace().collect::<Vec<_>>()
        );
    }

    #[test]
    fn validates_voice_and_locale_values() {
        assert!(valid_voice("ar-SA-HamedNeural"));
        assert!(!valid_voice("../../voice"));
        assert!(valid_locale("ar-SA"));
        assert!(!valid_locale("ar-SA; rm"));
    }

    #[test]
    fn cancellation_stops_registered_request() {
        assert!(!valid_request_id("../../request"));
        let id = "reader-request-1".to_string();
        let cancellation = CancellationToken::new();
        jobs()
            .lock()
            .unwrap()
            .insert(id.clone(), cancellation.clone());
        ebook_tts_cancel(id).unwrap();
        assert!(cancellation.is_cancelled());
    }

    #[tokio::test]
    async fn a_hung_connection_is_overtaken_by_a_second_one() {
        let tries = std::sync::atomic::AtomicUsize::new(0);
        let began = tokio::time::Instant::now();
        let result = first_to_finish(
            || {
                let number = tries.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                async move {
                    if number == 0 {
                        std::future::pending::<()>().await;
                    }
                    tokio::time::sleep(Duration::from_millis(20)).await;
                    Ok(number)
                }
            },
            || None,
            Duration::from_millis(50),
            Duration::from_millis(600),
        )
        .await;
        assert_eq!(result, Ok(1));
        assert!(began.elapsed() < Duration::from_millis(500));
    }

    #[tokio::test]
    async fn a_slow_connection_that_keeps_sending_is_left_alone() {
        let tries = std::sync::atomic::AtomicUsize::new(0);
        let result = first_to_finish(
            || {
                tries.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                async {
                    tokio::time::sleep(Duration::from_millis(300)).await;
                    Ok(())
                }
            },
            || Some(Duration::from_millis(5)),
            Duration::from_millis(50),
            Duration::from_millis(900),
        )
        .await;
        assert_eq!(result, Ok(()));
        assert_eq!(tries.load(std::sync::atomic::Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn a_dead_service_gives_up_with_its_error() {
        let began = tokio::time::Instant::now();
        let failed: Result<(), String> = first_to_finish(
            || async { Err("connection reset".to_string()) },
            || None,
            Duration::from_millis(50),
            Duration::from_millis(600),
        )
        .await;
        assert_eq!(failed, Err("connection reset".into()));
        assert!(began.elapsed() < Duration::from_millis(500));

        let began = tokio::time::Instant::now();
        let silent: Result<(), String> = first_to_finish(
            std::future::pending,
            || None,
            Duration::from_millis(50),
            Duration::from_millis(600),
        )
        .await;
        assert!(silent.is_err());
        assert!(began.elapsed() >= Duration::from_millis(600));
    }

    #[test]
    fn progress_moves_but_never_claims_to_be_done() {
        assert_eq!(percent_done(0, 1, 0, 240), 0);
        assert!(percent_done(0, 1, 40_000, 240) > 40);
        assert_eq!(percent_done(0, 1, 900_000, 240), 99);
        assert_eq!(percent_done(1, 2, 0, 240), 50);
    }

    #[tokio::test]
    #[ignore = "requires the live Microsoft Edge Read Aloud service"]
    async fn synthesizes_live_edge_audio() {
        install_tls_provider();
        let client = EdgeTtsClient::new().expect("client");
        let result = client
            .synthesize(
                "Harbor Edge text to speech test.",
                live_options("en-US-AvaNeural"),
            )
            .await
            .expect("live Edge synthesis should succeed");
        assert!(!result.audio.is_empty());
        assert!(!result.boundaries.is_empty());
    }

    #[tokio::test]
    #[ignore = "requires the live Microsoft Edge Read Aloud service"]
    async fn arabic_voice_ids_produce_distinct_audio() {
        install_tls_provider();
        let client = EdgeTtsClient::new().expect("client");
        let mut results = Vec::new();
        for voice in [
            "ar-SA-HamedNeural",
            "ar-EG-ShakirNeural",
            "ar-AE-HamdanNeural",
        ] {
            let result = client
                .synthesize("مرحباً، هذا اختبار لصوت القراءة.", live_options(voice))
                .await
                .expect("live Arabic voice synthesis should succeed");
            assert!(!result.audio.is_empty(), "{voice} returned no audio");
            results.push(result.audio);
        }
        assert_ne!(
            results[0], results[1],
            "Hamed and Shakir returned identical audio"
        );
        assert_ne!(
            results[0], results[2],
            "Hamed and Hamdan returned identical audio"
        );
        assert_ne!(
            results[1], results[2],
            "Shakir and Hamdan returned identical audio"
        );
    }
}

#[cfg(test)]
fn live_options(voice: &str) -> SpeakOptions {
    SpeakOptions {
        voice: voice.to_owned(),
        rate: "+0%".to_owned(),
        volume: "+0%".to_owned(),
        pitch: "+0Hz".to_owned(),
        boundary: Boundary::Word,
        output_format: OUTPUT_FORMAT.to_owned(),
    }
}
