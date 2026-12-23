const { Plugin, ItemView, Notice, Setting, Menu, requestUrl, setIcon } = require('obsidian');

const VIEW_TYPE = 'somafm-radio-view';
const API_BASE = 'https://somafm.com';
const SONG_POLL_MS = 30 * 1000;
const CHANNEL_POLL_MS = 10 * 60 * 1000;
const STREAM_ATTEMPT_TIMEOUT_MS = 10 * 1000;
const MAX_RECONNECT_ATTEMPTS = 5;
const VALID_SORTS = ['default', 'listeners', 'title'];

const DEFAULT_DATA = {
  favorites: [],
  volume: 0.7,
  muted: false,
  historyOpen: true,
  sortBy: 'default',
  lastChannelId: null,
  cachedChannels: [],
};

function clampVolume(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_DATA.volume;
  return Math.max(0, Math.min(1, num));
}

function parsePlaylistRate(url) {
  try {
    const suffix = new URL(url).pathname.match(/(\d+)\.pls$/i);
    if (!suffix) return 128;
    const rate = Number(suffix[1]);
    return rate === 130 ? 128 : rate;
  } catch (_) {
    return 128;
  }
}

function compactChannel(channel) {
  const playlists = Array.isArray(channel.playlists)
    ? channel.playlists
        .filter(
          p =>
            p &&
            p.quality === 'highest' &&
            (p.format === 'mp3' || p.format === 'aac') &&
            typeof p.url === 'string' &&
            /^https:\/\//i.test(p.url)
        )
        .map(p => ({ url: p.url, format: p.format, quality: p.quality }))
    : [];

  return {
    id: String(channel.id),
    title: String(channel.title || channel.id),
    description: typeof channel.description === 'string' ? channel.description : '',
    genre: typeof channel.genre === 'string' ? channel.genre : '',
    image: typeof channel.image === 'string' && /^https:\/\//i.test(channel.image) ? channel.image : '',
    listeners: Number.isFinite(Number(channel.listeners)) ? Number(channel.listeners) : undefined,
    playlists,
  };
}

function channelSignature(channels) {
  return channels
    .map(c => `${c.id}:${c.title}:${(c.playlists || []).map(p => p.url).join(',')}`)
    .join('|');
}

function formatListeners(station) {
  const value = Number(station.listeners);
  return station.listeners !== undefined && station.listeners !== '' && Number.isFinite(value)
    ? `${value.toLocaleString()} listeners`
    : 'Listeners: N/A';
}

function formatTrack(song) {
  if (!song) return '';
  return [song.artist, song.title].filter(Boolean).join(' — ');
}

function normalizeData(raw) {
  const merged = Object.assign({}, DEFAULT_DATA, raw && typeof raw === 'object' ? raw : {});
  merged.favorites = Array.isArray(merged.favorites) ? merged.favorites.map(String) : [];
  merged.volume = clampVolume(merged.volume);
  merged.muted = Boolean(merged.muted);
  merged.historyOpen = merged.historyOpen !== false;
  merged.sortBy = VALID_SORTS.includes(merged.sortBy) ? merged.sortBy : 'default';
  merged.lastChannelId = typeof merged.lastChannelId === 'string' ? merged.lastChannelId : null;
  merged.cachedChannels = Array.isArray(merged.cachedChannels)
    ? merged.cachedChannels.filter(c => c && c.id && Array.isArray(c.playlists)).map(compactChannel)
    : [];
  return merged;
}

module.exports = class RadioPlugin extends Plugin {
  async onload() {
    this.data = normalizeData(await this.loadData());
    this.channels = this.data.cachedChannels;
    this.channelsSignature = channelSignature(this.channels);

    this.audio = new Audio();
    this.audio.preload = 'none';
    this.audio.volume = this.data.volume;
    this.audio.muted = this.data.muted;

    this.current = this.data.lastChannelId
      ? this.channels.find(c => c.id === this.data.lastChannelId) || null
      : null;
    this.songs = [];
    this.songsError = false;
    this.lastSongsAt = 0;
    this.quality = '';
    this.status = this.current ? 'Paused' : 'Select a station';
    this.wantPlaying = false;
    this.seq = 0;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.sleepTimer = null;
    this.sleepEndsAt = 0;

    this.bindAudioEvents();
    this.setupStatusBar();

    this.registerView(VIEW_TYPE, leaf => new RadioView(leaf, this));
    this.addRibbonIcon('radio', 'Open SomaFM', () => this.openView());

    this.addCommand({
      id: 'open-radio',
      name: 'Open SomaFM',
      callback: () => this.openView(),
    });
    this.addCommand({
      id: 'toggle-radio',
      name: 'Play / Pause radio',
      callback: () => this.togglePlayback(),
    });
    this.addCommand({
      id: 'stop-radio',
      name: 'Stop radio',
      callback: () => this.stop(),
    });
    this.addCommand({
      id: 'copy-track',
      name: 'Copy current track',
      callback: () => this.copyCurrentTrack(),
    });

    this.registerDomEvent(document, 'visibilitychange', () => {
      if (!document.hidden && this.current && this.wantPlaying) {
        if (Date.now() - this.lastSongsAt >= SONG_POLL_MS) {
          this.loadSongs(this.current.id);
        }
      }
    });

    this.registerInterval(
      window.setInterval(() => {
        if (this.current && this.wantPlaying && this.status === 'Playing' && !document.hidden) {
          this.loadSongs(this.current.id);
        }
      }, SONG_POLL_MS)
    );

    this.registerInterval(
      window.setInterval(() => {
        if (!document.hidden) this.loadChannels(true);
      }, CHANNEL_POLL_MS)
    );

    this.registerInterval(
      window.setInterval(() => {
        if (this.sleepEndsAt) this.refresh({ playback: true });
      }, 15 * 1000)
    );

    this.loadChannels(true);
  }

  bindAudioEvents() {
    this.onAudioPlaying = () => {
      this.clearReconnect();
      this.reconnectAttempts = 0;
      this.status = 'Playing';
      this.refresh({ current: true, playback: true, stations: true });
      if (this.current && Date.now() - this.lastSongsAt >= SONG_POLL_MS) {
        this.loadSongs(this.current.id);
      }
    };

    this.onAudioWaiting = () => {
      if (this.wantPlaying && this.status !== 'Connecting…' && this.status !== 'Reconnecting…') {
        this.status = 'Buffering…';
        this.refresh({ current: true, playback: true });
      }
    };

    this.onAudioIssue = () => {
      if (!this.wantPlaying || !this.current) return;
      this.scheduleReconnect();
    };

    this.audio.addEventListener('playing', this.onAudioPlaying);
    this.audio.addEventListener('waiting', this.onAudioWaiting);
    this.audio.addEventListener('stalled', this.onAudioWaiting);
    this.audio.addEventListener('error', this.onAudioIssue);
    this.audio.addEventListener('ended', this.onAudioIssue);
  }

  unbindAudioEvents() {
    if (!this.audio) return;
    this.audio.removeEventListener('playing', this.onAudioPlaying);
    this.audio.removeEventListener('waiting', this.onAudioWaiting);
    this.audio.removeEventListener('stalled', this.onAudioWaiting);
    this.audio.removeEventListener('error', this.onAudioIssue);
    this.audio.removeEventListener('ended', this.onAudioIssue);
  }

  setupStatusBar() {
    if (typeof this.addStatusBarItem !== 'function') return;
    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass('radio-status-bar');
    this.statusBarEl.hide();

    this.statusBarIcon = this.statusBarEl.createSpan({ cls: 'radio-status-bar-icon' });
    this.statusBarText = this.statusBarEl.createSpan({ cls: 'radio-status-bar-text' });

    this.statusBarIcon.addEventListener('click', event => {
      event.stopPropagation();
      this.togglePlayback();
    });
    this.statusBarEl.addEventListener('click', () => this.openView());
    this.updateStatusBar();
  }

  updateStatusBar() {
    if (!this.statusBarEl) return;
    if (!this.current) {
      this.statusBarEl.hide();
      return;
    }

    const playing = this.wantPlaying && (this.status === 'Playing' || this.status === 'Buffering…');
    const track = formatTrack(this.songs[0]);
    const label = track ? `${this.current.title}: ${track}` : `${this.current.title} (${this.status})`;

    this.statusBarIcon.empty();
    setIcon(this.statusBarIcon, playing ? 'pause' : 'play');
    this.statusBarIcon.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    this.statusBarText.setText(label);
    this.statusBarEl.setAttribute('title', `${label}\nClick to open panel, click icon to play/pause`);
    this.statusBarEl.show();
  }

  async openView() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      if (!leaf) return;
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    this.app.workspace.revealLeaf(leaf);
  }

  refresh(parts = { current: true, playback: true, history: true, stations: true }) {
    this.updateStatusBar();
    this.app.workspace.getLeavesOfType(VIEW_TYPE).forEach(leaf => {
      if (leaf.view && typeof leaf.view.update === 'function') {
        leaf.view.update(parts);
      }
    });
  }

  async saveSettings() {
    await this.saveData(this.data);
  }

  async loadChannels(silent = false) {
    try {
      const result = await requestUrl({ url: `${API_BASE}/channels.json`, throw: true });
      if (!result.json || !Array.isArray(result.json.channels)) {
        throw new Error('Invalid catalog format');
      }

      const nextChannels = result.json.channels
        .filter(c => c && c.id && Array.isArray(c.playlists))
        .map(compactChannel);
      const nextSignature = channelSignature(nextChannels);

      this.channels = nextChannels;
      if (this.current) {
        this.current = this.channels.find(c => c.id === this.current.id) || this.current;
      } else if (this.data.lastChannelId) {
        this.current = this.channels.find(c => c.id === this.data.lastChannelId) || null;
        if (this.current && this.status === 'Select a station') this.status = 'Paused';
      }

      // Only rewrite data.json when the catalog actually changed or on manual refresh.
      if (!silent || nextSignature !== this.channelsSignature) {
        this.channelsSignature = nextSignature;
        this.data.cachedChannels = nextChannels;
        await this.saveSettings();
      }

      this.refresh({ current: true, playback: true, stations: true });
    } catch (_) {
      if (!silent) new Notice('Failed to refresh the SomaFM catalog. Check your connection.');
      this.refresh({ stations: true });
    }
  }

  async loadSongs(id) {
    try {
      const result = await requestUrl({
        url: `${API_BASE}/songs/${encodeURIComponent(id)}.json`,
        throw: true,
      });
      if (this.current && this.current.id === id) {
        this.songs = result.json && Array.isArray(result.json.songs) ? result.json.songs : [];
        this.songsError = false;
        this.lastSongsAt = Date.now();
        this.refresh({ history: true });
      }
    } catch (_) {
      if (this.current && this.current.id === id) {
        this.songsError = true;
        this.refresh({ history: true });
      }
    }
  }

  async toggleFavorite(id) {
    this.data.favorites = this.data.favorites.includes(id)
      ? this.data.favorites.filter(x => x !== id)
      : [...this.data.favorites, id];
    await this.saveSettings();
    this.refresh({ current: true, stations: true });
  }

  async setMuted(muted) {
    this.data.muted = Boolean(muted);
    this.audio.muted = this.data.muted;
    await this.saveSettings();
    this.refresh({ playback: true });
  }

  setVolume(value) {
    this.audio.volume = clampVolume(value);
    this.data.volume = this.audio.volume;
    if (this.audio.volume > 0 && this.data.muted) {
      this.data.muted = false;
      this.audio.muted = false;
    }
  }

  async setSortBy(sortBy) {
    if (!VALID_SORTS.includes(sortBy) || this.data.sortBy === sortBy) return;
    this.data.sortBy = sortBy;
    await this.saveSettings();
    this.refresh({ stations: true });
  }

  setSleepTimer(minutes) {
    if (this.sleepTimer) {
      window.clearTimeout(this.sleepTimer);
      this.sleepTimer = null;
    }
    this.sleepEndsAt = 0;

    if (minutes > 0) {
      this.sleepEndsAt = Date.now() + minutes * 60 * 1000;
      this.sleepTimer = window.setTimeout(() => {
        this.sleepTimer = null;
        this.sleepEndsAt = 0;
        if (this.wantPlaying) {
          this.pause();
          new Notice('SomaFM: playback paused by sleep timer.');
        } else {
          this.refresh({ playback: true });
        }
      }, minutes * 60 * 1000);
      new Notice(`Sleep timer set for ${minutes} min.`);
    } else {
      new Notice('Sleep timer disabled.');
    }

    this.refresh({ playback: true });
  }

  getSleepMinutesLeft() {
    if (!this.sleepEndsAt) return 0;
    return Math.max(0, Math.ceil((this.sleepEndsAt - Date.now()) / 60000));
  }

  clearReconnect() {
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer) return;
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.wantPlaying = false;
      this.status = 'Stream disconnected';
      this.refresh({ current: true, playback: true, stations: true });
      new Notice('SomaFM stream disconnected. Unable to reconnect.');
      return;
    }

    const delayMs = Math.min(30000, 2000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.status = 'Reconnecting…';
    this.refresh({ current: true, playback: true });

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.wantPlaying && this.current) {
        this.play(this.current, true);
      }
    }, delayMs);
  }

  resetAudioBuffer() {
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
  }

  canPlayFormat(format) {
    if (format === 'mp3') {
      return Boolean(this.audio.canPlayType('audio/mpeg'));
    }
    if (format === 'aac') {
      return Boolean(
        this.audio.canPlayType('audio/aac') ||
          this.audio.canPlayType('audio/aacp') ||
          this.audio.canPlayType('audio/mp4; codecs="mp4a.40.2"')
      );
    }
    return false;
  }

  playWithTimeout(url, seq) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = fn => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        fn();
      };

      const timer = window.setTimeout(() => {
        done(() => reject(new Error('Stream timeout')));
      }, STREAM_ATTEMPT_TIMEOUT_MS);

      this.audio.src = url;
      Promise.resolve(this.audio.play())
        .then(() => {
          if (seq !== this.seq) {
            done(() => resolve(false));
          } else {
            done(() => resolve(true));
          }
        })
        .catch(err => done(() => reject(err)));
    });
  }

  async play(channel, isReconnect = false) {
    if (!channel) return;
    this.clearReconnect();
    const seq = ++this.seq;
    this.resetAudioBuffer();

    const isSameChannel = this.current && this.current.id === channel.id;
    this.current = channel;
    this.wantPlaying = true;
    if (!isReconnect) {
      this.reconnectAttempts = 0;
      if (this.data.lastChannelId !== channel.id) {
        this.data.lastChannelId = channel.id;
        this.saveSettings();
      }
    }
    if (!isSameChannel) {
      this.songs = [];
      this.songsError = false;
      this.lastSongsAt = 0;
    }

    this.quality = '';
    this.status = isReconnect ? 'Reconnecting…' : 'Connecting…';
    this.refresh({ current: true, playback: true, history: !isSameChannel, stations: true });
    if (!isReconnect) this.loadSongs(channel.id);

    const options = (channel.playlists || [])
      .filter(p => p && p.quality === 'highest' && /^https:\/\//i.test(p.url))
      .map(p => ({ ...p, rate: parsePlaylistRate(p.url) }))
      .filter(p => this.canPlayFormat(p.format))
      .sort((a, b) => b.rate - a.rate || (a.format === 'aac' ? -1 : 1));

    for (const option of options) {
      if (seq !== this.seq) return;
      try {
        const playlist = await requestUrl({ url: option.url, throw: true });
        const urls = [...playlist.text.matchAll(/^File\d+=(https:\/\/[^\s]+)\s*$/gim)].map(m => m[1]);
        for (const url of urls) {
          if (seq !== this.seq) return;
          try {
            this.quality = `${option.format.toUpperCase()} ${option.rate} kbps`;
            const started = await this.playWithTimeout(url, seq);
            if (!started || seq !== this.seq) return;
            this.refresh({ current: true, playback: true, stations: true });
            return;
          } catch (_) {
            // Try the next server URL in this playlist.
          }
        }
      } catch (_) {
        // Try the next format option.
      }
    }

    if (seq === this.seq) {
      if (isReconnect) {
        this.scheduleReconnect();
      } else {
        this.wantPlaying = false;
        this.status = 'Connection failed';
        this.refresh({ current: true, playback: true, stations: true });
        new Notice('Unable to play this station. Check your connection and try again.');
      }
    }
  }

  pause() {
    if (!this.current) return;
    this.clearReconnect();
    this.wantPlaying = false;
    ++this.seq;
    this.resetAudioBuffer();
    this.status = 'Paused';
    this.refresh({ current: true, playback: true, stations: true });
  }

  resume() {
    if (this.current) this.play(this.current);
  }

  togglePlayback() {
    if (!this.current) {
      new Notice('Select a station in the SomaFM panel.');
      this.openView();
      return;
    }
    if (this.wantPlaying) this.pause();
    else this.resume();
  }

  stop() {
    this.clearReconnect();
    if (this.sleepTimer) {
      window.clearTimeout(this.sleepTimer);
      this.sleepTimer = null;
    }
    this.sleepEndsAt = 0;
    this.wantPlaying = false;
    this.reconnectAttempts = 0;
    ++this.seq;
    this.current = null;
    this.songs = [];
    this.songsError = false;
    this.lastSongsAt = 0;
    this.quality = '';
    this.status = 'Select a station';
    this.resetAudioBuffer();
    this.refresh({ current: true, playback: true, history: true, stations: true });
  }

  async copyCurrentTrack() {
    const text = formatTrack(this.songs[0]);
    if (!text) {
      new Notice('Current track is not available yet.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      new Notice(`Copied: ${text}`);
    } catch (_) {
      new Notice('Failed to copy track to clipboard.');
    }
  }

  onunload() {
    this.clearReconnect();
    if (this.sleepTimer) {
      window.clearTimeout(this.sleepTimer);
      this.sleepTimer = null;
    }
    this.unbindAudioEvents();
    this.resetAudioBuffer();
    if (this.statusBarEl) this.statusBarEl.remove();
  }
};

class RadioView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.query = '';
    this.onlyFavorites = false;
    this.currentArtSrc = null;
  }

  getViewType() {
    return VIEW_TYPE;
  }

  getDisplayText() {
    return 'SomaFM';
  }

  getIcon() {
    return 'radio';
  }

  iconButton(parent, icon, label, onClick, cls = '') {
    const button = parent.createEl('button', {
      cls: `radio-icon-button${cls ? ' ' + cls : ''}`,
      attr: { 'aria-label': label, title: label, type: 'button' },
    });
    setIcon(button, icon);
    button.addEventListener('click', onClick);
    return button;
  }

  setButtonIcon(button, icon, label) {
    button.empty();
    setIcon(button, icon);
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  }

  artwork(parent, station, cls) {
    if (station.image && /^https:\/\//i.test(station.image)) {
      const img = parent.createEl('img', {
        cls,
        attr: { src: station.image, alt: '', loading: 'lazy' },
      });
      img.addEventListener('error', () => {
        img.addClass('is-unavailable');
      });
      return img;
    }
    return parent.createDiv({ cls: `${cls} is-unavailable` });
  }

  async onOpen() {
    const el = this.contentEl;
    el.empty();
    el.addClass('personal-radio');

    const header = el.createDiv({ cls: 'radio-header' });
    header.createEl('h3', { text: 'SomaFM' });

    this.currentSlot = el.createDiv({ cls: 'radio-current-slot' });

    // Playback controls bar (created once, updated in place)
    const playback = el.createDiv({ cls: 'radio-playback' });
    this.playToggleBtn = this.iconButton(
      playback,
      'play',
      'Resume playback',
      () => this.plugin.togglePlayback(),
      'radio-pause-button'
    );

    this.muteBtn = this.iconButton(
      playback,
      'volume-2',
      'Mute',
      () => this.plugin.setMuted(!this.plugin.data.muted),
      'radio-volume-button'
    );

    this.volumeSlider = playback.createEl('input', {
      cls: 'radio-volume-slider',
      type: 'range',
      attr: { min: '0', max: '100', step: '1', 'aria-label': 'Volume' },
    });
    this.volumeValue = playback.createEl('span', { cls: 'radio-volume-value' });

    this.volumeSlider.addEventListener('input', () => {
      this.plugin.setVolume(Number(this.volumeSlider.value) / 100);
      this.updatePlayback();
    });
    this.volumeSlider.addEventListener('change', () => this.plugin.saveSettings());

    this.copyTrackBtn = this.iconButton(
      playback,
      'copy',
      'Copy current track',
      () => this.plugin.copyCurrentTrack(),
      'radio-compact-action'
    );

    this.sleepBtn = playback.createEl('button', {
      cls: 'radio-icon-button radio-sleep-button',
      attr: { 'aria-label': 'Sleep timer', title: 'Sleep timer', type: 'button' },
    });
    this.sleepBtn.addEventListener('click', event => this.openSleepMenu(event));

    // Track history section
    this.historyDetails = el.createEl('details', { cls: 'radio-history' });
    this.historyDetails.open = this.plugin.data.historyOpen !== false;
    this.historyDetails.createEl('summary', { text: 'Now & recently played' });
    this.historyBody = this.historyDetails.createDiv({ cls: 'radio-history-body' });
    this.historyDetails.addEventListener('toggle', () => {
      if (this.plugin.data.historyOpen !== this.historyDetails.open) {
        this.plugin.data.historyOpen = this.historyDetails.open;
        this.plugin.saveSettings();
      }
    });

    // Stations list header and controls
    const listHeader = el.createDiv({ cls: 'radio-list-heading' });
    const listTitle = listHeader.createDiv({ cls: 'radio-list-title' });
    listTitle.createEl('h4', { text: 'Stations' });
    this.countBadge = listTitle.createEl('span', { cls: 'radio-count', text: '0' });
    this.iconButton(listHeader, 'refresh-cw', 'Refresh stations', () => this.plugin.loadChannels());

    this.searchInput = el.createEl('input', {
      type: 'search',
      placeholder: 'Search stations',
      value: this.query,
      cls: 'radio-search',
      attr: { 'aria-label': 'Search stations' },
    });
    this.searchInput.addEventListener('input', () => {
      this.query = this.searchInput.value;
      this.updateStations();
    });

    const filterRow = new Setting(el)
      .setName('Favorites only')
      .setClass('radio-filter')
      .addToggle(t =>
        t.setValue(this.onlyFavorites).onChange(v => {
          this.onlyFavorites = v;
          this.updateStations();
        })
      );

    this.sortSelect = filterRow.controlEl.createEl('select', {
      cls: 'radio-sort-select dropdown',
      attr: { 'aria-label': 'Sort stations' },
    });
    [
      ['default', 'Default'],
      ['listeners', 'Listeners'],
      ['title', 'Name'],
    ].forEach(([value, text]) => {
      this.sortSelect.createEl('option', { value, text });
    });
    this.sortSelect.value = this.plugin.data.sortBy;
    this.sortSelect.addEventListener('change', () => {
      this.plugin.setSortBy(this.sortSelect.value);
    });

    this.stationContainer = el.createDiv({ cls: 'radio-station-list' });

    this.update({ current: true, playback: true, history: true, stations: true });
  }

  openSleepMenu(event) {
    const menu = new Menu();
    const activeLeft = this.plugin.getSleepMinutesLeft();
    const items = [
      [15, '15 minutes'],
      [30, '30 minutes'],
      [60, '60 minutes'],
    ];

    items.forEach(([minutes, label]) => {
      menu.addItem(item =>
        item.setTitle(label).setIcon('timer').onClick(() => this.plugin.setSleepTimer(minutes))
      );
    });

    if (activeLeft > 0) {
      menu.addSeparator();
      menu.addItem(item =>
        item
          .setTitle(`Cancel (${activeLeft} min left)`)
          .setIcon('x')
          .onClick(() => this.plugin.setSleepTimer(0))
      );
    }

    menu.showAtMouseEvent(event);
  }

  update(parts = { current: true, playback: true, history: true, stations: true }) {
    if (!this.currentSlot) return;
    if (parts.current) this.updateCurrent();
    if (parts.playback) this.updatePlayback();
    if (parts.history) this.updateHistory();
    if (parts.stations) this.updateStations();
  }

  updateCurrent() {
    const p = this.plugin;
    const slot = this.currentSlot;

    if (!p.current) {
      this.currentArtSrc = null;
      slot.empty();
      slot.createEl('p', { cls: 'radio-empty', text: p.status });
      return;
    }

    const nextArt = p.current.image || '';
    const reuseCard = slot.querySelector('.radio-current') && this.currentArtSrc === nextArt;
    const metaText = [p.quality, formatListeners(p.current)].filter(Boolean).join(' · ');
    const favorite = p.data.favorites.includes(p.current.id);

    if (reuseCard) {
      this.currentStatusEl.setText(p.status);
      this.currentTitleEl.setText(p.current.title);
      this.currentMetaEl.setText(metaText);
      this.currentFavBtn.toggleClass('is-favorite', favorite);
      this.currentFavBtn.setAttribute(
        'aria-label',
        favorite ? 'Remove current station from favorites' : 'Add current station to favorites'
      );
      this.currentFavBtn.setAttribute(
        'title',
        favorite ? 'Remove current station from favorites' : 'Add current station to favorites'
      );
      return;
    }

    slot.empty();
    this.currentArtSrc = nextArt;
    const current = slot.createDiv({ cls: 'radio-current' });
    this.artwork(current, p.current, 'radio-current-art');
    const info = current.createDiv({ cls: 'radio-current-info' });
    this.currentStatusEl = info.createDiv({ cls: 'radio-eyebrow', text: p.status });
    this.currentTitleEl = info.createDiv({ cls: 'radio-current-title', text: p.current.title });
    this.currentMetaEl = info.createDiv({ cls: 'radio-meta', text: metaText });
    this.currentFavBtn = this.iconButton(
      current,
      'star',
      favorite ? 'Remove current station from favorites' : 'Add current station to favorites',
      () => p.toggleFavorite(p.current.id),
      favorite ? 'is-favorite' : ''
    );
  }

  updatePlayback() {
    const p = this.plugin;
    const playing = p.wantPlaying;
    this.setButtonIcon(
      this.playToggleBtn,
      playing ? 'pause' : 'play',
      playing ? 'Pause' : 'Resume playback'
    );
    this.playToggleBtn.disabled = !p.current;

    const percent = p.data.muted ? 0 : Math.round(p.audio.volume * 100);
    const volIcon = p.data.muted || percent === 0 ? 'volume-x' : percent < 50 ? 'volume-1' : 'volume-2';
    this.setButtonIcon(this.muteBtn, volIcon, p.data.muted ? 'Unmute' : 'Mute');

    this.volumeSlider.value = String(Math.round(p.audio.volume * 100));
    this.volumeSlider.style.setProperty('--radio-volume-percent', `${percent}%`);
    this.volumeValue.setText(p.data.muted ? 'Mute' : `${percent}%`);

    this.copyTrackBtn.disabled = !p.songs.length;

    const sleepLeft = p.getSleepMinutesLeft();
    this.sleepBtn.empty();
    if (sleepLeft > 0) {
      this.sleepBtn.addClass('is-active');
      this.sleepBtn.createSpan({ text: `${sleepLeft}m`, cls: 'radio-sleep-label' });
      this.sleepBtn.setAttribute('title', `Sleep timer: ${sleepLeft} min left`);
      this.sleepBtn.setAttribute('aria-label', `Sleep timer: ${sleepLeft} min left`);
    } else {
      this.sleepBtn.removeClass('is-active');
      setIcon(this.sleepBtn, 'timer');
      this.sleepBtn.setAttribute('title', 'Sleep timer');
      this.sleepBtn.setAttribute('aria-label', 'Sleep timer');
    }
  }

  updateHistory() {
    const p = this.plugin;
    if (!p.current) {
      this.historyDetails.hide();
      return;
    }

    this.historyDetails.show();
    this.historyBody.empty();

    if (p.songsError) {
      this.historyBody.createEl('p', { cls: 'radio-empty', text: 'Unable to load track history.' });
      return;
    }

    if (!p.songs.length) {
      this.historyBody.createEl('p', { cls: 'radio-empty', text: 'Track info is not available yet.' });
      return;
    }

    const list = this.historyBody.createEl('ul', { cls: 'radio-tracks' });
    p.songs.forEach((song, i) => {
      const time = Number(song.date)
        ? new Date(Number(song.date) * 1000).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '';
      const row = list.createEl('li');
      row.createDiv({ cls: 'radio-track-time', text: i === 0 ? 'NOW' : time });
      const track = row.createDiv({ cls: 'radio-track-info' });
      track.createDiv({ cls: 'radio-track-title', text: formatTrack(song) || 'Untitled track' });
      if (song.album) track.createDiv({ cls: 'radio-track-album', text: song.album });
    });
  }

  getFilteredStations() {
    const p = this.plugin;
    const q = this.query.trim().toLowerCase();
    const list = p.channels.filter(
      c =>
        (!this.onlyFavorites || p.data.favorites.includes(c.id)) &&
        (!q || `${c.title} ${c.description || ''} ${c.genre || ''}`.toLowerCase().includes(q))
    );

    if (p.data.sortBy === 'listeners') {
      return [...list].sort((a, b) => (Number(b.listeners) || 0) - (Number(a.listeners) || 0));
    }
    if (p.data.sortBy === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }

  updateStations() {
    const p = this.plugin;
    const el = this.stationContainer;
    if (!el) return;

    this.countBadge.setText(String(p.channels.length));
    if (this.sortSelect.value !== p.data.sortBy) {
      this.sortSelect.value = p.data.sortBy;
    }

    const stations = this.getFilteredStations();
    const scrollTop = el.scrollTop;
    el.empty();

    if (!stations.length) {
      el.createEl('p', {
        cls: 'radio-empty',
        text: p.channels.length ? 'No matching stations.' : 'Loading station catalog…',
      });
      return;
    }

    stations.forEach(c => {
      const favorite = p.data.favorites.includes(c.id);
      const isCurrent = Boolean(p.current && p.current.id === c.id);
      const isPlayingCurrent = isCurrent && p.wantPlaying;

      const card = el.createDiv({
        cls: `radio-station${isCurrent ? ' is-current' : ''}`,
        attr: {
          tabindex: '0',
          title: 'Double-click to play station',
          'aria-label': `${c.title}. Double-click or press Enter to play`,
        },
      });
      card.addEventListener('dblclick', event => {
        if (!event.target.closest('button')) p.play(c);
      });
      card.addEventListener('keydown', event => {
        if (event.key === 'Enter' && event.target === card) {
          event.preventDefault();
          p.play(c);
        }
      });

      this.artwork(card, c, 'radio-station-art');
      const info = card.createDiv({ cls: 'radio-station-info' });
      info.createDiv({ cls: 'radio-station-title', text: c.title });
      info.createDiv({ cls: 'radio-station-description', text: c.description || '' });
      const meta = info.createDiv({ cls: 'radio-station-listeners' });
      const users = meta.createSpan({ cls: 'radio-users-icon' });
      setIcon(users, 'users');
      meta.createSpan({ text: formatListeners(c) });

      const actions = card.createDiv({ cls: 'radio-station-actions' });
      this.iconButton(
        actions,
        isPlayingCurrent ? 'pause' : 'play',
        isPlayingCurrent ? `Pause ${c.title}` : `Play ${c.title}`,
        event => {
          event.stopPropagation();
          if (isPlayingCurrent) p.pause();
          else p.play(c);
        },
        isPlayingCurrent ? 'is-playing' : ''
      );
      this.iconButton(
        actions,
        'star',
        favorite ? `Remove ${c.title} from favorites` : `Add ${c.title} to favorites`,
        event => {
          event.stopPropagation();
          p.toggleFavorite(c.id);
        },
        favorite ? 'is-favorite' : ''
      );
    });

    el.scrollTop = scrollTop;
  }
}
