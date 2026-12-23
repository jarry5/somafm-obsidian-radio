const {
  Plugin,
  ItemView,
  PluginSettingTab,
  Notice,
  Setting,
  Menu,
  requestUrl,
  setIcon,
  moment,
} = require('obsidian');

const VIEW_TYPE = 'somafm-radio-view';
const API_BASE = 'https://somafm.com';
const SONG_POLL_MS = 30 * 1000;
const CHANNEL_POLL_MS = 10 * 60 * 1000;
const STREAM_ATTEMPT_TIMEOUT_MS = 10 * 1000;
const MAX_RECONNECT_ATTEMPTS = 5;
const VALID_SORTS = ['default', 'listeners', 'title'];
const VALID_LANGS = ['auto', 'en', 'ru', 'fr', 'es', 'de', 'pt', 'zh', 'ja'];

const LOCALES = {
  en: {
    openSoma: 'Open SomaFM',
    toggleRadio: 'Play / Pause radio',
    stopRadio: 'Stop radio',
    copyTrackCmd: 'Copy current track',
    statusSelect: 'Select a station',
    statusPaused: 'Paused',
    statusPlaying: 'Playing',
    statusBuffering: 'Buffering…',
    statusConnecting: 'Connecting…',
    statusReconnecting: 'Reconnecting…',
    statusDisconnected: 'Stream disconnected',
    statusFailed: 'Connection failed',
    listeners: n => `${n} listeners`,
    listenersNA: 'Listeners: N/A',
    pause: 'Pause',
    play: 'Play',
    resume: 'Resume playback',
    statusBarTip: label => `${label}\nClick to open panel, click icon to play/pause`,
    catalogError: 'Failed to refresh the SomaFM catalog. Check your connection.',
    sleepSet: m => `Sleep timer set for ${m} min.`,
    sleepOff: 'Sleep timer disabled.',
    sleepStopped: 'SomaFM: playback paused by sleep timer.',
    sleepTimer: 'Sleep timer',
    sleepLeft: m => `Sleep timer: ${m} min left`,
    sleepCancel: m => `Cancel (${m} min left)`,
    sleepMinShort: m => `${m}m`,
    minutes: m => `${m} minutes`,
    disconnectedNotice: 'SomaFM stream disconnected. Unable to reconnect.',
    playFailedNotice: 'Unable to play this station. Check your connection and try again.',
    selectStationNotice: 'Select a station in the SomaFM panel.',
    noTrackNotice: 'Current track is not available yet.',
    copiedNotice: t => `Copied: ${t}`,
    copyFailedNotice: 'Failed to copy track to clipboard.',
    mute: 'Mute',
    unmute: 'Unmute',
    volume: 'Volume',
    muteShort: 'Mute',
    copyTrack: 'Copy current track',
    historySummary: 'Now & recently played',
    historyError: 'Unable to load track history.',
    historyEmpty: 'Track info is not available yet.',
    nowLabel: 'NOW',
    untitledTrack: 'Untitled track',
    stations: 'Stations',
    refreshStations: 'Refresh stations',
    searchPlaceholder: 'Search stations',
    favoritesOnly: 'Favorites only',
    sortStations: 'Sort stations',
    sortDefault: 'Default',
    sortListeners: 'Listeners',
    sortTitle: 'Name',
    noStations: 'No matching stations.',
    loadingCatalog: 'Loading station catalog…',
    doubleClickTip: 'Double-click to play station',
    stationAria: title => `${title}. Double-click or press Enter to play`,
    playStation: title => `Play ${title}`,
    pauseStation: title => `Pause ${title}`,
    addFav: title => `Add ${title} to favorites`,
    removeFav: title => `Remove ${title} from favorites`,
    addCurrentFav: 'Add current station to favorites',
    removeCurrentFav: 'Remove current station from favorites',
    kbps: 'kbps',
    settingsTitle: 'SomaFM Radio',
    settingsLang: 'Language',
    settingsLangDesc: 'Choose the interface language for the plugin.',
    settingsLangAuto: 'Auto (follow Obsidian)',
  },
  ru: {
    openSoma: 'Открыть SomaFM',
    toggleRadio: 'Пауза / Продолжить радио',
    stopRadio: 'Остановить радио',
    copyTrackCmd: 'Скопировать текущий трек',
    statusSelect: 'Выберите станцию',
    statusPaused: 'Пауза',
    statusPlaying: 'Играет',
    statusBuffering: 'Буферизация…',
    statusConnecting: 'Подключение…',
    statusReconnecting: 'Переподключение…',
    statusDisconnected: 'Поток прервался',
    statusFailed: 'Не удалось подключиться',
    listeners: n => `${n} слушают`,
    listenersNA: 'Слушатели: нет данных',
    pause: 'Пауза',
    play: 'Включить',
    resume: 'Продолжить воспроизведение',
    statusBarTip: label => `${label}\nКлик — открыть панель, клик по иконке — пауза/пуск`,
    catalogError: 'Не удалось обновить каталог SomaFM. Проверьте интернет.',
    sleepSet: m => `Таймер сна установлен на ${m} мин.`,
    sleepOff: 'Таймер сна отключён.',
    sleepStopped: 'SomaFM: воспроизведение остановлено по таймеру сна.',
    sleepTimer: 'Таймер сна',
    sleepLeft: m => `Таймер сна: осталось ${m} мин`,
    sleepCancel: m => `Отключить (осталось ${m} мин)`,
    sleepMinShort: m => `${m}м`,
    minutes: m => `${m} минут`,
    disconnectedNotice: 'Поток SomaFM прервался. Не удалось переподключиться.',
    playFailedNotice: 'Не удалось воспроизвести станцию. Проверьте сеть и повторите попытку.',
    selectStationNotice: 'Выберите станцию в панели SomaFM.',
    noTrackNotice: 'Текущий трек пока неизвестен.',
    copiedNotice: t => `Скопировано: ${t}`,
    copyFailedNotice: 'Не удалось скопировать трек в буфер обмена.',
    mute: 'Выключить звук',
    unmute: 'Включить звук',
    volume: 'Громкость',
    muteShort: 'Mute',
    copyTrack: 'Скопировать текущий трек',
    historySummary: 'Сейчас и недавно в эфире',
    historyError: 'Не удалось загрузить список треков.',
    historyEmpty: 'Данные о треках пока недоступны.',
    nowLabel: 'СЕЙЧАС',
    untitledTrack: 'Нет названия',
    stations: 'Станции',
    refreshStations: 'Обновить станции',
    searchPlaceholder: 'Поиск станции',
    favoritesOnly: 'Только избранное',
    sortStations: 'Сортировка станций',
    sortDefault: 'По умолчанию',
    sortListeners: 'По слушателям',
    sortTitle: 'По названию',
    noStations: 'Станции не найдены.',
    loadingCatalog: 'Загрузка каталога станций…',
    doubleClickTip: 'Двойной щелчок — включить станцию',
    stationAria: title => `${title}. Двойной щелчок или Enter — включить станцию`,
    playStation: title => `Включить ${title}`,
    pauseStation: title => `Пауза ${title}`,
    addFav: title => `Добавить ${title} в избранное`,
    removeFav: title => `Убрать ${title} из избранного`,
    addCurrentFav: 'Добавить текущую станцию в избранное',
    removeCurrentFav: 'Убрать текущую станцию из избранного',
    kbps: 'кбит/с',
    settingsTitle: 'SomaFM Radio',
    settingsLang: 'Язык',
    settingsLangDesc: 'Выберите язык интерфейса плагина.',
    settingsLangAuto: 'Авто (как в Obsidian)',
  },
  fr: {
    openSoma: 'Ouvrir SomaFM',
    toggleRadio: 'Lecture / Pause radio',
    stopRadio: 'Arrêter la radio',
    copyTrackCmd: 'Copier le titre en cours',
    statusSelect: 'Choisir une station',
    statusPaused: 'En pause',
    statusPlaying: 'En lecture',
    statusBuffering: 'Mise en mémoire tampon…',
    statusConnecting: 'Connexion…',
    statusReconnecting: 'Reconnexion…',
    statusDisconnected: 'Flux interrompu',
    statusFailed: 'Échec de connexion',
    listeners: n => `${n} auditeurs`,
    listenersNA: 'Auditeurs : N/D',
    pause: 'Pause',
    play: 'Lire',
    resume: 'Reprendre la lecture',
    statusBarTip: label => `${label}\nCliquez pour ouvrir, icône pour lecture/pause`,
    catalogError: 'Impossible d’actualiser le catalogue SomaFM. Vérifiez votre connexion.',
    sleepSet: m => `Minuterie de veille réglée sur ${m} min.`,
    sleepOff: 'Minuterie de veille désactivée.',
    sleepStopped: 'SomaFM : lecture mise en pause par la minuterie.',
    sleepTimer: 'Minuterie de veille',
    sleepLeft: m => `Minuterie : ${m} min restantes`,
    sleepCancel: m => `Annuler (${m} min restantes)`,
    sleepMinShort: m => `${m}m`,
    minutes: m => `${m} minutes`,
    disconnectedNotice: 'Flux SomaFM interrompu. Reconnexion impossible.',
    playFailedNotice: 'Impossible de lire cette station. Vérifiez votre réseau.',
    selectStationNotice: 'Choisissez une station dans le panneau SomaFM.',
    noTrackNotice: 'Le titre en cours n’est pas encore disponible.',
    copiedNotice: t => `Copié : ${t}`,
    copyFailedNotice: 'Échec de la copie dans le presse-papiers.',
    mute: 'Couper le son',
    unmute: 'Rétablir le son',
    volume: 'Volume',
    muteShort: 'Muet',
    copyTrack: 'Copier le titre en cours',
    historySummary: 'En ce moment et récemment',
    historyError: 'Impossible de charger l’historique des titres.',
    historyEmpty: 'Informations de titre indisponibles.',
    nowLabel: 'EN DIRECT',
    untitledTrack: 'Titre inconnu',
    stations: 'Stations',
    refreshStations: 'Actualiser les stations',
    searchPlaceholder: 'Rechercher une station',
    favoritesOnly: 'Favoris uniquement',
    sortStations: 'Trier les stations',
    sortDefault: 'Par défaut',
    sortListeners: 'Auditeurs',
    sortTitle: 'Nom',
    noStations: 'Aucune station trouvée.',
    loadingCatalog: 'Chargement du catalogue…',
    doubleClickTip: 'Double-cliquez pour lancer la station',
    stationAria: title => `${title}. Double-cliquez ou appuyez sur Entrée pour lire`,
    playStation: title => `Lire ${title}`,
    pauseStation: title => `Mettre en pause ${title}`,
    addFav: title => `Ajouter ${title} aux favoris`,
    removeFav: title => `Retirer ${title} des favoris`,
    addCurrentFav: 'Ajouter la station actuelle aux favoris',
    removeCurrentFav: 'Retirer la station actuelle des favoris',
    kbps: 'kbps',
    settingsTitle: 'SomaFM Radio',
    settingsLang: 'Langue',
    settingsLangDesc: 'Choisissez la langue de l’interface du plugin.',
    settingsLangAuto: 'Auto (suivre Obsidian)',
  },
  es: {
    openSoma: 'Abrir SomaFM',
    toggleRadio: 'Reproducir / Pausar radio',
    stopRadio: 'Detener radio',
    copyTrackCmd: 'Copiar pista actual',
    statusSelect: 'Selecciona una emisora',
    statusPaused: 'En pausa',
    statusPlaying: 'Reproduciendo',
    statusBuffering: 'Almacenando en búfer…',
    statusConnecting: 'Conectando…',
    statusReconnecting: 'Reconectando…',
    statusDisconnected: 'Transmisión interrumpida',
    statusFailed: 'Error de conexión',
    listeners: n => `${n} oyentes`,
    listenersNA: 'Oyentes: N/D',
    pause: 'Pausar',
    play: 'Reproducir',
    resume: 'Reanudar reproducción',
    statusBarTip: label => `${label}\nClic para abrir, icono para reproducir/pausar`,
    catalogError: 'No se pudo actualizar el catálogo de SomaFM. Revisa tu conexión.',
    sleepSet: m => `Temporizador configurado en ${m} min.`,
    sleepOff: 'Temporizador desactivado.',
    sleepStopped: 'SomaFM: reproducción pausada por el temporizador.',
    sleepTimer: 'Temporizador',
    sleepLeft: m => `Temporizador: quedan ${m} min`,
    sleepCancel: m => `Cancelar (quedan ${m} min)`,
    sleepMinShort: m => `${m}m`,
    minutes: m => `${m} minutos`,
    disconnectedNotice: 'Se perdió la transmisión de SomaFM. No se pudo reconectar.',
    playFailedNotice: 'No se pudo reproducir esta emisora. Revisa tu red.',
    selectStationNotice: 'Selecciona una emisora en el panel de SomaFM.',
    noTrackNotice: 'La pista actual aún no está disponible.',
    copiedNotice: t => `Copiado: ${t}`,
    copyFailedNotice: 'No se pudo copiar al portapapeles.',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    volume: 'Volumen',
    muteShort: 'Mudo',
    copyTrack: 'Copiar pista actual',
    historySummary: 'Ahora y reproducidas recientemente',
    historyError: 'No se pudo cargar el historial de pistas.',
    historyEmpty: 'Información de pistas no disponible.',
    nowLabel: 'AHORA',
    untitledTrack: 'Sin título',
    stations: 'Emisoras',
    refreshStations: 'Actualizar emisoras',
    searchPlaceholder: 'Buscar emisoras',
    favoritesOnly: 'Solo favoritos',
    sortStations: 'Ordenar emisoras',
    sortDefault: 'Por defecto',
    sortListeners: 'Oyentes',
    sortTitle: 'Nombre',
    noStations: 'No se encontraron emisoras.',
    loadingCatalog: 'Cargando catálogo de emisoras…',
    doubleClickTip: 'Doble clic para reproducir',
    stationAria: title => `${title}. Doble clic o Enter para reproducir`,
    playStation: title => `Reproducir ${title}`,
    pauseStation: title => `Pausar ${title}`,
    addFav: title => `Añadir ${title} a favoritos`,
    removeFav: title => `Quitar ${title} de favoritos`,
    addCurrentFav: 'Añadir emisora actual a favoritos',
    removeCurrentFav: 'Quitar emisora actual de favoritos',
    kbps: 'kbps',
    settingsTitle: 'SomaFM Radio',
    settingsLang: 'Idioma',
    settingsLangDesc: 'Elige el idioma de la interfaz del plugin.',
    settingsLangAuto: 'Auto (seguir a Obsidian)',
  },
  de: {
    openSoma: 'SomaFM öffnen',
    toggleRadio: 'Radio abspielen / pausieren',
    stopRadio: 'Radio stoppen',
    copyTrackCmd: 'Aktuellen Titel kopieren',
    statusSelect: 'Sender auswählen',
    statusPaused: 'Pausiert',
    statusPlaying: 'Wiedergabe',
    statusBuffering: 'Puffern…',
    statusConnecting: 'Verbinden…',
    statusReconnecting: 'Neu verbinden…',
    statusDisconnected: 'Stream unterbrochen',
    statusFailed: 'Verbindung fehlgeschlagen',
    listeners: n => `${n} Zuhörer`,
    listenersNA: 'Zuhörer: k. A.',
    pause: 'Pause',
    play: 'Abspielen',
    resume: 'Wiedergabe fortsetzen',
    statusBarTip: label => `${label}\nKlick zum Öffnen, Symbol für Play/Pause`,
    catalogError: 'SomaFM-Katalog konnte nicht aktualisiert werden. Prüfe deine Verbindung.',
    sleepSet: m => `Sleep-Timer auf ${m} Min. gestellt.`,
    sleepOff: 'Sleep-Timer deaktiviert.',
    sleepStopped: 'SomaFM: Wiedergabe durch Sleep-Timer pausiert.',
    sleepTimer: 'Sleep-Timer',
    sleepLeft: m => `Sleep-Timer: noch ${m} Min.`,
    sleepCancel: m => `Abbrechen (noch ${m} Min.)`,
    sleepMinShort: m => `${m}m`,
    minutes: m => `${m} Minuten`,
    disconnectedNotice: 'SomaFM-Stream unterbrochen. Neuverbindung fehlgeschlagen.',
    playFailedNotice: 'Sender konnte nicht abgespielt werden. Prüfe dein Netzwerk.',
    selectStationNotice: 'Wähle einen Sender im SomaFM-Bereich.',
    noTrackNotice: 'Aktueller Titel ist noch nicht verfügbar.',
    copiedNotice: t => `Kopiert: ${t}`,
    copyFailedNotice: 'Konnte nicht in die Zwischenablage kopiert werden.',
    mute: 'Stummschalten',
    unmute: 'Ton einschalten',
    volume: 'Lautstärke',
    muteShort: 'Stumm',
    copyTrack: 'Aktuellen Titel kopieren',
    historySummary: 'Aktuell & zuletzt gespielt',
    historyError: 'Titelverlauf konnte nicht geladen werden.',
    historyEmpty: 'Keine Titeldaten verfügbar.',
    nowLabel: 'JETZT',
    untitledTrack: 'Unbenannter Titel',
    stations: 'Sender',
    refreshStations: 'Sender aktualisieren',
    searchPlaceholder: 'Sender suchen',
    favoritesOnly: 'Nur Favoriten',
    sortStations: 'Sender sortieren',
    sortDefault: 'Standard',
    sortListeners: 'Zuhörer',
    sortTitle: 'Name',
    noStations: 'Keine Sender gefunden.',
    loadingCatalog: 'Senderkatalog wird geladen…',
    doubleClickTip: 'Doppelklick zum Abspielen',
    stationAria: title => `${title}. Doppelklick oder Enter zum Abspielen`,
    playStation: title => `${title} abspielen`,
    pauseStation: title => `${title} pausieren`,
    addFav: title => `${title} zu Favoriten hinzufügen`,
    removeFav: title => `${title} aus Favoriten entfernen`,
    addCurrentFav: 'Aktuellen Sender zu Favoriten hinzufügen',
    removeCurrentFav: 'Aktuellen Sender aus Favoriten entfernen',
    kbps: 'kbps',
    settingsTitle: 'SomaFM Radio',
    settingsLang: 'Sprache',
    settingsLangDesc: 'Wähle die Sprache der Plugin-Oberfläche.',
    settingsLangAuto: 'Auto (wie Obsidian)',
  },
  pt: {
    openSoma: 'Abrir SomaFM',
    toggleRadio: 'Tocar / Pausar rádio',
    stopRadio: 'Parar rádio',
    copyTrackCmd: 'Copiar faixa atual',
    statusSelect: 'Selecione uma estação',
    statusPaused: 'Pausado',
    statusPlaying: 'Tocando',
    statusBuffering: 'Armazenando em buffer…',
    statusConnecting: 'Conectando…',
    statusReconnecting: 'Reconectando…',
    statusDisconnected: 'Transmissão desconectada',
    statusFailed: 'Falha na conexão',
    listeners: n => `${n} ouvintes`,
    listenersNA: 'Ouvintes: N/D',
    pause: 'Pausar',
    play: 'Tocar',
    resume: 'Retomar reprodução',
    statusBarTip: label => `${label}\nClique para abrir, ícone para tocar/pausar`,
    catalogError: 'Falha ao atualizar o catálogo da SomaFM. Verifique sua conexão.',
    sleepSet: m => `Timer de desligamento definido para ${m} min.`,
    sleepOff: 'Timer de desligamento desativado.',
    sleepStopped: 'SomaFM: reprodução pausada pelo timer.',
    sleepTimer: 'Timer',
    sleepLeft: m => `Timer: ${m} min restantes`,
    sleepCancel: m => `Cancelar (${m} min restantes)`,
    sleepMinShort: m => `${m}m`,
    minutes: m => `${m} minutos`,
    disconnectedNotice: 'Transmissão da SomaFM desconectada. Não foi possível reconectar.',
    playFailedNotice: 'Não foi possível reproduzir esta estação. Verifique sua rede.',
    selectStationNotice: 'Selecione uma estação no painel da SomaFM.',
    noTrackNotice: 'A faixa atual ainda não está disponível.',
    copiedNotice: t => `Copiado: ${t}`,
    copyFailedNotice: 'Falha ao copiar para a área de transferência.',
    mute: 'Silenciar',
    unmute: 'Ativar som',
    volume: 'Volume',
    muteShort: 'Mudo',
    copyTrack: 'Copiar faixa atual',
    historySummary: 'Tocando agora e recentes',
    historyError: 'Não foi possível carregar o histórico de faixas.',
    historyEmpty: 'Informações de faixa indisponíveis.',
    nowLabel: 'AGORA',
    untitledTrack: 'Faixa sem título',
    stations: 'Estações',
    refreshStations: 'Atualizar estações',
    searchPlaceholder: 'Buscar estações',
    favoritesOnly: 'Apenas favoritos',
    sortStations: 'Ordenar estações',
    sortDefault: 'Padrão',
    sortListeners: 'Ouvintes',
    sortTitle: 'Nome',
    noStations: 'Nenhuma estação encontrada.',
    loadingCatalog: 'Carregando catálogo…',
    doubleClickTip: 'Clique duplo para tocar',
    stationAria: title => `${title}. Clique duplo ou Enter para tocar`,
    playStation: title => `Tocar ${title}`,
    pauseStation: title => `Pausar ${title}`,
    addFav: title => `Adicionar ${title} aos favoritos`,
    removeFav: title => `Remover ${title} dos favoritos`,
    addCurrentFav: 'Adicionar estação atual aos favoritos',
    removeCurrentFav: 'Remover estação atual dos favoritos',
    kbps: 'kbps',
    settingsTitle: 'SomaFM Radio',
    settingsLang: 'Idioma',
    settingsLangDesc: 'Escolha o idioma da interface do plugin.',
    settingsLangAuto: 'Auto (seguir Obsidian)',
  },
  zh: {
    openSoma: '打开 SomaFM',
    toggleRadio: '播放 / 暂停电台',
    stopRadio: '停止电台',
    copyTrackCmd: '复制当前曲目',
    statusSelect: '请选择一个电台',
    statusPaused: '已暂停',
    statusPlaying: '正在播放',
    statusBuffering: '缓冲中…',
    statusConnecting: '正在连接…',
    statusReconnecting: '正在重连…',
    statusDisconnected: '音频流已断开',
    statusFailed: '连接失败',
    listeners: n => `${n} 位听众`,
    listenersNA: '听众：暂无数据',
    pause: '暂停',
    play: '播放',
    resume: '继续播放',
    statusBarTip: label => `${label}\n点击打开面板，点击图标播放/暂停`,
    catalogError: '无法刷新 SomaFM 电台目录，请检查网络连接。',
    sleepSet: m => `睡眠定时器已设为 ${m} 分钟。`,
    sleepOff: '睡眠定时器已关闭。',
    sleepStopped: 'SomaFM：睡眠定时器已暂停播放。',
    sleepTimer: '睡眠定时器',
    sleepLeft: m => `睡眠定时器：剩余 ${m} 分钟`,
    sleepCancel: m => `取消（剩余 ${m} 分钟）`,
    sleepMinShort: m => `${m}分`,
    minutes: m => `${m} 分钟`,
    disconnectedNotice: 'SomaFM 音频流已断开，无法重新连接。',
    playFailedNotice: '无法播放此电台，请检查网络后重试。',
    selectStationNotice: '请在 SomaFM 面板中选择一个电台。',
    noTrackNotice: '当前曲目信息暂不可用。',
    copiedNotice: t => `已复制：${t}`,
    copyFailedNotice: '复制到剪贴板失败。',
    mute: '静音',
    unmute: '取消静音',
    volume: '音量',
    muteShort: '静音',
    copyTrack: '复制当前曲目',
    historySummary: '正在播放与最近曲目',
    historyError: '无法加载曲目历史。',
    historyEmpty: '暂无曲目信息。',
    nowLabel: '当前',
    untitledTrack: '未知曲目',
    stations: '电台',
    refreshStations: '刷新电台',
    searchPlaceholder: '搜索电台',
    favoritesOnly: '仅看收藏',
    sortStations: '排序电台',
    sortDefault: '默认',
    sortListeners: '按听众数',
    sortTitle: '按名称',
    noStations: '未找到匹配的电台。',
    loadingCatalog: '正在加载电台目录…',
    doubleClickTip: '双击播放电台',
    stationAria: title => `${title}。双击或按回车播放`,
    playStation: title => `播放 ${title}`,
    pauseStation: title => `暂停 ${title}`,
    addFav: title => `收藏 ${title}`,
    removeFav: title => `取消收藏 ${title}`,
    addCurrentFav: '收藏当前电台',
    removeCurrentFav: '取消收藏当前电台',
    kbps: 'kbps',
    settingsTitle: 'SomaFM Radio',
    settingsLang: '语言',
    settingsLangDesc: '选择插件界面语言。',
    settingsLangAuto: '自动（跟随 Obsidian）',
  },
  ja: {
    openSoma: 'SomaFM を開く',
    toggleRadio: 'ラジオを再生 / 一時停止',
    stopRadio: 'ラジオを停止',
    copyTrackCmd: '現在の曲をコピー',
    statusSelect: 'ステーションを選択',
    statusPaused: '一時停止',
    statusPlaying: '再生中',
    statusBuffering: 'バッファリング中…',
    statusConnecting: '接続中…',
    statusReconnecting: '再接続中…',
    statusDisconnected: 'ストリーム切断',
    statusFailed: '接続に失敗しました',
    listeners: n => `${n} 人が視聴中`,
    listenersNA: '視聴者数: 不明',
    pause: '一時停止',
    play: '再生',
    resume: '再生を再開',
    statusBarTip: label => `${label}\nクリックでパネルを開く、アイコンで再生/一時停止`,
    catalogError: 'SomaFM のカタログ更新に失敗しました。通信環境を確認してください。',
    sleepSet: m => `スリープタイマーを ${m} 分に設定しました。`,
    sleepOff: 'スリープタイマーを解除しました。',
    sleepStopped: 'SomaFM: スリープタイマーにより停止しました。',
    sleepTimer: 'スリープタイマー',
    sleepLeft: m => `スリープタイマー: 残り ${m} 分`,
    sleepCancel: m => `解除（残り ${m} 分）`,
    sleepMinShort: m => `${m}分`,
    minutes: m => `${m} 分`,
    disconnectedNotice: 'SomaFM のストリームが切断され、再接続できませんでした。',
    playFailedNotice: 'このステーションを再生できませんでした。通信を確認してください。',
    selectStationNotice: 'SomaFM パネルでステーションを選択してください。',
    noTrackNotice: '現在の曲情報はまだ取得できていません。',
    copiedNotice: t => `コピーしました: ${t}`,
    copyFailedNotice: 'クリップボードへのコピーに失敗しました。',
    mute: 'ミュート',
    unmute: 'ミュート解除',
    volume: '音量',
    muteShort: 'ミュート',
    copyTrack: '現在の曲をコピー',
    historySummary: '再生中・最近の曲',
    historyError: '曲履歴を読み込めませんでした。',
    historyEmpty: '曲情報はまだありません。',
    nowLabel: '再生中',
    untitledTrack: 'タイトル不明',
    stations: 'ステーション',
    refreshStations: 'ステーションを更新',
    searchPlaceholder: 'ステーションを検索',
    favoritesOnly: 'お気に入りのみ',
    sortStations: '並び替え',
    sortDefault: '標準',
    sortListeners: '視聴者数',
    sortTitle: '名前',
    noStations: '一致するステーションがありません。',
    loadingCatalog: 'カタログを読み込み中…',
    doubleClickTip: 'ダブルクリックで再生',
    stationAria: title => `${title}。ダブルクリックまたは Enter で再生`,
    playStation: title => `${title} を再生`,
    pauseStation: title => `${title} を一時停止`,
    addFav: title => `${title} をお気に入りに追加`,
    removeFav: title => `${title} をお気に入りから削除`,
    addCurrentFav: '現在のステーションをお気に入りに追加',
    removeCurrentFav: '現在のステーションをお気に入りから削除',
    kbps: 'kbps',
    settingsTitle: 'SomaFM Radio',
    settingsLang: '言語',
    settingsLangDesc: 'プラグインの表示言語を選択します。',
    settingsLangAuto: '自動（Obsidian に合わせる）',
  },
};

const LANGUAGE_OPTIONS = [
  ['en', 'English'],
  ['ru', 'Русский'],
  ['fr', 'Français'],
  ['es', 'Español'],
  ['de', 'Deutsch'],
  ['pt', 'Português'],
  ['zh', '简体中文'],
  ['ja', '日本語'],
];

const DEFAULT_DATA = {
  favorites: [],
  volume: 0.7,
  muted: false,
  historyOpen: true,
  sortBy: 'default',
  language: 'auto',
  lastChannelId: null,
  cachedChannels: [],
};

function detectObsidianLanguage() {
  let raw = '';
  try {
    if (moment && typeof moment.locale === 'function') raw = moment.locale();
  } catch (_) {}
  if (!raw) {
    try {
      raw = window.localStorage.getItem('language') || '';
    } catch (_) {}
  }
  if (!raw) raw = navigator.language || 'en';
  const code = String(raw).toLowerCase().slice(0, 2);
  return LOCALES[code] ? code : 'en';
}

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
  merged.language = VALID_LANGS.includes(merged.language) ? merged.language : 'auto';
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
    this.statusKey = this.current ? 'statusPaused' : 'statusSelect';
    this.wantPlaying = false;
    this.seq = 0;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.sleepTimer = null;
    this.sleepEndsAt = 0;

    this.bindAudioEvents();
    this.setupStatusBar();

    this.registerView(VIEW_TYPE, leaf => new RadioView(leaf, this));
    this.addSettingTab(new RadioSettingTab(this.app, this));
    this.addRibbonIcon('radio', this.tr('openSoma'), () => this.openView());

    this.addCommand({
      id: 'open-radio',
      name: this.tr('openSoma'),
      callback: () => this.openView(),
    });
    this.addCommand({
      id: 'toggle-radio',
      name: this.tr('toggleRadio'),
      callback: () => this.togglePlayback(),
    });
    this.addCommand({
      id: 'stop-radio',
      name: this.tr('stopRadio'),
      callback: () => this.stop(),
    });
    this.addCommand({
      id: 'copy-track',
      name: this.tr('copyTrackCmd'),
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
        if (this.current && this.wantPlaying && this.statusKey === 'statusPlaying' && !document.hidden) {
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

  getLocaleCode() {
    if (this.data && this.data.language && this.data.language !== 'auto' && LOCALES[this.data.language]) {
      return this.data.language;
    }
    return detectObsidianLanguage();
  }

  tr(key, arg) {
    const code = this.getLocaleCode();
    const dict = LOCALES[code] || LOCALES.en;
    const entry = dict[key] !== undefined ? dict[key] : LOCALES.en[key];
    return typeof entry === 'function' ? entry(arg) : entry;
  }

  formatListeners(station) {
    const value = Number(station.listeners);
    return station.listeners !== undefined && station.listeners !== '' && Number.isFinite(value)
      ? this.tr('listeners', value.toLocaleString(this.getLocaleCode()))
      : this.tr('listenersNA');
  }

  getStatusText() {
    return this.tr(this.statusKey);
  }

  async setLanguage(lang) {
    if (!VALID_LANGS.includes(lang) || this.data.language === lang) return;
    this.data.language = lang;
    await this.saveSettings();
    this.app.workspace.getLeavesOfType(VIEW_TYPE).forEach(leaf => {
      if (leaf.view && typeof leaf.view.rebuild === 'function') {
        leaf.view.rebuild();
      }
    });
    this.updateStatusBar();
  }

  bindAudioEvents() {
    this.onAudioPlaying = () => {
      this.clearReconnect();
      this.reconnectAttempts = 0;
      this.statusKey = 'statusPlaying';
      this.refresh({ current: true, playback: true, stations: true });
      if (this.current && Date.now() - this.lastSongsAt >= SONG_POLL_MS) {
        this.loadSongs(this.current.id);
      }
    };

    this.onAudioWaiting = () => {
      if (
        this.wantPlaying &&
        this.statusKey !== 'statusConnecting' &&
        this.statusKey !== 'statusReconnecting'
      ) {
        this.statusKey = 'statusBuffering';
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

    const playing =
      this.wantPlaying && (this.statusKey === 'statusPlaying' || this.statusKey === 'statusBuffering');
    const track = formatTrack(this.songs[0]);
    const label = track
      ? `${this.current.title}: ${track}`
      : `${this.current.title} (${this.getStatusText()})`;

    this.statusBarIcon.empty();
    setIcon(this.statusBarIcon, playing ? 'pause' : 'play');
    this.statusBarIcon.setAttribute('aria-label', playing ? this.tr('pause') : this.tr('play'));
    this.statusBarText.setText(label);
    this.statusBarEl.setAttribute('title', this.tr('statusBarTip', label));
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
        if (this.current && this.statusKey === 'statusSelect') this.statusKey = 'statusPaused';
      }

      if (!silent || nextSignature !== this.channelsSignature) {
        this.channelsSignature = nextSignature;
        this.data.cachedChannels = nextChannels;
        await this.saveSettings();
      }

      this.refresh({ current: true, playback: true, stations: true });
    } catch (_) {
      if (!silent) new Notice(this.tr('catalogError'));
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
          new Notice(this.tr('sleepStopped'));
        } else {
          this.refresh({ playback: true });
        }
      }, minutes * 60 * 1000);
      new Notice(this.tr('sleepSet', minutes));
    } else {
      new Notice(this.tr('sleepOff'));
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
      this.statusKey = 'statusDisconnected';
      this.refresh({ current: true, playback: true, stations: true });
      new Notice(this.tr('disconnectedNotice'));
      return;
    }

    const delayMs = Math.min(30000, 2000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.statusKey = 'statusReconnecting';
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
    this.statusKey = isReconnect ? 'statusReconnecting' : 'statusConnecting';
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
            this.quality = `${option.format.toUpperCase()} ${option.rate} ${this.tr('kbps')}`;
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
        this.statusKey = 'statusFailed';
        this.refresh({ current: true, playback: true, stations: true });
        new Notice(this.tr('playFailedNotice'));
      }
    }
  }

  pause() {
    if (!this.current) return;
    this.clearReconnect();
    this.wantPlaying = false;
    ++this.seq;
    this.resetAudioBuffer();
    this.statusKey = 'statusPaused';
    this.refresh({ current: true, playback: true, stations: true });
  }

  resume() {
    if (this.current) this.play(this.current);
  }

  togglePlayback() {
    if (!this.current) {
      new Notice(this.tr('selectStationNotice'));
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
    this.statusKey = 'statusSelect';
    this.resetAudioBuffer();
    this.refresh({ current: true, playback: true, history: true, stations: true });
  }

  async copyCurrentTrack() {
    const text = formatTrack(this.songs[0]);
    if (!text) {
      new Notice(this.tr('noTrackNotice'));
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      new Notice(this.tr('copiedNotice', text));
    } catch (_) {
      new Notice(this.tr('copyFailedNotice'));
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

class RadioSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    const p = this.plugin;
    containerEl.empty();

    containerEl.createEl('h2', { text: p.tr('settingsTitle') });

    new Setting(containerEl)
      .setName(p.tr('settingsLang'))
      .setDesc(p.tr('settingsLangDesc'))
      .addDropdown(dropdown => {
        dropdown.addOption('auto', p.tr('settingsLangAuto'));
        LANGUAGE_OPTIONS.forEach(([code, label]) => dropdown.addOption(code, label));
        dropdown.setValue(p.data.language || 'auto');
        dropdown.onChange(async value => {
          await p.setLanguage(value);
          this.display();
        });
      });
  }
}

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

  rebuild() {
    this.currentArtSrc = null;
    this.onOpen();
  }

  async onOpen() {
    const p = this.plugin;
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
      p.tr('resume'),
      () => p.togglePlayback(),
      'radio-pause-button'
    );

    this.muteBtn = this.iconButton(
      playback,
      'volume-2',
      p.tr('mute'),
      () => p.setMuted(!p.data.muted),
      'radio-volume-button'
    );

    this.volumeSlider = playback.createEl('input', {
      cls: 'radio-volume-slider',
      type: 'range',
      attr: { min: '0', max: '100', step: '1', 'aria-label': p.tr('volume') },
    });
    this.volumeValue = playback.createEl('span', { cls: 'radio-volume-value' });

    this.volumeSlider.addEventListener('input', () => {
      p.setVolume(Number(this.volumeSlider.value) / 100);
      this.updatePlayback();
    });
    this.volumeSlider.addEventListener('change', () => p.saveSettings());

    this.copyTrackBtn = this.iconButton(
      playback,
      'copy',
      p.tr('copyTrack'),
      () => p.copyCurrentTrack(),
      'radio-compact-action'
    );

    this.sleepBtn = playback.createEl('button', {
      cls: 'radio-icon-button radio-sleep-button',
      attr: { 'aria-label': p.tr('sleepTimer'), title: p.tr('sleepTimer'), type: 'button' },
    });
    this.sleepBtn.addEventListener('click', event => this.openSleepMenu(event));

    // Track history section
    this.historyDetails = el.createEl('details', { cls: 'radio-history' });
    this.historyDetails.open = p.data.historyOpen !== false;
    this.historyDetails.createEl('summary', { text: p.tr('historySummary') });
    this.historyBody = this.historyDetails.createDiv({ cls: 'radio-history-body' });
    this.historyDetails.addEventListener('toggle', () => {
      if (p.data.historyOpen !== this.historyDetails.open) {
        p.data.historyOpen = this.historyDetails.open;
        p.saveSettings();
      }
    });

    // Stations list header and controls
    const listHeader = el.createDiv({ cls: 'radio-list-heading' });
    const listTitle = listHeader.createDiv({ cls: 'radio-list-title' });
    listTitle.createEl('h4', { text: p.tr('stations') });
    this.countBadge = listTitle.createEl('span', { cls: 'radio-count', text: '0' });
    this.iconButton(listHeader, 'refresh-cw', p.tr('refreshStations'), () => p.loadChannels());

    this.searchInput = el.createEl('input', {
      type: 'search',
      placeholder: p.tr('searchPlaceholder'),
      value: this.query,
      cls: 'radio-search',
      attr: { 'aria-label': p.tr('searchPlaceholder') },
    });
    this.searchInput.addEventListener('input', () => {
      this.query = this.searchInput.value;
      this.updateStations();
    });

    const filterRow = new Setting(el)
      .setName(p.tr('favoritesOnly'))
      .setClass('radio-filter')
      .addToggle(t =>
        t.setValue(this.onlyFavorites).onChange(v => {
          this.onlyFavorites = v;
          this.updateStations();
        })
      );

    this.sortSelect = filterRow.controlEl.createEl('select', {
      cls: 'radio-sort-select dropdown',
      attr: { 'aria-label': p.tr('sortStations') },
    });
    [
      ['default', p.tr('sortDefault')],
      ['listeners', p.tr('sortListeners')],
      ['title', p.tr('sortTitle')],
    ].forEach(([value, text]) => {
      this.sortSelect.createEl('option', { value, text });
    });
    this.sortSelect.value = p.data.sortBy;
    this.sortSelect.addEventListener('change', () => {
      p.setSortBy(this.sortSelect.value);
    });

    this.stationContainer = el.createDiv({ cls: 'radio-station-list' });

    this.update({ current: true, playback: true, history: true, stations: true });
  }

  openSleepMenu(event) {
    const p = this.plugin;
    const menu = new Menu();
    const activeLeft = p.getSleepMinutesLeft();

    [15, 30, 60].forEach(minutes => {
      menu.addItem(item =>
        item
          .setTitle(p.tr('minutes', minutes))
          .setIcon('timer')
          .onClick(() => p.setSleepTimer(minutes))
      );
    });

    if (activeLeft > 0) {
      menu.addSeparator();
      menu.addItem(item =>
        item
          .setTitle(p.tr('sleepCancel', activeLeft))
          .setIcon('x')
          .onClick(() => p.setSleepTimer(0))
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
      slot.createEl('p', { cls: 'radio-empty', text: p.getStatusText() });
      return;
    }

    const nextArt = p.current.image || '';
    const reuseCard = slot.querySelector('.radio-current') && this.currentArtSrc === nextArt;
    const metaText = [p.quality, p.formatListeners(p.current)].filter(Boolean).join(' · ');
    const favorite = p.data.favorites.includes(p.current.id);
    const favLabel = favorite ? p.tr('removeCurrentFav') : p.tr('addCurrentFav');

    if (reuseCard) {
      this.currentStatusEl.setText(p.getStatusText());
      this.currentTitleEl.setText(p.current.title);
      this.currentMetaEl.setText(metaText);
      this.currentFavBtn.toggleClass('is-favorite', favorite);
      this.currentFavBtn.setAttribute('aria-label', favLabel);
      this.currentFavBtn.setAttribute('title', favLabel);
      return;
    }

    slot.empty();
    this.currentArtSrc = nextArt;
    const current = slot.createDiv({ cls: 'radio-current' });
    this.artwork(current, p.current, 'radio-current-art');
    const info = current.createDiv({ cls: 'radio-current-info' });
    this.currentStatusEl = info.createDiv({ cls: 'radio-eyebrow', text: p.getStatusText() });
    this.currentTitleEl = info.createDiv({ cls: 'radio-current-title', text: p.current.title });
    this.currentMetaEl = info.createDiv({ cls: 'radio-meta', text: metaText });
    this.currentFavBtn = this.iconButton(
      current,
      'star',
      favLabel,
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
      playing ? p.tr('pause') : p.tr('resume')
    );
    this.playToggleBtn.disabled = !p.current;

    const percent = p.data.muted ? 0 : Math.round(p.audio.volume * 100);
    const volIcon = p.data.muted || percent === 0 ? 'volume-x' : percent < 50 ? 'volume-1' : 'volume-2';
    this.setButtonIcon(this.muteBtn, volIcon, p.data.muted ? p.tr('unmute') : p.tr('mute'));

    this.volumeSlider.value = String(Math.round(p.audio.volume * 100));
    this.volumeSlider.style.setProperty('--radio-volume-percent', `${percent}%`);
    this.volumeValue.setText(p.data.muted ? p.tr('muteShort') : `${percent}%`);

    this.copyTrackBtn.disabled = !p.songs.length;

    const sleepLeft = p.getSleepMinutesLeft();
    this.sleepBtn.empty();
    if (sleepLeft > 0) {
      this.sleepBtn.addClass('is-active');
      this.sleepBtn.createSpan({ text: p.tr('sleepMinShort', sleepLeft), cls: 'radio-sleep-label' });
      this.sleepBtn.setAttribute('title', p.tr('sleepLeft', sleepLeft));
      this.sleepBtn.setAttribute('aria-label', p.tr('sleepLeft', sleepLeft));
    } else {
      this.sleepBtn.removeClass('is-active');
      setIcon(this.sleepBtn, 'timer');
      this.sleepBtn.setAttribute('title', p.tr('sleepTimer'));
      this.sleepBtn.setAttribute('aria-label', p.tr('sleepTimer'));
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
      this.historyBody.createEl('p', { cls: 'radio-empty', text: p.tr('historyError') });
      return;
    }

    if (!p.songs.length) {
      this.historyBody.createEl('p', { cls: 'radio-empty', text: p.tr('historyEmpty') });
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
      row.createDiv({ cls: 'radio-track-time', text: i === 0 ? p.tr('nowLabel') : time });
      const track = row.createDiv({ cls: 'radio-track-info' });
      track.createDiv({ cls: 'radio-track-title', text: formatTrack(song) || p.tr('untitledTrack') });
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
      return [...list].sort((a, b) => a.title.localeCompare(b.title, p.getLocaleCode()));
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
        text: p.channels.length ? p.tr('noStations') : p.tr('loadingCatalog'),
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
          title: p.tr('doubleClickTip'),
          'aria-label': p.tr('stationAria', c.title),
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
      meta.createSpan({ text: p.formatListeners(c) });

      const actions = card.createDiv({ cls: 'radio-station-actions' });
      this.iconButton(
        actions,
        isPlayingCurrent ? 'pause' : 'play',
        isPlayingCurrent ? p.tr('pauseStation', c.title) : p.tr('playStation', c.title),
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
        favorite ? p.tr('removeFav', c.title) : p.tr('addFav', c.title),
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
