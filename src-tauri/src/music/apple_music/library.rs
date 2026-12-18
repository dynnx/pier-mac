use super::super::{
    duration_label, MusicAlbumRef, MusicArtistRef, MusicCatalogItem, MusicCatalogRow,
    MusicPlaylistRef, MusicRowLayout, MusicSearchResults, MusicTrack,
};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

pub const ID: &str = "applemusic";
const ALL_SONGS: &str = "library";
const ROW_LIMIT: usize = 5000;
const RECENT_LIMIT: usize = 24;

#[derive(Debug, Clone, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Song {
    pub id: String,
    /// The playlist holding a song that was never added to the library; empty for library songs.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub home: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: String,
    pub seconds: f64,
    pub added: i64,
    pub favorite: bool,
    pub disc: u32,
    pub number: u32,
    pub year: u32,
}

impl Song {
    fn album_owner(&self) -> &str {
        if self.album_artist.is_empty() {
            &self.artist
        } else {
            &self.album_artist
        }
    }

    pub fn album_key(&self) -> String {
        if self.album.is_empty() {
            return stable_key(&self.id);
        }
        stable_key(&format!("{}\u{1f}{}", self.album_owner(), self.album))
    }

    fn haystack(&self) -> String {
        format!("{} {} {}", self.title, self.artist, self.album).to_lowercase()
    }
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Playlist {
    pub id: String,
    pub name: String,
    pub songs: Vec<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    pub name: String,
    pub songs: Vec<Song>,
    pub playlists: Vec<Playlist>,
    #[serde(skip)]
    index: HashMap<String, usize>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Columns {
    ids: Vec<String>,
    titles: Vec<Option<String>>,
    artists: Vec<Option<String>>,
    albums: Vec<Option<String>>,
    album_artists: Vec<Option<String>>,
    durations: Vec<Option<f64>>,
    added: Vec<Option<f64>>,
    favorites: Vec<Option<bool>>,
    discs: Vec<Option<f64>>,
    numbers: Vec<Option<f64>>,
    years: Vec<Option<f64>>,
    kinds: Vec<Option<String>>,
    cloud: Vec<Option<String>>,
}

#[derive(Deserialize)]
struct RawPlaylist {
    id: String,
    name: String,
    tracks: Vec<String>,
    songs: Option<Columns>,
}

#[derive(Deserialize)]
struct RawLibrary {
    name: String,
    songs: Option<Columns>,
    playlists: Vec<RawPlaylist>,
}

fn at<T: Clone + Default>(values: &[Option<T>], index: usize) -> T {
    values.get(index).cloned().flatten().unwrap_or_default()
}

impl Columns {
    fn songs(self, home: &str) -> Vec<Song> {
        let mut songs = Vec::with_capacity(self.ids.len());
        for (index, id) in self.ids.iter().enumerate() {
            let cloud = at(&self.cloud, index);
            // Music keeps these listed although they can never play again.
            if matches!(
                cloud.as_str(),
                "no longer available" | "removed" | "prerelease"
            ) {
                continue;
            }
            let kind = at(&self.kinds, index);
            if !matches!(kind.as_str(), "song" | "unknown" | "") || !valid_id(id) {
                continue;
            }
            songs.push(Song {
                id: id.clone(),
                home: home.to_string(),
                title: at(&self.titles, index),
                artist: at(&self.artists, index),
                album: at(&self.albums, index),
                album_artist: at(&self.album_artists, index),
                seconds: at(&self.durations, index),
                added: at(&self.added, index) as i64,
                favorite: at(&self.favorites, index),
                disc: at(&self.discs, index) as u32,
                number: at(&self.numbers, index) as u32,
                year: at(&self.years, index) as u32,
            });
        }
        songs
    }
}

impl Library {
    pub fn parse(json: &str) -> Result<Self, String> {
        let raw: RawLibrary =
            serde_json::from_str(json).map_err(|_| super::bridge::FAILED.to_string())?;
        let mut library = Self {
            name: raw.name,
            songs: raw.songs.map(|songs| songs.songs("")).unwrap_or_default(),
            ..Self::default()
        };
        let mut known: HashSet<String> = library.songs.iter().map(|song| song.id.clone()).collect();
        for playlist in raw.playlists {
            if !valid_id(&playlist.id) {
                continue;
            }
            for song in playlist
                .songs
                .map(|songs| songs.songs(&playlist.id))
                .unwrap_or_default()
            {
                if known.insert(song.id.clone()) {
                    library.songs.push(song);
                }
            }
            library.playlists.push(Playlist {
                songs: playlist
                    .tracks
                    .into_iter()
                    .filter(|id| known.contains(id))
                    .collect(),
                id: playlist.id,
                name: playlist.name,
            });
        }
        Ok(library.indexed())
    }

    pub fn indexed(mut self) -> Self {
        self.index = self
            .songs
            .iter()
            .enumerate()
            .map(|(index, song)| (song.id.clone(), index))
            .collect();
        self
    }

    pub fn song(&self, id: &str) -> Option<&Song> {
        self.index.get(id).map(|index| &self.songs[*index])
    }

    /// What the listener added, without the songs that only live inside a playlist.
    fn own(&self) -> impl Iterator<Item = &Song> {
        self.songs.iter().filter(|song| song.home.is_empty())
    }

    fn newest(&self) -> Vec<&Song> {
        let mut songs: Vec<&Song> = self.own().collect();
        songs.sort_by(|left, right| right.added.cmp(&left.added));
        songs
    }

    pub fn playlist_songs(&self, id: &str) -> Option<Vec<&Song>> {
        let key = id.strip_prefix("applemusic:playlist:").unwrap_or(id);
        if key == ALL_SONGS {
            return Some(self.newest());
        }
        let playlist = self.playlists.iter().find(|playlist| playlist.id == key)?;
        Some(
            playlist
                .songs
                .iter()
                .filter_map(|id| self.song(id))
                .collect(),
        )
    }

    pub fn album_songs(&self, id: &str) -> Vec<&Song> {
        let key = id.strip_prefix("applemusic:album:").unwrap_or(id);
        let mut songs: Vec<&Song> = self
            .songs
            .iter()
            .filter(|song| song.album_key() == key)
            .collect();
        songs.sort_by_key(|song| (song.disc, song.number));
        // The same song can sit in several playlists under different ids.
        let mut seen = HashSet::new();
        songs.retain(|song| seen.insert((song.disc, song.number, song.title.to_lowercase())));
        songs
    }

    pub fn artist_songs(&self, id: &str) -> Vec<&Song> {
        let key = id.strip_prefix("applemusic:artist:").unwrap_or(id);
        let mut songs: Vec<&Song> = self
            .songs
            .iter()
            .filter(|song| stable_key(&song.artist) == key || stable_key(song.album_owner()) == key)
            .collect();
        songs.sort_by(|left, right| {
            right
                .favorite
                .cmp(&left.favorite)
                .then(right.added.cmp(&left.added))
        });
        let mut seen = HashSet::new();
        songs.retain(|song| seen.insert((song.title.to_lowercase(), song.album.to_lowercase())));
        songs
    }
}

/// Turns library entries into the shapes the interface shows. `covers` names the album covers that
/// are already on disk.
pub struct Shelf<'a> {
    pub library: &'a Library,
    pub covers: &'a HashSet<String>,
    pub cover_url: &'a dyn Fn(&str) -> String,
}

impl Shelf<'_> {
    fn cover(&self, song: &Song) -> String {
        let key = song.album_key();
        if self.covers.contains(&key) {
            (self.cover_url)(&key)
        } else {
            String::new()
        }
    }

    pub fn track(&self, song: &Song) -> MusicTrack {
        let seconds = song.seconds.max(0.0).round() as u64;
        MusicTrack {
            explicit: None,
            version: None,
            media_kind: None,
            id: format!("applemusic:{}", song.id),
            connector_id: Some(ID.to_string()),
            source_id: Some(if song.home.is_empty() {
                song.id.clone()
            } else {
                format!("{}@{}", song.id, song.home)
            }),
            playback_url: None,
            title: song.title.clone(),
            artist: song.artist.clone(),
            album: (!song.album.is_empty()).then(|| song.album.clone()),
            artwork: self.cover(song),
            duration_seconds: seconds,
            duration_label: duration_label(seconds),
        }
    }

    fn album(&self, songs: &[&Song]) -> MusicAlbumRef {
        let first = songs[0];
        MusicAlbumRef {
            id: format!("applemusic:album:{}", first.album_key()),
            connector_id: ID.to_string(),
            title: first.album.clone(),
            artist: first.album_owner().to_string(),
            artwork: self.cover(first),
            year: (first.year > 0).then_some(first.year),
            track_count: None,
            explicit: None,
        }
    }

    fn albums<'b>(&self, songs: impl Iterator<Item = &'b Song>) -> Vec<MusicAlbumRef> {
        group(songs.filter(|song| !song.album.is_empty()), Song::album_key)
            .iter()
            .map(|songs| self.album(songs))
            .collect()
    }

    fn artists<'b>(&self, songs: impl Iterator<Item = &'b Song>) -> Vec<MusicArtistRef> {
        group(
            songs.filter(|song| !song.album_owner().is_empty()),
            |song| stable_key(song.album_owner()),
        )
        .iter()
        .map(|songs| MusicArtistRef {
            id: format!("applemusic:artist:{}", stable_key(songs[0].album_owner())),
            connector_id: ID.to_string(),
            name: songs[0].album_owner().to_string(),
            artwork: songs
                .iter()
                .map(|song| self.cover(song))
                .find(|cover| !cover.is_empty()),
            subtitle: None,
        })
        .collect()
    }

    fn mosaic<'b>(&self, songs: impl Iterator<Item = &'b Song>) -> Vec<String> {
        let mut artwork: Vec<String> = Vec::new();
        for song in songs {
            let cover = self.cover(song);
            if !cover.is_empty() && !artwork.contains(&cover) {
                artwork.push(cover);
            }
            if artwork.len() == 4 {
                break;
            }
        }
        artwork
    }

    fn playlist(&self, playlist: &Playlist) -> MusicPlaylistRef {
        MusicPlaylistRef {
            id: format!("applemusic:playlist:{}", playlist.id),
            connector_id: ID.to_string(),
            name: playlist.name.clone(),
            artwork: self.mosaic(playlist.songs.iter().filter_map(|id| self.library.song(id))),
            track_count: Some(playlist.songs.len() as u32),
            subtitle: None,
        }
    }

    fn playlists(&self) -> Vec<MusicPlaylistRef> {
        let newest = self.library.newest();
        let mut playlists = Vec::new();
        if !newest.is_empty() {
            playlists.push(MusicPlaylistRef {
                id: format!("applemusic:playlist:{ALL_SONGS}"),
                connector_id: ID.to_string(),
                name: self.library.name.clone(),
                artwork: self.mosaic(newest.iter().copied()),
                track_count: Some(newest.len() as u32),
                subtitle: None,
            });
        }
        playlists.extend(
            self.library
                .playlists
                .iter()
                .filter(|playlist| !playlist.songs.is_empty())
                .map(|playlist| self.playlist(playlist)),
        );
        playlists
    }

    pub fn library_rows(&self) -> Vec<MusicCatalogRow> {
        let newest = self.library.newest();
        let tracks = |songs: Vec<&Song>| {
            songs
                .into_iter()
                .take(RECENT_LIMIT)
                .map(|song| MusicCatalogItem::Track(self.track(song)))
                .collect::<Vec<_>>()
        };
        let mut albums = self.albums(newest.iter().copied());
        albums.truncate(ROW_LIMIT);
        let mut artists = self.artists(newest.iter().copied());
        artists.sort_by_key(|artist| artist.name.to_lowercase());
        artists.truncate(ROW_LIMIT);
        vec![
            row(
                "playlists",
                MusicRowLayout::Covers,
                self.playlists()
                    .into_iter()
                    .map(MusicCatalogItem::Playlist)
                    .collect(),
            ),
            row("recent", MusicRowLayout::TrackGrid, tracks(newest.clone())),
            row(
                "favorites",
                MusicRowLayout::TrackGrid,
                tracks(
                    newest
                        .iter()
                        .copied()
                        .filter(|song| song.favorite)
                        .collect(),
                ),
            ),
            row(
                "albums",
                MusicRowLayout::Covers,
                albums.into_iter().map(MusicCatalogItem::Album).collect(),
            ),
            row(
                "artists",
                MusicRowLayout::Circles,
                artists.into_iter().map(MusicCatalogItem::Artist).collect(),
            ),
        ]
        .into_iter()
        .filter(|row| !row.items.is_empty())
        .collect()
    }

    pub fn home_rows(&self) -> Vec<MusicCatalogRow> {
        self.library_rows()
            .into_iter()
            .filter(|row| {
                matches!(
                    row.id.as_str(),
                    "applemusic:playlists" | "applemusic:recent"
                )
            })
            .collect()
    }

    pub fn artist_rows(&self, id: &str) -> Vec<MusicCatalogRow> {
        let albums = self.albums(self.library.artist_songs(id).into_iter());
        if albums.is_empty() {
            return Vec::new();
        }
        vec![row(
            "artist-albums",
            MusicRowLayout::Covers,
            albums.into_iter().map(MusicCatalogItem::Album).collect(),
        )]
    }

    pub fn search(&self, query: &str, limit: usize) -> MusicSearchResults {
        let found = self.matching(query, limit);
        let query = query.trim().to_lowercase();
        if query.is_empty() {
            return MusicSearchResults::default();
        }
        let matches = |text: &str| text.to_lowercase().contains(&query);
        let mut albums = self.albums(
            self.library
                .songs
                .iter()
                .filter(|song| matches(&song.album)),
        );
        albums.truncate(limit);
        let mut artists = self.artists(
            self.library
                .songs
                .iter()
                .filter(|song| matches(song.album_owner())),
        );
        artists.truncate(limit);
        let playlists = self
            .playlists()
            .into_iter()
            .filter(|playlist| matches(&playlist.name))
            .take(limit)
            .collect();
        let tracks: Vec<MusicTrack> = found.into_iter().map(|song| self.track(song)).collect();
        MusicSearchResults {
            top: tracks.first().cloned().map(MusicCatalogItem::Track),
            tracks,
            albums,
            artists,
            playlists,
        }
    }

    pub fn matching(&self, query: &str, limit: usize) -> Vec<&Song> {
        let query = query.trim().to_lowercase();
        let words: Vec<&str> = query.split_whitespace().collect();
        if words.is_empty() {
            return Vec::new();
        }
        let mut found: Vec<(u8, &Song)> = self
            .library
            .songs
            .iter()
            .filter(|song| {
                let haystack = song.haystack();
                words.iter().all(|word| haystack.contains(word))
            })
            .map(|song| {
                let title = song.title.to_lowercase();
                let rank = if title == query {
                    0
                } else if title.starts_with(&query) {
                    1
                } else if title.contains(&query) {
                    2
                } else {
                    3
                };
                (rank, song)
            })
            .collect();
        found.sort_by_key(|(rank, song)| (*rank, !song.favorite));
        let mut seen = HashSet::new();
        found
            .into_iter()
            .map(|(_, song)| song)
            .filter(|song| seen.insert((song.title.to_lowercase(), song.artist.to_lowercase())))
            .take(limit)
            .collect()
    }
}

/// Groups while keeping the order in which each key first appeared.
fn group<'a>(
    songs: impl Iterator<Item = &'a Song>,
    key: impl Fn(&Song) -> String,
) -> Vec<Vec<&'a Song>> {
    let mut groups: Vec<Vec<&Song>> = Vec::new();
    let mut positions: HashMap<String, usize> = HashMap::new();
    for song in songs {
        let position = *positions.entry(key(song)).or_insert_with(|| {
            groups.push(Vec::new());
            groups.len() - 1
        });
        groups[position].push(song);
    }
    groups
}

fn row(id: &str, layout: MusicRowLayout, items: Vec<MusicCatalogItem>) -> MusicCatalogRow {
    MusicCatalogRow {
        id: format!("applemusic:{id}"),
        title: format!("music.appleMusic.row.{id}"),
        title_literal: false,
        subtitle: None,
        layout,
        source: ID.to_string(),
        items,
    }
}

pub fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 32 && id.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// Splits what `Shelf::track` stored back into the song and the playlist that holds it.
pub fn source_parts(source: &str) -> Option<(&str, &str)> {
    let (song, home) = source.split_once('@').unwrap_or((source, ""));
    (valid_id(song) && (home.is_empty() || valid_id(home))).then_some((song, home))
}

/// FNV-1a: cover files and saved ids outlive the app version, which the standard hasher does not
/// promise.
fn stable_key(value: &str) -> String {
    let hash = value
        .trim()
        .to_lowercase()
        .bytes()
        .fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| {
            (hash ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01b3)
        });
    format!("{hash:016x}")
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"{
        "name": "Library",
        "songs": {
            "ids": ["A1", "A2", "A3", "A4"],
            "titles": ["Opening", "Second", "Vanished", "Clip"],
            "artists": ["Ada", "Ada feat. Bo", "Ada", "Ada"],
            "albums": ["First Light", "First Light", "Lost", "Clip"],
            "albumArtists": ["Ada", "Ada", "Ada", "Ada"],
            "durations": [61.4, 125, 10, 20],
            "added": [1000, 2000, 3000, 4000],
            "favorites": [true, false, false, false],
            "discs": [1, 1, 1, 1],
            "numbers": [2, 1, 1, 1],
            "years": [2020, 2020, 0, 0],
            "kinds": ["song", "song", "song", "music video"],
            "cloud": ["subscription", "purchased", "no longer available", "subscription"]
        },
        "playlists": [
            {"id": "B1", "name": "Mix", "tracks": ["A2", "C9", "A3"], "songs": {
                "ids": ["A2", "C9", "A3"],
                "titles": ["Second", "Elsewhere", "Vanished"],
                "artists": ["Ada feat. Bo", "Cy", "Ada"],
                "albums": ["First Light", "Far", "Lost"],
                "albumArtists": ["Ada", null, "Ada"],
                "durations": [125, null, 10],
                "added": [2000, 5000, 3000],
                "favorites": [false, false, false],
                "discs": [1, 1, 1], "numbers": [1, 1, 1], "years": [2020, 2001, 0],
                "kinds": ["song", "song", "song"],
                "cloud": ["purchased", "subscription", "no longer available"]
            }},
            {"id": "not an id", "name": "Broken", "tracks": []}
        ]
    }"#;

    fn with_shelf<T>(check: impl Fn(&Shelf) -> T) -> T {
        let library = Library::parse(SAMPLE).expect("parse sample");
        let covers = HashSet::from([library.song("A1").unwrap().album_key()]);
        check(&Shelf {
            library: &library,
            covers: &covers,
            cover_url: &|key| format!("cover/{key}"),
        })
    }

    #[test]
    fn unplayable_and_video_entries_are_left_out() {
        with_shelf(|shelf| {
            let ids: Vec<&str> = shelf
                .library
                .songs
                .iter()
                .map(|song| song.id.as_str())
                .collect();
            assert_eq!(ids, ["A1", "A2", "C9"]);
            assert_eq!(shelf.library.playlists.len(), 1);
            assert_eq!(shelf.library.playlists[0].songs, ["A2", "C9"]);
        });
    }

    #[test]
    fn a_song_outside_the_library_remembers_the_playlist_that_holds_it() {
        with_shelf(|shelf| {
            let songs = shelf
                .library
                .playlist_songs("applemusic:playlist:B1")
                .unwrap();
            let tracks: Vec<MusicTrack> = songs.iter().map(|song| shelf.track(song)).collect();
            assert_eq!(tracks[0].source_id.as_deref(), Some("A2"));
            assert_eq!(tracks[1].source_id.as_deref(), Some("C9@B1"));
            assert_eq!(source_parts("C9@B1"), Some(("C9", "B1")));
            assert_eq!(
                shelf
                    .library
                    .playlist_songs("applemusic:playlist:library")
                    .unwrap()
                    .len(),
                2
            );
        });
    }

    #[test]
    fn source_ids_that_are_not_music_ids_are_refused() {
        assert_eq!(source_parts("A1"), Some(("A1", "")));
        assert_eq!(source_parts("A1@"), Some(("A1", "")));
        assert!(source_parts("").is_none());
        assert!(source_parts("\" & quit").is_none());
        assert!(source_parts("A1@x y").is_none());
    }

    #[test]
    fn albums_follow_their_track_order_and_show_known_covers() {
        with_shelf(|shelf| {
            let rows = shelf.library_rows();
            let names: Vec<&str> = rows.iter().map(|row| row.id.as_str()).collect();
            assert_eq!(
                names,
                [
                    "applemusic:playlists",
                    "applemusic:recent",
                    "applemusic:favorites",
                    "applemusic:albums",
                    "applemusic:artists"
                ]
            );
            let MusicCatalogItem::Album(album) = &rows[3].items[0] else {
                panic!("expected an album");
            };
            assert!(album.artwork.starts_with("cover/"));
            let order: Vec<&str> = shelf
                .library
                .album_songs(&album.id)
                .iter()
                .map(|song| song.id.as_str())
                .collect();
            assert_eq!(order, ["A2", "A1"]);
        });
    }

    #[test]
    fn search_needs_every_word_and_prefers_titles() {
        with_shelf(|shelf| {
            assert_eq!(shelf.search("second ada", 5).tracks.len(), 1);
            assert!(shelf.search("second nobody", 5).tracks.is_empty());
            assert!(shelf.search("  ", 5).tracks.is_empty());
            assert_eq!(shelf.search("mix", 5).playlists.len(), 1);
            assert_eq!(shelf.search("first light", 5).albums.len(), 1);
            assert_eq!(shelf.matching("elsewhere", 5)[0].id, "C9");
        });
    }

    #[test]
    fn a_saved_library_reads_back_the_same() {
        let library = Library::parse(SAMPLE).unwrap();
        let saved = serde_json::to_string(&library).unwrap();
        let back = serde_json::from_str::<Library>(&saved).unwrap().indexed();
        assert_eq!(back.songs, library.songs);
        assert_eq!(back.song("C9").unwrap().home, "B1");
    }
}
