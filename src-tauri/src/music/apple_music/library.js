function run() {
  const music = Application("Music");
  const columns = (list) => {
    const ids = list.persistentID();
    if (!ids.length) return null;
    return {
      ids,
      titles: list.name(),
      artists: list.artist(),
      albums: list.album(),
      albumArtists: list.albumArtist(),
      durations: list.duration(),
      added: list.dateAdded().map((date) => (date ? date.getTime() : 0)),
      favorites: list.favorited(),
      discs: list.discNumber(),
      numbers: list.trackNumber(),
      years: list.year(),
      kinds: list.mediaKind(),
      cloud: list.cloudStatus(),
    };
  };
  const library = music.libraryPlaylists[0];
  const songs = columns(library.tracks);
  const known = new Set(songs ? songs.ids : []);
  const playlists = [];
  for (const group of [music.userPlaylists, music.subscriptionPlaylists]) {
    let total = 0;
    try {
      total = group.length;
    } catch (_) {
      continue;
    }
    for (let index = 0; index < total; index += 1) {
      try {
        const playlist = group[index];
        const special = playlist.specialKind();
        if (special === "folder" || special === "Music" || special === "Library") continue;
        const ids = playlist.tracks.persistentID();
        const entry = { id: playlist.persistentID(), name: playlist.name(), tracks: ids };
        // A playlist can hold Apple Music songs that were never added to the library.
        if (ids.some((id) => !known.has(id))) entry.songs = columns(playlist.tracks);
        playlists.push(entry);
      } catch (_) {
        // One unreadable playlist must not hide the rest.
      }
    }
  }
  return JSON.stringify({ name: library.name(), songs, playlists });
}
