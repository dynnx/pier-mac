// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Apple Music library",
  "music.appleMusic.intro":
    "Browse and play the playlists, songs and albums from the Music app on this Mac. Press Connect, then allow Harbor to control Music when macOS asks.",
  "music.appleMusic.audio":
    "Apple Music plays through the Music app, so Harbor’s equalizer, crossfade, speakers and downloads do not apply to it.",
  "music.appleMusic.refresh": "Refresh",
  "music.appleMusic.empty":
    "Nothing in your Music library yet. Add songs or playlists in the Music app, then refresh.",
  "music.appleMusic.connecting":
    "Reading your Music library. If macOS asks whether Harbor may control Music, choose Allow.",
  "music.appleMusic.missing": "The Music app was not found on this Mac.",
  "music.appleMusic.permission":
    "Harbor is not allowed to control Music. Open System Settings, then Privacy & Security, then Automation, turn on Music under Harbor, and connect again.",
  "music.appleMusic.unreachable":
    "Harbor could not reach the Music app. Open Music, then try again.",
  "music.appleMusic.timeout":
    "The Music app took too long to answer. Check whether it is showing a message, then try again.",
  "music.appleMusic.failed": "The Music app could not do that. Try again.",
  "music.appleMusic.gone": "This song is no longer in your Music library. Refresh Apple Music.",
  "music.appleMusic.notConnected": "Connect Apple Music in Connections first.",
  "music.appleMusic.wontStart":
    "Music did not start this song. Open Music and check that you are signed in, your subscription is active, and the song plays there.",
  "music.appleMusic.outside": "Apple Music plays inside the Music app, so it cannot be used here.",
  "music.appleMusic.row.playlists": "Apple Music playlists",
  "music.appleMusic.row.recent": "Recently added in Apple Music",
  "music.appleMusic.row.favorites": "Apple Music favorites",
  "music.appleMusic.row.albums": "Apple Music albums",
  "music.appleMusic.row.artists": "Apple Music artists",
  "music.appleMusic.row.artist-albums": "Albums",
  "music.cast.appleMusic":
    "Apple Music plays inside the Music app and cannot be sent from Harbor. Use AirPlay in Music.",
};

export default appleMusic;
