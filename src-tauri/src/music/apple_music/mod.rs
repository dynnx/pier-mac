//! Apple Music through the Music app that comes with macOS. Apple only lets its own players decode
//! Apple Music songs, so Harbor reads the library from that app and drives its playback; the sound
//! never passes through Harbor's engines.
mod bridge;
pub mod connector;
mod follow;
mod library;
mod playback;

use library::{Library, Shelf, Song};
use playback::Session;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// Told to the interface when covers that were missing from a shelf have arrived.
const COVERS_EVENT: &str = "music://apple-music-covers";
const COVER_BATCH: usize = 40;
const FRESH_FOR: Duration = Duration::from_secs(60);

#[derive(Default, Deserialize, Serialize)]
struct Saved {
    connected: bool,
    library: Library,
}

pub struct AppleMusic {
    clock: Instant,
    directory: OnceLock<PathBuf>,
    connected: AtomicBool,
    library: RwLock<Arc<Library>>,
    read_at: Mutex<Option<Instant>>,
    reading: tokio::sync::Mutex<()>,
    covers: RwLock<HashSet<String>>,
    coverless: Mutex<HashSet<String>>,
    fetching: tokio::sync::Mutex<()>,
    session: Mutex<Option<Session>>,
    generation: AtomicU64,
}

impl AppleMusic {
    pub fn new() -> Self {
        Self {
            clock: Instant::now(),
            directory: OnceLock::new(),
            connected: AtomicBool::new(false),
            library: RwLock::default(),
            read_at: Mutex::default(),
            reading: tokio::sync::Mutex::default(),
            covers: RwLock::default(),
            coverless: Mutex::default(),
            fetching: tokio::sync::Mutex::default(),
            session: Mutex::default(),
            generation: AtomicU64::new(0),
        }
    }

    /// Restores what was read last time. Nothing here opens Music or asks for permission.
    pub fn initialize(&self, directory: PathBuf) {
        if !bridge::installed() {
            return;
        }
        let saved = std::fs::read_to_string(directory.join("library.json"))
            .ok()
            .and_then(|text| serde_json::from_str::<Saved>(&text).ok())
            .unwrap_or_default();
        if let Ok(entries) = std::fs::read_dir(directory.join("covers")) {
            let found = entries
                .filter_map(Result::ok)
                .filter_map(|entry| {
                    let name = entry.file_name().to_string_lossy().into_owned();
                    name.strip_suffix(".jpg").map(str::to_string)
                })
                .collect();
            if let Ok(mut covers) = self.covers.write() {
                *covers = found;
            }
        }
        if let Ok(mut library) = self.library.write() {
            *library = Arc::new(saved.library.indexed());
        }
        self.connected.store(saved.connected, Ordering::SeqCst);
        let _ = self.directory.set(directory);
    }

    fn now(&self) -> f64 {
        self.clock.elapsed().as_secs_f64()
    }

    pub fn connected(&self) -> bool {
        self.connected.load(Ordering::SeqCst)
    }

    fn directory(&self) -> Result<&PathBuf, String> {
        self.directory
            .get()
            .ok_or_else(|| bridge::MISSING.to_string())
    }

    fn library(&self) -> Arc<Library> {
        self.library
            .read()
            .map(|library| library.clone())
            .unwrap_or_default()
    }

    fn save(&self, library: &Library) -> Result<(), String> {
        let directory = self.directory()?;
        std::fs::create_dir_all(directory).map_err(|error| error.to_string())?;
        let saved = serde_json::json!({ "connected": true, "library": library });
        crate::settings_store::write_atomic(&directory.join("library.json"), &saved.to_string())
    }

    /// Reads everything again, opening Music if it is closed.
    async fn read(&self) -> Result<Arc<Library>, String> {
        let _turn = self.reading.lock().await;
        let library = Arc::new(Library::parse(&bridge::library().await?)?);
        self.save(&library)?;
        if let Ok(mut current) = self.library.write() {
            *current = library.clone();
        }
        if let Ok(mut read_at) = self.read_at.lock() {
            *read_at = Some(Instant::now());
        }
        Ok(library)
    }

    async fn connect(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        let library = self.read().await?;
        self.connected.store(true, Ordering::SeqCst);
        self.fetch_covers(app, shown_first(&library), COVER_BATCH * 2)
            .await;
        Ok(())
    }

    fn disconnect(&self) -> Result<(), String> {
        self.connected.store(false, Ordering::SeqCst);
        if let Ok(mut library) = self.library.write() {
            *library = Arc::default();
        }
        // Covers stay: songs already in the queue or history still point at them.
        match std::fs::remove_file(self.directory()?.join("library.json")) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(()),
        }
    }

    /// The library for a page the listener opened: read again when Music is already open, and the
    /// last one otherwise, so browsing Harbor never launches another app.
    async fn current(&self) -> Result<Arc<Library>, String> {
        let fresh = self
            .read_at
            .lock()
            .ok()
            .and_then(|read_at| *read_at)
            .is_some_and(|read_at| read_at.elapsed() < FRESH_FOR);
        if fresh || !bridge::running().await {
            return Ok(self.library());
        }
        match self.read().await {
            Err(error) if error == bridge::PERMISSION => Err(error),
            Err(_) => Ok(self.library()),
            library => library,
        }
    }

    fn shelf<T>(&self, library: &Library, build: impl FnOnce(&Shelf) -> T) -> T {
        let covers = self
            .covers
            .read()
            .map(|covers| covers.clone())
            .unwrap_or_default();
        let directory = self
            .directory
            .get()
            .map(|path| path.join("covers"))
            .unwrap_or_default();
        build(&Shelf {
            library,
            covers: &covers,
            cover_url: &|key| asset_url(&directory.join(format!("{key}.jpg"))),
        })
    }

    /// Copies missing album covers out of Music. The first `now` are waited for and the rest follow
    /// in the background, so a first visit is quick and still ends up complete.
    async fn fetch_covers(self: &Arc<Self>, app: &AppHandle, songs: Vec<Song>, now: usize) {
        let mut wanted = self.missing_covers(songs);
        if wanted.is_empty() || !bridge::running().await {
            return;
        }
        let later = wanted.split_off(now.min(wanted.len()));
        for batch in wanted.chunks(COVER_BATCH) {
            self.fetch_batch(batch).await;
        }
        if later.is_empty() {
            return;
        }
        let state = self.clone();
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            for batch in later.chunks(COVER_BATCH) {
                if !state.connected() || !bridge::running().await {
                    return;
                }
                if state.fetch_batch(batch).await {
                    let _ = app.emit(COVERS_EVENT, ());
                }
            }
        });
    }

    fn missing_covers(&self, songs: Vec<Song>) -> Vec<(String, Song)> {
        let covers = self
            .covers
            .read()
            .map(|covers| covers.clone())
            .unwrap_or_default();
        let coverless = self
            .coverless
            .lock()
            .map(|keys| keys.clone())
            .unwrap_or_default();
        let mut seen = HashSet::new();
        songs
            .into_iter()
            .map(|song| (song.album_key(), song))
            .filter(|(key, _)| {
                !covers.contains(key) && !coverless.contains(key) && seen.insert(key.clone())
            })
            .collect()
    }

    async fn fetch_batch(&self, batch: &[(String, Song)]) -> bool {
        let _turn = self.fetching.lock().await;
        let Ok(directory) = self.directory() else {
            return false;
        };
        let covers = directory.join("covers");
        let incoming = directory.join("incoming");
        let ready =
            std::fs::create_dir_all(&covers).and_then(|()| std::fs::create_dir_all(&incoming));
        if ready.is_err() {
            return false;
        }
        let wanted: Vec<&(String, Song)> = {
            let have = self
                .covers
                .read()
                .map(|covers| covers.clone())
                .unwrap_or_default();
            batch
                .iter()
                .filter(|(key, _)| !have.contains(key))
                .collect()
        };
        if wanted.is_empty() {
            return false;
        }
        let mut arguments = vec![incoming.to_string_lossy().into_owned()];
        for (key, song) in &wanted {
            arguments.extend([song.id.clone(), song.home.clone(), key.clone()]);
        }
        if bridge::covers(&arguments).await.is_err() {
            return false;
        }
        let (arrived, absent): (Vec<_>, Vec<_>) = wanted
            .iter()
            .map(|(key, _)| (key, incoming.join(key)))
            .partition(|(_, file)| std::fs::metadata(file).is_ok_and(|file| file.len() > 0));
        if let Ok(mut coverless) = self.coverless.lock() {
            coverless.extend(absent.into_iter().map(|(key, _)| key.clone()));
        }
        let files: Vec<PathBuf> = arrived.iter().map(|(_, file)| file.clone()).collect();
        if !files.is_empty() {
            bridge::shrink(&files).await;
        }
        let mut stored = Vec::new();
        for (key, file) in arrived {
            if std::fs::rename(&file, covers.join(format!("{key}.jpg"))).is_ok() {
                stored.push(key.clone());
            }
        }
        let any = !stored.is_empty();
        if let Ok(mut covers) = self.covers.write() {
            covers.extend(stored);
        }
        any
    }
}

/// The covers a first visit shows: the newest songs, then four for every playlist, then the rest of
/// the library.
fn shown_first(library: &Library) -> Vec<Song> {
    let own = library.playlist_songs("library").unwrap_or_default();
    let mosaics = library.playlists.iter().flat_map(|playlist| {
        let mut albums = HashSet::new();
        playlist
            .songs
            .iter()
            .filter_map(|id| library.song(id))
            .filter(move |song| albums.insert(song.album_key()))
            .take(4)
    });
    own.iter()
        .take(24)
        .copied()
        .chain(mosaics)
        .chain(own.iter().copied())
        .cloned()
        .collect()
}

fn asset_url(path: &std::path::Path) -> String {
    let mut encoded = String::new();
    for byte in path.to_string_lossy().bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.') {
            encoded.push(byte as char);
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    format!("asset://localhost/{encoded}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_first_run_is_disconnected_and_a_saved_one_is_not() {
        if !bridge::installed() {
            return;
        }
        let directory = std::env::temp_dir().join(format!("harbor-apple-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&directory);
        let fresh = AppleMusic::new();
        fresh.initialize(directory.clone());
        assert!(!fresh.connected());
        fresh.save(&Library::default()).unwrap();
        let again = AppleMusic::new();
        again.initialize(directory.clone());
        assert!(again.connected());
        again.disconnect().unwrap();
        again.disconnect().unwrap();
        let after = AppleMusic::new();
        after.initialize(directory.clone());
        assert!(!after.connected());
        std::fs::remove_dir_all(&directory).unwrap();
    }

    #[test]
    fn cover_addresses_escape_the_space_in_the_data_folder() {
        assert_eq!(
            asset_url(std::path::Path::new("/a b/c.jpg")),
            "asset://localhost/%2Fa%20b%2Fc.jpg"
        );
    }
}
