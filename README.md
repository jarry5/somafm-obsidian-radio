# SomaFM Radio for Obsidian

An unofficial radio player for listening to [SomaFM](https://somafm.com/) stations directly inside Obsidian.

> This plugin is **not affiliated with SomaFM**. Please review and respect SomaFM's Terms of Service: https://somafm.com/legal/tos.html.

## Features

- Browse the full SomaFM station catalog with search, favorites, and sorting (default, listeners, title).
- Automatically picks the highest-bitrate compatible `highest` quality stream (AAC / MP3) and falls back across servers and formats on error or timeout.
- Automatic reconnect with exponential backoff (up to 5 attempts) when a stream drops.
- Live track history (now playing and recently played tracks), polled every 30 seconds only while actively playing and visible.
- Per-station Play/Pause buttons (great on mobile and touchpads), Mute toggle, Copy current track, Sleep timer (15 / 30 / 60 min), and a compact status bar mini-player on desktop.
- Remembers the last selected station (without auto-playing), volume, mute state, favorites, sort order, and a compacted local catalog cache.
- Lightweight DOM updates — artwork and search focus stay intact during updates.

## Commands

- **Open SomaFM** — reveals or opens the SomaFM sidebar view.
- **Play / Pause radio** — toggles playback for the current or last station.
- **Stop radio** — stops playback and frees the stream buffer.
- **Copy current track** — copies `Artist — Title` to the clipboard.

## Network Usage

This plugin connects to `https://somafm.com` (and the stream servers listed in SomaFM's `.pls` playlists) to fetch:

- The station catalog (`channels.json`)
- Stream playlists (`.pls`) and audio streams
- Station artwork images
- Now-playing and recent track history (`songs/<channel-id>.json`)

No telemetry or third-party tracking is used.

## Installation

### Community Plugins (after review)
1. Open **Settings → Community plugins → Browse**.
2. Search for **SomaFM Radio**.
3. Click **Install**, then **Enable**.

### BRAT (beta / early access)
1. Install the **BRAT** plugin from Community Plugins.
2. Add `jarry5/somafm-obsidian-radio`.
3. Enable **SomaFM Radio**.

### Manual
1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub Release.
2. Place them in `<vault>/.obsidian/plugins/somafm-radio/`.
3. Reload Obsidian and enable **SomaFM Radio** in **Settings → Community plugins**.

## License

MIT — see [LICENSE](./LICENSE).
