<div align="center">

<img src="docs/google-tv/icon.png" width="110" alt="Harbor icon">

# Harbor Plus for Mac

The Harbor you know on the Mac, with the same themes and settings, plus Subling, more sports, more manga, free live channels and your iPhone as the remote.

[**Install**](#install) · [**What's added**](#whats-added) · [**Harbor for Apple TV**](https://github.com/dynnx/HarborTV) · [**Harbor for iPhone and iPad**](https://github.com/dynnx/Harbor-iOS) · [**Harbor for Google TV**](https://github.com/dynnx/HarborGoogleTV)

<img src="docs/mac/movies.jpg" width="90%" alt="Movies">

<img src="docs/mac/home.jpg" width="44%" alt="Home"> <img src="docs/mac/anime.jpg" width="44%" alt="Anime">

<img src="docs/mac/subling.jpg" width="60%" alt="Subling in the player">

</div>

> [!NOTE]
> This is an unofficial version of [Harbor](https://github.com/HarborCommunity/Harbor). It is a separate app: it sits beside the official Harbor and never changes it.

## The Harbor apps

| Device | App | Get it |
| --- | --- | --- |
| Mac | **Harbor Plus for Mac** (you are here) | [Install](#install) |
| iPhone, iPad | [Harbor for iPhone and iPad](https://github.com/dynnx/Harbor-iOS) | [Install](https://github.com/dynnx/Harbor-iOS#install) |
| Apple TV | [Harbor for Apple TV](https://github.com/dynnx/HarborTV) | [Install](https://github.com/dynnx/HarborTV#install) |
| Google TV, Android TV | [Harbor for Google TV](https://github.com/dynnx/HarborGoogleTV) | [Install](https://github.com/dynnx/HarborGoogleTV#install) |
| Any browser, from your own computer | [Harbor Server](https://github.com/dynnx/HarborServer) | [Install](https://github.com/dynnx/HarborServer#install) |
| Windows, Linux | [Harbor](https://github.com/HarborCommunity/Harbor), the original | [Releases](https://github.com/HarborCommunity/Harbor/releases) |

## Install

You need a Mac with Apple silicon (M1 or newer) and macOS 15 or newer. Pick one:

### A. One command

Paste this in Terminal:

```bash
curl -fsSL https://github.com/dynnx/HarborMac/releases/latest/download/install.sh | bash
```

It downloads Harbor Plus, checks the download, puts it in Applications and opens it.

### B. Download

1. Download **[Harbor.Plus.dmg](https://github.com/dynnx/HarborMac/releases/latest/download/Harbor.Plus.dmg)** and open it.
2. Drag Harbor Plus onto Applications.
3. Open it. macOS stops it the first time, because Harbor Plus isn't registered with Apple. Open **System Settings > Privacy & Security**, scroll down and press **Open Anyway**. You only do this once.

Harbor Plus updates itself after that. Choose **Public** or **Beta** in **Settings**.

**Already use Harbor?** The first time Harbor Plus opens, it starts with a copy of your themes, profiles, sign-ins and history. After that, each app keeps its own.

## What's added

- **Subling in the player.** Click a word in the subtitles for its meaning, with translations under the line and cards to learn from. Your words, cards and reader have their own page. Turn it on or off with <kbd>Shift</kbd> <kbd>U</kbd>.
- **Sports:** only your teams, winter sports calendars, win probability, shot maps, injuries, esports rankings and replays, highlights, and alerts before games.
- **Manga:** one catalogue over all your sources, a choice of source for each title, new chapters, reading stats, and extensions by link.
- **Books:** one library over free sources such as Project Gutenberg, with downloads and reading aloud.
- **Apple Music:** plays the library and playlists from your Mac's Music app. No key needed.
- **Watch Together:** start a room and send friends with Harbor Plus the code. No account and nothing to set up: the messages travel encrypted over free public servers.
- **The same on every device:** sign in with GitHub and your profiles, themes, teams and settings follow you to the other Harbor apps. With a passphrase only you know, keys, sign-ins, addons and extensions come along too, encrypted.
- **Casting** to AirPlay, Chromecast, Roku, DLNA and other Harbor apps.
- **A look to choose:** the new Studio look or the classic one, with the menu you prefer.
- **Live TV:** free channel lists you can choose to add.
- **Your iPhone as the remote.** See below.
- **Around the app:** offline mode, kids pages that follow the profile's age, a PIN for manga and settings, and a festive look.

Nothing is added to your channels or manga sources until you say yes.

## Use your iPhone as the remote

1. On the Mac, open **Settings > Remotes** and turn on **Let iPhones find this computer**. If macOS asks about devices on your network, allow it.
2. On the iPhone, open [Harbor](https://github.com/dynnx/Harbor-iOS), go to **Settings > TV remote** and choose your Mac. Both need the same Wi-Fi.
3. Type the code the Mac shows. You only do this once.

It is off until you turn it on.

## Subling's keys

While Subling shows the subtitles, a few keys are its own:

| Key | What it does |
| --- | --- |
| <kbd>A</kbd> / <kbd>D</kbd> | Previous or next line |
| <kbd>S</kbd> | Play the line again |
| <kbd>Q</kbd> | Make a card |
| <kbd>B</kbd> | Bookmark the line |
| <kbd>1</kbd> to <kbd>4</kbd> over a word | How well you know it |

Prefer Harbor's keys? Switch this off in **Settings**, with the other subtitle options.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "Harbor Plus" Not Opened | System Settings > Privacy & Security > **Open Anyway**. The one command install skips this |
| "You can't use this version of the application" | Harbor Plus needs macOS 15 or newer |
| A title has no streams | Add an addon that has it. Harbor comes without any sources |

Still stuck? [Open an issue](https://github.com/dynnx/HarborMac/issues).

## For developers

To build it you need a Mac with Apple silicon, Xcode, [Homebrew](https://brew.sh), Node, [pnpm](https://pnpm.io) and [Rust](https://rustup.rs).

```bash
brew install mpv pkg-config meson ninja libarchive
scripts/mac-build.sh
```

The app lands in `build-mac/Harbor Plus.app`. Add `--install` to put it in Applications. The first build takes a while because it builds the video player too.

- A normal build only runs on the macOS version you build it on. `scripts/mac-build.sh --public` makes the one for macOS 15 and newer that releases use.
- `scripts/mac-build.sh --check` builds a test copy with its own data that a script can ask questions, see `src-tauri/src/check_door.rs`.
- Subling's files in `public/subling` come from its own project. Update them with `scripts/vendor-subling.mjs` and leave them as they are; everything that fits them into Harbor is in `public/subling/host` and `src/lib/subling`.
- `src-tauri/src/phone_link.rs` and `src/lib/tv-link` are the iPhone remote, the same one the TV apps have.
- The Google TV app is in here too, in `android-tv`. Its own home is [HarborGoogleTV](https://github.com/dynnx/HarborGoogleTV).

## Credits and license

[MIT](LICENSE). Harbor is made by [HarborCommunity](https://github.com/HarborCommunity/Harbor) and its contributors; this version adds to their work. [Subling](https://github.com/dynnx/Subling) is MIT too.

Harbor hosts no media and comes with no content addons. Use it with media you have the right to watch. It is not affiliated with Stremio or Apple.
