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
- Built-in UI localization (auto-follows Obsidian or selectable in Settings): English, Русский, Français, Español, Deutsch, Português, 简体中文, 日本語.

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

---

# SomaFM Radio для Obsidian

Неофициальный радиоплеер для прослушивания станций [SomaFM](https://somafm.com/) прямо в Obsidian.

## Возможности

- Полный каталог станций SomaFM с поиском, избранным и сортировкой (по умолчанию, по слушателям, по названию).
- Автоматический выбор совместимого потока с наибольшим объявленным битрейтом из вариантов `highest` (AAC / MP3) и переключение на другие серверы/форматы при ошибке или таймауте.
- Автоматическое переподключение с экспоненциальной задержкой (до 5 попыток) при обрыве потока.
- История эфира (текущий и недавно игравшие треки) с обновлением каждые 30 секунд только во время воспроизведения и при видимом окне.
- Кнопки Play/Pause на карточках станций (удобно и на мобильных/тачпаде), Mute, копирование текущего трека, таймер сна (15 / 30 / 60 мин) и компактный мини-плеер в статус-баре (на десктопе).
- Запоминает последнюю станцию (без автозапуска), громкость, mute, избранное, сортировку и компактный кэш каталога.
- Точечное обновление DOM — обложки и фокус в поиске не сбрасываются при обновлениях.
- Поддержка 8 языков интерфейса (авто по языку Obsidian или вручную в настройках): English, Русский, Français, Español, Deutsch, Português, 简体中文, 日本語.

## Команды

- **Open SomaFM** — открыть боковую панель SomaFM.
- **Play / Pause radio** — пауза / продолжить воспроизведение текущей или последней станции.
- **Stop radio** — остановить воспроизведение и очистить буфер потока.
- **Copy current track** — скопировать текущий трек (`Artist — Title`) в буфер обмена.

## Сетевые запросы

Плагин обращается к `https://somafm.com` (и к серверам потоков из `.pls`-плейлистов SomaFM) для получения:

- каталога станций (`channels.json`),
- плейлистов (`.pls`) и аудиопотоков,
- обложек станций,
- истории треков (`songs/<channel-id>.json`).

Телеметрия и сторонние трекеры не используются.

## Установка

### Из каталога Community Plugins
1. Откройте **Настройки → Сторонние плагины → Обзор**.
2. Найдите **SomaFM Radio**.
3. Нажмите **Установить**, затем **Включить**.

### Через BRAT
1. Установите плагин **BRAT** из каталога сторонних плагинов.
2. Добавьте `jarry5/somafm-obsidian-radio`.
3. Включите **SomaFM Radio**.

### Вручную
1. Скачайте `main.js`, `manifest.json` и `styles.css` из последнего GitHub Release.
2. Поместите их в `<хранилище>/.obsidian/plugins/somafm-radio/`.
3. Перезагрузите Obsidian и включите **SomaFM Radio** в **Настройки → Сторонние плагины**.

## Лицензия

MIT — см. [LICENSE](./LICENSE).
