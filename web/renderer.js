'use strict';

(function () {
  // Live bindings keep playback, account and window state shared across modules.
  const dependencies = {
    get $() { return $; },
    get $$() { return $$; },
    get BUILTIN_THEME_PRESETS() { return BUILTIN_THEME_PRESETS; },
    get COVER_SHAPES() { return COVER_SHAPES; },
    get DEFAULT_THEME_COLORS() { return DEFAULT_THEME_COLORS; },
    get DEVICE_VERIFY_URL() { return DEVICE_VERIFY_URL; },
    get EQ_PRESETS() { return EQ_PRESETS; },
    get ICON_PATHS() { return ICON_PATHS; },
    get SETTINGS_CATEGORIES() { return SETTINGS_CATEGORIES; },
    get WALLPAPER_SATURATION() { return WALLPAPER_SATURATION; },
    get api() { return api; },
    get applyAppearance() { return applyAppearance; },
    get applyAudioSettings() { return applyAudioSettings; },
    get applyEqualizerSettings() { return applyEqualizerSettings; },
    get applyFallbackDeckVolumes() { return applyFallbackDeckVolumes; },
    get applyThemePreset() { return applyThemePreset; },
    get applyUserFont() { return applyUserFont; },
    get artworkJob() { return artworkJob; },
    set artworkJob(value) { artworkJob = value; },
    get audio() { return audio; },
    get audioEls() { return audioEls; },
    get audioNext() { return audioNext; },
    get autoAppendWaveMoreIfNeeded() { return autoAppendWaveMoreIfNeeded; },
    get beginProgressSeek() { return beginProgressSeek; },
    get beginStats() { return beginStats; },
    get bindMobilePlayerControls() { return bindMobilePlayerControls; },
    get bootStartedAt() { return bootStartedAt; },
    get cancelCrossfade() { return cancelCrossfade; },
    get censorLoading() { return censorLoading; },
    set censorLoading(value) { censorLoading = value; },
    get checkSleepTimer() { return checkSleepTimer; },
    get clearFont() { return clearFont; },
    get clearWallpaper() { return clearWallpaper; },
    get closeDeviceModal() { return closeDeviceModal; },
    get colorToRgb() { return colorToRgb; },
    get contrastRatio() { return contrastRatio; },
    get countedDay() { return countedDay; },
    set countedDay(value) { countedDay = value; },
    get coverStyle() { return coverStyle; },
    get coverThemeMode() { return coverThemeMode; },
    get currentVolume() { return currentVolume; },
    get cycleRepeatMode() { return cycleRepeatMode; },
    get debounce() { return debounce; },
    get deck() { return deck; },
    get downloadTrack() { return downloadTrack; },
    get emptyState() { return emptyState; },
    get endProgressSeek() { return endProgressSeek; },
    
    get escapeAttr() { return escapeAttr; },
    get escapeHtml() { return escapeHtml; },
    get extendingWave() { return extendingWave; },
    set extendingWave(value) { extendingWave = value; },
    get fadeDecks() { return fadeDecks; },
    get fallbackFadeFrame() { return fallbackFadeFrame; },
    set fallbackFadeFrame(value) { fallbackFadeFrame = value; },
    get filteredLikes() { return filteredLikes; },
    get findTrack() { return findTrack; },
    get finishCrossfade() { return finishCrossfade; },
    get flushSettings() { return flushSettings; },
    get flushStats() { return flushStats; },
    get formatBytes() { return formatBytes; },
    get formatTime() { return formatTime; },
    get hexToRgba() { return hexToRgba; },
    get icon() { return icon; },
    get isDisliked() { return isDisliked; },
    get isFavorite() { return isFavorite; },
    get isSeeking() { return isSeeking; },
    get listForName() { return listForName; },
    get loadCensorMap() { return loadCensorMap; },
    get loadFavorites() { return loadFavorites; },
    get loadHome() { return loadHome; },
    get loadLikes() { return loadLikes; },
    get loadMoreWave() { return loadMoreWave; },
    get login() { return login; },
    get logout() { return logout; },
    get markDefault() { return markDefault; },
    get mixHex() { return mixHex; },
    get neutralValue() { return neutralValue; },
    get newStatsPlay() { return newStatsPlay; },
    get nextTrackIndex() { return nextTrackIndex; },
    get nextWavePage() { return nextWavePage; },
    get notifyTrack() { return notifyTrack; },
    get onAction() { return onAction; },
    get paintRanges() { return paintRanges; },
    get performSearch() { return performSearch; },
    get pickFolder() { return pickFolder; },
    get pickFont() { return pickFont; },
    get pickWallpaper() { return pickWallpaper; },
    get pinSetting() { return pinSetting; },
    get playNext() { return playNext; },
    get playRequest() { return playRequest; },
    set playRequest(value) { playRequest = value; },
    get playTrack() { return playTrack; },
    get preloadNextTrack() { return preloadNextTrack; },
    get readStored() { return readStored; },
    get readableInk() { return readableInk; },
    get recordStats() { return recordStats; },
    get refreshDownloads() { return refreshDownloads; },
    get relativeLuminance() { return relativeLuminance; },
    get renderCurrentView() { return renderCurrentView; },
    get renderDownloads() { return renderDownloads; },
    get renderHome() { return renderHome; },
    get renderLikes() { return renderLikes; },
    get renderSearch() { return renderSearch; },
    get renderSettings() { return renderSettings; },
    get replacementUrl() { return replacementUrl; },
    get reportMatches() { return reportMatches; },
    get resetPrimedAudio() { return resetPrimedAudio; },
    get resetStandbyDeck() { return resetStandbyDeck; },
    get resolveAudioSource() { return resolveAudioSource; },
    get saveFavorites() { return saveFavorites; },
    get savePlayback() { return savePlayback; },
    get scheduleSettingsSave() { return scheduleSettingsSave; },
    get searchInput() { return searchInput; },
    get searchSequence() { return searchSequence; },
    set searchSequence(value) { searchSequence = value; },
    get seedRequest() { return seedRequest; },
    set seedRequest(value) { seedRequest = value; },
    get setActiveNav() { return setActiveNav; },
    get setDeckLevel() { return setDeckLevel; },
    get setDeviceStatus() { return setDeviceStatus; },
    get setNextOutputVolume() { return setNextOutputVolume; },
    get setOutputVolume() { return setOutputVolume; },
    get setPlayingUi() { return setPlayingUi; },
    get setQueue() { return setQueue; },
    get setWallpaper() { return setWallpaper; },
    get showDeviceCode() { return showDeviceCode; },
    get sizeKeys() { return sizeKeys; },
    get standbyDeckEl() { return standbyDeckEl; },
    get startCrossfade() { return startCrossfade; },
    get startSeedWave() { return startSeedWave; },
    get startupFallback() { return startupFallback; },
    get startupFinished() { return startupFinished; },
    set startupFinished(value) { startupFinished = value; },
    get startupMotion() { return startupMotion; },
    get state() { return state; },
    get statsKey() { return statsKey; },
    get statsSample() { return statsSample; },
    set statsSample(value) { statsSample = value; },
    get stopStats() { return stopStats; },
    get switchView() { return switchView; },
    get syncCurrentRow() { return syncCurrentRow; },
    get syncEqualizerSliders() { return syncEqualizerSliders; },
    get syncServerLikes() { return syncServerLikes; },
    get throttleFrame() { return throttleFrame; },
    get toast() { return toast; },
    get toggleDislike() { return toggleDislike; },
    get toggleFavorite() { return toggleFavorite; },
    get togglePlayPause() { return togglePlayPause; },
    get toggleShuffleMode() { return toggleShuffleMode; },
    get trackRow() { return trackRow; },
    get trackSourceLabel() { return trackSourceLabel; },
    get uncountedSeconds() { return uncountedSeconds; },
    set uncountedSeconds(value) { uncountedSeconds = value; },
    get updateAuthUI() { return updateAuthUI; },
    get updateHomeList() { return updateHomeList; },
    get updateLikedResults() { return updateLikedResults; },
    get updateMobilePlayer() { return updateMobilePlayer; },
    get updatePlaybackButtons() { return updatePlaybackButtons; },
    get updatePlayer() { return updatePlayer; },
    get updateRangeFill() { return updateRangeFill; },
    get updateVolumeLabel() { return updateVolumeLabel; },
    get view() { return view; },
    get volumeIcon() { return volumeIcon; },
    get wallpaperContrast() { return wallpaperContrast; },
    get wallpaperRange() { return wallpaperRange; },
    set wallpaperRange(value) { wallpaperRange = value; },
    get wallpaperRevision() { return wallpaperRevision; },
    set wallpaperRevision(value) { wallpaperRevision = value; },
    get wallpaperSaturation() { return wallpaperSaturation; },
    get weightNames() { return weightNames; },
    get writeStored() { return writeStored; },
  };
  const { wallpaperSaturation } = window.meowModules.createThemeWallpaperOptions(dependencies);
  const { makeDeckFacade } = window.meowModules.createAudioDecks(dependencies);
  const { hexToRgba } = window.meowModules.createThemeColor(dependencies);
  const { toast, volumeIcon, icon, hydrateIcons } = window.meowModules.createUiIcons(dependencies);
  const { loadFavorites, saveFavorites, isFavorite, syncServerLikes, isDisliked } = window.meowModules.createApiFavorites(dependencies);
  const { colorToRgb, mixHex, relativeLuminance, contrastRatio, readableInk } = window.meowModules.createThemeContrast(dependencies);
  const { updateRangeFill, beginProgressSeek, endProgressSeek, isSeeking, paintRanges } = window.meowModules.createUiRanges(dependencies);
  const { coverThemeMode, applyAppearance } = window.meowModules.createThemeAppearance(dependencies);
  const { allThemePresets, applyThemePreset, saveThemePreset, deleteThemePreset, applyUserFont } = window.meowModules.createThemePresets(dependencies);
  const { wallpaperContrast, setWallpaper } = window.meowModules.createThemeWallpaper(dependencies);
  const { updateAuthUI } = window.meowModules.createUiProfile(dependencies);
  const { updatePlaybackButtons, setPlayingUi, updatePlayer, syncCurrentRow } = window.meowModules.createUiPlayer(dependencies);
  const { setQueue, savePlayback, restorePlayback } = window.meowModules.createAudioQueue(dependencies);
  const { statsDate, readStats, flushStats, resetStats, beginStats, recordStats, stopStats, newStatsPlay } = window.meowModules.createApiStatistics(dependencies);
  const { checkSleepTimer } = window.meowModules.createAudioSleep(dependencies);
  const { currentVolume, updateVolumeLabel, applyFallbackDeckVolumes, setDeckLevel, setOutputVolume, setNextOutputVolume } = window.meowModules.createAudioVolume(dependencies);
  const { fadeDecks, resetStandbyDeck, finishCrossfade, cancelCrossfade } = window.meowModules.createAudioFades(dependencies);
  const { applyAudioSettings, applyEqualizerSettings, syncEqualizerSliders } = window.meowModules.createAudioSettings(dependencies);
  const { updateDiscord, notifyTrack, resetPrimedAudio, loadCensorMap, reportMatches, replacementUrl, resolveAudioSource, preloadNextTrack } = window.meowModules.createAudioSources(dependencies);
  const { playTrack } = window.meowModules.createAudioPlayback(dependencies);
  const { nextWavePage, startSeedWave } = window.meowModules.createApiSeedWave(dependencies);
  const { nextTrackIndex, playNext, togglePlayPause, toggleShuffleMode, cycleRepeatMode } = window.meowModules.createAudioTransport(dependencies);
  const { startCrossfade } = window.meowModules.createAudioCrossfade(dependencies);
  const { downloadTrack, toggleFavorite, toggleDislike } = window.meowModules.createApiActions(dependencies);
  const { emptyState, trackCard, trackRow, listForName, trackSourceLabel, findTrack } = window.meowModules.createUiCards(dependencies);
  const { renderHome, updateHomeList } = window.meowModules.createUiHome(dependencies);
  const { renderSearch, trackTotalDuration, filteredLikes, trackTableHeading, updateLikedResults, renderLikes, renderDownloads } = window.meowModules.createUiLists(dependencies);
  const { renderSettings, settingSlider } = window.meowModules.createUiPreferences(dependencies);
  const { renderCurrentView } = window.meowModules.createUiViews(dependencies);
  const { loadHome, loadMoreWave, autoAppendWaveMoreIfNeeded } = window.meowModules.createApiWave(dependencies);
  const { loadLikes, performSearch, refreshDownloads } = window.meowModules.createApiLibrary(dependencies);
  const { closeDeviceModal, showDeviceCode, setDeviceStatus, login, logout } = window.meowModules.createApiSession(dependencies);
  const { setActiveNav, switchView } = window.meowModules.createUiNavigation(dependencies);
  const { onAction } = window.meowModules.createUiActions(dependencies);
  const { pickWallpaper, clearWallpaper, pickFont, clearFont, pickFolder } = window.meowModules.createUiFiles(dependencies);
  const { scheduleSettingsSave, flushSettings } = window.meowModules.createUiSaveSettings(dependencies);
  const { updateMobilePlayer, bindMobilePlayerControls } = window.meowModules.createUiCompactPlayer(dependencies);
  const { bindEvents } = window.meowModules.createUiEvents(dependencies);
  const { setStartupProgress, finishStartup } = window.meowModules.createUiStartup(dependencies);

  const api=window.volna;
  const { $, $$, escapeHtml, escapeAttr, coverStyle, formatTime, formatBytes, readStored, writeStored, debounce, throttleFrame } = window.meowUtils;
  const WALLPAPER_SATURATION = { min: 0, max: 200, neutral: 100 };

  const DEVICE_VERIFY_URL = 'https://oauth.yandex.ru/device';

  const DEFAULT_THEME_COLORS = {
    text: '#f5f5f5',
    textMuted: '#a6a6a6',
    background: '#050505',
    backgroundAlt: '#121212',
    surface: 'rgba(18, 18, 18, 0.62)',
    surfaceAlt: 'rgba(24, 24, 24, 0.88)',
    border: 'rgba(255, 255, 255, 0.12)',
    sidebar: 'rgba(255, 255, 255, 0.03)',
    sidebarButton: 'transparent',
    sidebarButtonHover: 'rgba(255, 255, 255, 0.09)',
    sidebarButtonActive: '#ffffff',
    accent: '#ffffff',
    player: '#0d0d0d',
    playerText: '#f5f5f5',
    lyricsBg: 'rgba(255, 255, 255, 0.04)',
    lyricsText: 'rgba(245, 245, 245, 0.38)',
    lyricsActive: '#ffffff',
  };

  const BUILTIN_THEME_PRESETS = {
    'newyear': {"label": "Новый год", "colors": {"text": "#f4f8ff", "textMuted": "#a9bcd6", "background": "#07111f", "backgroundAlt": "#0f2036", "surface": "rgba(20, 42, 69, 0.66)", "surfaceAlt": "rgba(20, 42, 69, 0.9)", "border": "rgba(255, 107, 107, 0.2)", "sidebar": "rgba(255, 107, 107, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(255, 107, 107, 0.12)", "sidebarButtonActive": "#ff6b6b", "accent": "#ff6b6b", "player": "#10243c", "playerText": "#f4f8ff", "lyricsBg": "rgba(255, 107, 107, 0.07)", "lyricsText": "rgba(244, 248, 255, 0.44)", "lyricsActive": "#ff6b6b"}},
    'neon': {"label": "Неоновый город", "colors": {"text": "#f3f0ff", "textMuted": "#a79cc9", "background": "#07050f", "backgroundAlt": "#120b22", "surface": "rgba(26, 16, 48, 0.66)", "surfaceAlt": "rgba(26, 16, 48, 0.9)", "border": "rgba(255, 61, 242, 0.2)", "sidebar": "rgba(255, 61, 242, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(255, 61, 242, 0.12)", "sidebarButtonActive": "#ff3df2", "accent": "#ff3df2", "player": "#140b26", "playerText": "#f3f0ff", "lyricsBg": "rgba(255, 61, 242, 0.07)", "lyricsText": "rgba(243, 240, 255, 0.44)", "lyricsActive": "#ff3df2"}},
    'ocean': {"label": "Океан", "colors": {"text": "#e8fbff", "textMuted": "#8db8c6", "background": "#03141d", "backgroundAlt": "#062534", "surface": "rgba(10, 51, 69, 0.66)", "surfaceAlt": "rgba(10, 51, 69, 0.9)", "border": "rgba(63, 216, 232, 0.2)", "sidebar": "rgba(63, 216, 232, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(63, 216, 232, 0.12)", "sidebarButtonActive": "#3fd8e8", "accent": "#3fd8e8", "player": "#072a3a", "playerText": "#e8fbff", "lyricsBg": "rgba(63, 216, 232, 0.07)", "lyricsText": "rgba(232, 251, 255, 0.44)", "lyricsActive": "#3fd8e8"}},
    'sunset': {"label": "Закат", "colors": {"text": "#fff3ea", "textMuted": "#cfa595", "background": "#1b0b16", "backgroundAlt": "#2f1220", "surface": "rgba(67, 25, 42, 0.66)", "surfaceAlt": "rgba(67, 25, 42, 0.9)", "border": "rgba(255, 143, 92, 0.2)", "sidebar": "rgba(255, 143, 92, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(255, 143, 92, 0.12)", "sidebarButtonActive": "#ff8f5c", "accent": "#ff8f5c", "player": "#34131f", "playerText": "#fff3ea", "lyricsBg": "rgba(255, 143, 92, 0.07)", "lyricsText": "rgba(255, 243, 234, 0.44)", "lyricsActive": "#ff8f5c"}},
    'lava': {"label": "Лава", "colors": {"text": "#fff3ee", "textMuted": "#c8a99b", "background": "#0f0704", "backgroundAlt": "#22110b", "surface": "rgba(54, 29, 20, 0.66)", "surfaceAlt": "rgba(54, 29, 20, 0.9)", "border": "rgba(255, 171, 143, 0.2)", "sidebar": "rgba(255, 171, 143, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(255, 171, 143, 0.12)", "sidebarButtonActive": "#ffab8f", "accent": "#ffab8f", "player": "#28130c", "playerText": "#fff3ee", "lyricsBg": "rgba(255, 171, 143, 0.07)", "lyricsText": "rgba(255, 243, 238, 0.44)", "lyricsActive": "#ffab8f"}}, 'ruby': {"label": "Рубин", "colors": {"text": "#ffeef1", "textMuted": "#c89ba3", "background": "#0f0407", "backgroundAlt": "#220b10", "surface": "rgba(54, 20, 28, 0.66)", "surfaceAlt": "rgba(54, 20, 28, 0.9)", "border": "rgba(255, 143, 171, 0.2)", "sidebar": "rgba(255, 143, 171, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(255, 143, 171, 0.12)", "sidebarButtonActive": "#ff8fab", "accent": "#ff8fab", "player": "#280c13", "playerText": "#ffeef1", "lyricsBg": "rgba(255, 143, 171, 0.07)", "lyricsText": "rgba(255, 238, 241, 0.44)", "lyricsActive": "#ff8fab"}}, 'emerald': {"label": "Изумруд", "colors": {"text": "#eefff7", "textMuted": "#9bc8b4", "background": "#040f0a", "backgroundAlt": "#0b2217", "surface": "rgba(20, 54, 38, 0.66)", "surfaceAlt": "rgba(20, 54, 38, 0.9)", "border": "rgba(143, 255, 199, 0.2)", "sidebar": "rgba(143, 255, 199, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(143, 255, 199, 0.12)", "sidebarButtonActive": "#8fffc7", "accent": "#8fffc7", "player": "#0c281a", "playerText": "#eefff7", "lyricsBg": "rgba(143, 255, 199, 0.07)", "lyricsText": "rgba(238, 255, 247, 0.44)", "lyricsActive": "#8fffc7"}}, 'aurora': {"label": "Сияние", "colors": {"text": "#eefdff", "textMuted": "#9bc1c8", "background": "#040e0f", "backgroundAlt": "#0b2022", "surface": "rgba(20, 51, 54, 0.66)", "surfaceAlt": "rgba(20, 51, 54, 0.9)", "border": "rgba(143, 246, 255, 0.2)", "sidebar": "rgba(143, 246, 255, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(143, 246, 255, 0.12)", "sidebarButtonActive": "#8ff6ff", "accent": "#8ff6ff", "player": "#0c2628", "playerText": "#eefdff", "lyricsBg": "rgba(143, 246, 255, 0.07)", "lyricsText": "rgba(238, 253, 255, 0.44)", "lyricsActive": "#8ff6ff"}}, 'grape': {"label": "Виноград", "colors": {"text": "#fceeff", "textMuted": "#c09bc8", "background": "#0c040f", "backgroundAlt": "#1d0b22", "surface": "rgba(46, 20, 54, 0.66)", "surfaceAlt": "rgba(46, 20, 54, 0.9)", "border": "rgba(227, 143, 255, 0.2)", "sidebar": "rgba(227, 143, 255, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(227, 143, 255, 0.12)", "sidebarButtonActive": "#e38fff", "accent": "#e38fff", "player": "#210c28", "playerText": "#fceeff", "lyricsBg": "rgba(227, 143, 255, 0.07)", "lyricsText": "rgba(252, 238, 255, 0.44)", "lyricsActive": "#e38fff"}}, 'matrix': {"label": "Матрица", "colors": {"text": "#d8ffe0", "textMuted": "#6fae7c", "background": "#010601", "backgroundAlt": "#041105", "surface": "rgba(6, 30, 12, 0.66)", "surfaceAlt": "rgba(6, 30, 12, 0.9)", "border": "rgba(57, 255, 110, 0.2)", "sidebar": "rgba(57, 255, 110, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(57, 255, 110, 0.12)", "sidebarButtonActive": "#39ff6e", "accent": "#39ff6e", "player": "#031007", "playerText": "#d8ffe0", "lyricsBg": "rgba(57, 255, 110, 0.07)", "lyricsText": "rgba(235, 255, 245, 0.44)", "lyricsActive": "#39ff6e"}}, 'vapor': {"label": "Вейпорвейв", "colors": {"text": "#fff0fb", "textMuted": "#c3a3d6", "background": "#140a2b", "backgroundAlt": "#24104a", "surface": "rgba(52, 24, 92, 0.66)", "surfaceAlt": "rgba(52, 24, 92, 0.9)", "border": "rgba(255, 113, 206, 0.2)", "sidebar": "rgba(255, 113, 206, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(255, 113, 206, 0.12)", "sidebarButtonActive": "#ff71ce", "accent": "#ff71ce", "player": "#1f0d40", "playerText": "#fff0fb", "lyricsBg": "rgba(255, 113, 206, 0.07)", "lyricsText": "rgba(235, 255, 245, 0.44)", "lyricsActive": "#ff71ce"}}, 'amber': {"label": "Янтарь", "colors": {"text": "#fffaee", "textMuted": "#c8bc9b", "background": "#0f0c04", "backgroundAlt": "#221b0b", "surface": "rgba(54, 43, 20, 0.66)", "surfaceAlt": "rgba(54, 43, 20, 0.9)", "border": "rgba(255, 218, 143, 0.2)", "sidebar": "rgba(255, 218, 143, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(255, 218, 143, 0.12)", "sidebarButtonActive": "#ffda8f", "accent": "#ffda8f", "player": "#281f0c", "playerText": "#fffaee", "lyricsBg": "rgba(255, 218, 143, 0.07)", "lyricsText": "rgba(255, 250, 238, 0.44)", "lyricsActive": "#ffda8f"}}, 'space': {"label": "Космос", "colors": {"text": "#eeefff", "textMuted": "#9b9dc8", "background": "#04050f", "backgroundAlt": "#0b0d22", "surface": "rgba(20, 23, 54, 0.66)", "surfaceAlt": "rgba(20, 23, 54, 0.9)", "border": "rgba(143, 155, 255, 0.2)", "sidebar": "rgba(143, 155, 255, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(143, 155, 255, 0.12)", "sidebarButtonActive": "#8f9bff", "accent": "#8f9bff", "player": "#0c0f28", "playerText": "#eeefff", "lyricsBg": "rgba(143, 155, 255, 0.07)", "lyricsText": "rgba(238, 239, 255, 0.44)", "lyricsActive": "#8f9bff"}},
    'retro': {"label": "Ретро-кассета", "colors": {"text": "#3a2a1c", "textMuted": "#7f6a54", "background": "#f3e6cf", "backgroundAlt": "#e8d5b5", "surface": "rgba(255, 246, 226, 0.66)", "surfaceAlt": "rgba(255, 246, 226, 0.9)", "border": "rgba(196, 83, 45, 0.2)", "sidebar": "rgba(196, 83, 45, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(196, 83, 45, 0.12)", "sidebarButtonActive": "#c4532d", "accent": "#c4532d", "player": "#ecdabb", "playerText": "#3a2a1c", "lyricsBg": "rgba(196, 83, 45, 0.07)", "lyricsText": "rgba(58, 42, 28, 0.44)", "lyricsActive": "#c4532d"}},
    'forest': {"label": "Лес", "colors": {"text": "#eef7e8", "textMuted": "#9db594", "background": "#08130c", "backgroundAlt": "#112217", "surface": "rgba(25, 48, 33, 0.66)", "surfaceAlt": "rgba(25, 48, 33, 0.9)", "border": "rgba(154, 211, 106, 0.2)", "sidebar": "rgba(154, 211, 106, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(154, 211, 106, 0.12)", "sidebarButtonActive": "#9ad36a", "accent": "#9ad36a", "player": "#12261a", "playerText": "#eef7e8", "lyricsBg": "rgba(154, 211, 106, 0.07)", "lyricsText": "rgba(238, 247, 232, 0.44)", "lyricsActive": "#9ad36a"}},
    'gold': {"label": "Чёрное золото", "colors": {"text": "#fff8e6", "textMuted": "#b9aa84", "background": "#0a0804", "backgroundAlt": "#171207", "surface": "rgba(34, 27, 12, 0.66)", "surfaceAlt": "rgba(34, 27, 12, 0.9)", "border": "rgba(240, 196, 90, 0.2)", "sidebar": "rgba(240, 196, 90, 0.05)", "sidebarButton": "transparent", "sidebarButtonHover": "rgba(240, 196, 90, 0.12)", "sidebarButtonActive": "#f0c45a", "accent": "#f0c45a", "player": "#19130a", "playerText": "#fff8e6", "lyricsBg": "rgba(240, 196, 90, 0.07)", "lyricsText": "rgba(255, 248, 230, 0.44)", "lyricsActive": "#f0c45a"}},
    mono: {
      label: 'Ночная мята',
      colors: Object.assign({}, DEFAULT_THEME_COLORS),
    },
    'mono-light': {
      label: 'Белый фарфор',
      colors: {
        text: '#111111', textMuted: '#666666', background: '#f7f7f7', backgroundAlt: '#e9e9e9',
        surface: 'rgba(255, 255, 255, 0.76)', surfaceAlt: 'rgba(250, 250, 250, 0.94)',
        border: 'rgba(0, 0, 0, 0.14)', sidebar: 'rgba(0, 0, 0, 0.04)',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(0, 0, 0, 0.08)',
        sidebarButtonActive: '#111111', accent: '#111111', player: '#ffffff',
        playerText: '#111111', lyricsBg: 'rgba(0, 0, 0, 0.05)',
        lyricsText: 'rgba(17, 17, 17, 0.45)', lyricsActive: '#111111',
      },
    },
    dark: {
      label: 'Графит',
      colors: {
        text: '#e9e9e9', textMuted: '#9b9b9b', background: '#0a0a0c', backgroundAlt: '#161619',
        surface: 'rgba(24, 24, 28, 0.64)', surfaceAlt: 'rgba(31, 31, 36, 0.88)',
        border: 'rgba(255, 255, 255, 0.11)', sidebar: 'rgba(255, 255, 255, 0.03)',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(255, 255, 255, 0.08)',
        sidebarButtonActive: '#d8d8d8', accent: '#d8d8d8', player: '#121215',
        playerText: '#e9e9e9', lyricsBg: 'rgba(255, 255, 255, 0.04)',
        lyricsText: 'rgba(233, 233, 233, 0.4)', lyricsActive: '#d8d8d8',
      },
    },
    violet: {
      label: 'Ультрафиолет',
      colors: {
        text: '#f7f1ff', textMuted: '#b6a6c9', background: '#100a1d', backgroundAlt: '#1d1233',
        surface: 'rgba(35, 21, 58, 0.64)', surfaceAlt: 'rgba(41, 25, 68, 0.88)',
        border: 'rgba(190, 150, 255, 0.17)', sidebar: 'rgba(190, 150, 255, 0.05)',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(190, 150, 255, 0.12)',
        sidebarButtonActive: '#be96ff', accent: '#be96ff', player: '#24153d',
        playerText: '#f7f1ff', lyricsBg: 'rgba(190, 150, 255, 0.08)',
        lyricsText: 'rgba(247, 241, 255, 0.42)', lyricsActive: '#be96ff',
      },
    },
    mint: {
      label: 'Мята',
      colors: {
        text: '#eafaf3', textMuted: '#9dbdb0', background: '#07140f', backgroundAlt: '#0d2119',
        surface: 'rgba(16, 46, 35, 0.62)', surfaceAlt: 'rgba(17, 52, 40, 0.88)',
        border: 'rgba(125, 240, 195, 0.16)', sidebar: 'rgba(125, 240, 195, 0.04)',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(125, 240, 195, 0.11)',
        sidebarButtonActive: '#6fe0b3', accent: '#6fe0b3', player: '#102b21',
        playerText: '#eafaf3', lyricsBg: 'rgba(125, 240, 195, 0.07)',
        lyricsText: 'rgba(234, 250, 243, 0.42)', lyricsActive: '#6fe0b3',
      },
    },
    cream: {
      label: 'Крем',
      colors: {
        text: '#2b2130', textMuted: '#77697d', background: '#f5efe8', backgroundAlt: '#e9ded4',
        surface: 'rgba(255, 252, 248, 0.82)', surfaceAlt: 'rgba(255, 248, 240, 0.94)',
        border: 'rgba(64, 44, 58, 0.14)', sidebar: 'rgba(90, 62, 82, 0.05)',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(90, 62, 82, 0.09)',
        sidebarButtonActive: '#a06a92', accent: '#a06a92', player: '#f7f0e9',
        playerText: '#2b2130', lyricsBg: 'rgba(90, 62, 82, 0.06)',
        lyricsText: 'rgba(43, 33, 48, 0.45)', lyricsActive: '#a06a92',
      },
    },
    'liquid-glass': {
      label: 'Полночь',
      style: 'liquid-glass',
      colors: {
        text: '#f5f7fa', textMuted: '#9ea8b8', background: '#090b10', backgroundAlt: '#111622',
        surface: 'rgba(28, 34, 48, 0.44)', surfaceAlt: 'rgba(36, 44, 62, 0.68)',
        border: 'rgba(255, 255, 255, 0.16)', sidebar: 'rgba(24, 30, 42, 0.42)',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(255, 255, 255, 0.11)',
        sidebarButtonActive: '#4ea8ff', accent: '#4ea8ff', player: 'rgba(20, 25, 36, 0.72)',
        playerText: '#f5f7fa', lyricsBg: 'rgba(78, 168, 255, 0.08)',
        lyricsText: 'rgba(245, 247, 250, 0.42)', lyricsActive: '#4ea8ff',
      },
    },
    'liquid-glass-light': {
      label: 'Лазурь',
      style: 'liquid-glass',
      colors: {
        text: '#1c1c1e', textMuted: '#636366', background: '#eef2f7', backgroundAlt: '#dfe6f0',
        surface: 'rgba(255, 255, 255, 0.64)', surfaceAlt: 'rgba(255, 255, 255, 0.86)',
        border: 'rgba(0, 0, 0, 0.09)', sidebar: 'rgba(255, 255, 255, 0.52)',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(0, 0, 0, 0.06)',
        sidebarButtonActive: '#007aff', accent: '#007aff', player: 'rgba(255, 255, 255, 0.78)',
        playerText: '#1c1c1e', lyricsBg: 'rgba(0, 122, 255, 0.07)',
        lyricsText: 'rgba(28, 28, 30, 0.45)', lyricsActive: '#007aff',
      },
    },
    'lilac-dusk': {
      label: 'Сиреневые сумерки',
      style: 'md3e',
      colors: {
        text: '#f3eefb', textMuted: '#b7aec9', background: '#0e0b16', backgroundAlt: '#171224',
        surface: 'rgba(34, 28, 52, 0.48)', surfaceAlt: 'rgba(46, 38, 68, 0.68)',
        border: 'rgba(216, 196, 255, 0.20)', sidebar: 'rgba(26, 21, 40, 0.46)',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(208, 188, 255, 0.14)',
        sidebarButtonActive: '#d0bcff', accent: '#d0bcff', player: 'rgba(24, 20, 38, 0.72)',
        playerText: '#f3eefb', lyricsBg: 'rgba(208, 188, 255, 0.10)',
        lyricsText: 'rgba(243, 238, 251, 0.46)', lyricsActive: '#d0bcff',
      },
    },
    'md3e-dark': {
      label: 'Тёмная слива',
      style: 'md3e',
      colors: {
        text: '#e6e0e9', textMuted: '#cac4d0', background: '#141218', backgroundAlt: '#1d1b20',
        surface: '#211f26', surfaceAlt: '#2b2930',
        border: 'rgba(202, 196, 208, 0.18)', sidebar: '#1d1b20',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(208, 188, 255, 0.12)',
        sidebarButtonActive: '#d0bcff', accent: '#d0bcff', player: '#211f26',
        playerText: '#e6e0e9', lyricsBg: '#2b2930',
        lyricsText: 'rgba(230, 224, 233, 0.48)', lyricsActive: '#d0bcff',
      },
    },
    md3e: {
      label: 'Лаванда',
      style: 'md3e',
      colors: {
        text: '#1d1b20', textMuted: '#49454f', background: '#fef7ff', backgroundAlt: '#f7f2fa',
        surface: '#f3edf7', surfaceAlt: '#ece6f0',
        border: 'rgba(121, 116, 126, 0.24)', sidebar: '#f7f2fa',
        sidebarButton: 'transparent', sidebarButtonHover: 'rgba(103, 80, 164, 0.10)',
        sidebarButtonActive: '#6750a4', accent: '#6750a4', player: '#ece6f0',
        playerText: '#1d1b20', lyricsBg: '#f3edf7',
        lyricsText: 'rgba(29, 27, 32, 0.45)', lyricsActive: '#6750a4',
      },
    },
  };

  const SETTINGS_CATEGORIES = {
    "Музыка": [
      ["sound","Воспроизведение и звук","Устройство вывода и нормализация","M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4"],
      ["player","Плеер и обложки","Кнопки, визуализатор и вращение","M4 5h16v14H4zM10 9l5 3-5 3z"],
      ["lyrics","Тексты песен","Источник текста и Genius","M4 5h12M4 10h8M4 15h6M19 8v9a3 3 0 1 1-3-3h3"],
      ["filters","Фильтры треков","Ненормативная лексика и ИИ-музыка","M3 5h18l-7 8v6l-4 2v-8z"],
      ["library","Загрузки","Папки и локальная музыка","M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"]
    ],
    "Оформление": [
      ["appearance","Темы и фон","Палитра, цвета обложки и обои","M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3.5S13 14 15 14h2a4 4 0 0 0 4-4c0-4-5-7-9-7ZM7 11h.2M10 7.5h.2M15 8h.2M7.5 15h.2"],
      ["interface","Интерфейс","Главная, списки и анимации","M3 5h18v14H3zM3 9h18M9 9v10"],
      ["text","Шрифты","Гарнитура, размер и насыщенность","M3 6V4h14v2M10 4v16m-4 0h8m1-9h6m-3 0v9"],
      ["winter","Зимние эффекты","Снег, заставка и зимние миксы","M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l3-1-1-3m12 12-1-3 3-1M4 14l3 1-1 3M18 6l-1 3 3 1"],
    ],
    "Общение": [
      ["profile","Профиль","Аватар, статус, статистика и клуб","M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0"],
      ["privacy","Конфиденциальность","Профиль и Discord","M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6ZM9 12l2 2 4-5"],
      ["rooms","Комнаты","Общий плеер и звуки","M3 11v4m4-8v10m5-14v18m5-14v10m4-6v4"],
      ["keys","Клавиши и уведомления","Команды и звуки кнопок","M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8"]
    ],
    "Приложение": [
      ["desktop","Запуск и окно","Заставка, трей и мини-плеер","M3 5h18v14H3zM12 12h6v4h-6z"],
      ["performance","Производительность","Игровой режим и нагрузка","M3 18a10 10 0 1 1 18 0M12 15l5-6M5 18h14"],
      ["system","О приложении","Версия, обновления и мастер настройки","M20 7v5h-5M4 17v-5h5M20 12a8 8 0 0 0-14-5M4 12a8 8 0 0 0 14 5"],
      ["support","Связь и поддержка","Telegram, Discord, почта и GitHub","M5 17a9 9 0 1 1 4 3l-6 1zM8 11h.1m3.9 0h.1m3.9 0h.1"]
    ]
  };

  const EQ_PRESETS = {
    flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bass: [9, 7, 4, 1, -1, -2, -2, -1, -1, -1],
    treble: [-3, -2, -1, 0, 1, 3, 5, 6, 6, 5],
    vocal: [-4, -3, -1, 3, 6, 5, 2, 0, -1, -2],
    pop: [4, 3, 1, -1, 0, 2, 4, 4, 3, 2],
    rock: [7, 4, 1, -2, -1, 2, 5, 6, 5, 4],
    electronic: [8, 5, 1, -3, -1, 3, 6, 7, 7, 6],
    acoustic: [3, 2, 0, 1, 3, 4, 3, 1, 0, -1],
  };

  const COVER_SHAPE_GROUPS = [
    {
      "label": "Основные",
      "shapes": [
        [
          "circle",
          "Круг"
        ],
        [
          "square",
          "Квадрат"
        ],
        [
          "rounded",
          "Скруглённая"
        ],
        [
          "squircle",
          "Скверкл"
        ]
      ]
    },
    {
      "label": "Фигурные",
      "shapes": [
        [
          "cookie",
          "Печенье"
        ],
        [
          "clover",
          "Клевер"
        ],
        [
          "flower",
          "Цветок"
        ],
        [
          "wave",
          "Волна"
        ],
        [
          "heart",
          "Сердце"
        ]
      ]
    },
    {
      "label": "Геометрия",
      "shapes": [
        [
          "pentagon",
          "Пятиугольник"
        ],
        [
          "hex",
          "Шестиугольник"
        ],
        [
          "diamond",
          "Ромб"
        ],
        [
          "arch",
          "Арка"
        ]
      ]
    }
  ];
  const COVER_SHAPES = COVER_SHAPE_GROUPS.flatMap(group => group.shapes.map(([id]) => id));

  const state = {
    settings: {
      guest: false,
      quality: 'hq',
      downloadFolder: null,
      wallpaperPath: null,
      wallpaperFit: 'cover',
      wallpaperPosition: 'center',
      wallpaperPositionX: 50,
      wallpaperPositionY: 50,
      wallpaperScale: 100,
      wallpaperScaleX: 100,
      wallpaperScaleY: 100,
      wallpaperRepeat: false,
      wallpaperBlur: 0,
      wallpaperOpacity: 100,
      wallpaperSaturate: WALLPAPER_SATURATION.neutral,
      startupAnimation: true,
      startupSound: true,
      glassOpacity: 0.9,
      glassBlur: 12,
      sidebarBlur: 24,
      glassTint: '#0d0d0d',
      accent: '#ffffff',
      theme: 'dark',
      themeMode: 'custom',
      themePreset: 'liquid-glass',
      uiTheme: 'liquid-glass',
      onboardingDone: false,
      themePresets: {},
      themeColors: Object.assign({}, DEFAULT_THEME_COLORS),
      coverTheme: 'off',
      manualThemeKeys: [],
      animations: true,
      miniNoActivate: true,
      normalizeVolume: false,
      winterMode: 'auto',
      winterSnow: true,
      winterBanner: true,
      winterOrnaments: true,
      winterAurora: true,
      winterPalette: true,
      winterCountdown: true,
      winterMixes: true,
      winterIntro: true,
      winterFireworks: true,
      winterBank: true,
      winterIce: true,
      winterCover: true,
      winterFloor: true,
      winterSnowSpeed: 100,
      lowSpecMode: false,
      uiSounds: true,
      buttonSounds: false,
      thinScrollbars: false,
      uiScale: 100,
      listDensity: 'comfortable',
      coverShape: 'rounded',
      coverMotion: 'playing',
      showCovers: true,
      wallpaperDim: 38,
      textColor: '',
      textFontFamily: '',
      appFont: '',
      textFontSize: 100,
      textWeight: 600,
      textLetterSpacing: 0,
      textLineHeight: 100,
      textGradient: false,
      textGradientFrom: '#ffffff',
      textGradientTo: '#ffffff',
      textGradientAngle: 120,
      textShadow: 0,
      textGlow: 0,
      fontFilePath: null,
      fontFileName: '',
      fontFileFamily: 'MeoFont',
      fontFileFormat: '',
      actionPlacement: 'controls',
      actionOrder: 'dislike-first',
      appleMaterialsMigrationDone: false,
      playerLayout: { cover: true, title: true, artist: true, progress: true, controls: true, volume: true, like: true, dislike: true, shuffle: true, repeat: true, eq: true },
      equalizerEnabled: false,
      equalizerPreset: 'flat',
      equalizerBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      autoCheckUpdates: true,
      lastUpdateCheckAt: 0,
      skipVersion: '',
      version: '1.2.1',
      volume: 82,
      shuffle: false,
      repeat: 'off',
      crossfade: 6,
      trimSilence: 0,
      speed: 1,
      autostart: false,
      preloadNext: true,
      sleepMinutes: 0,
      showWave: true,
      visualizerMode: 'bars',
      fullscreenVisualizer: 'background',
      hiddenPlaylists: [],
      censorBypass: true,
      censorWords: [],
      censorReplacements: {},
      checkAiBadges: false,
      hideExplicit: false,
      hideAiMusic: false,
      aiAutoDislike: false,
      preferLocalFiles: true,
      localMusicFolders: [],
      geniusToken: '',
      lyricsSource: 'auto',
      minimizeToTray: false, closeFx: 'vacuum', buttonFx: 'jelly',
      globalHotkeys: true,
      discordEnabled: false,
      discordClientId: '',
    },
    authed: false,
    user: null,
    guest: false,
    deviceLoginInfo: null,
    deviceLoginActive: false,
    deviceLoginDismissed: false,
    version: '1.0.0',
    coverThemeColors: null,
    view: 'home',
    myWave: [],
    waveVisible: 100,
    waveMoreLoading: false,
    waveAutoLoadInFlight: false,
    likes: [],
    likesVisible: 100,
    likesFilter: '',
    likesRefreshTimer: null,
    searchResults: [],
    searchQuery: '',
    downloads: [],
    downloadsFolder: '',
    current: null,
    queue: [],
    queueIndex: -1,
    history: [],
    favorites: new Set(),
    wallpaperDataUrl: null,
    searchTimer: null,
    saveTimer: null,
    toastTimes: new Map(),
    loadingHome: false,
    loadingLikes: false,
    loadingSearch: false,
    booted: false,
    queueSource: [],
    preloaded: null,
    preloadedMap: new Map(),
    preloadPending: new Map(),
    audioNextReadyId: null,
    crossfading: false,
    crossfadeTimer: null,
    crossfadeOut: null,
    pendingPlay: false,
    seekingProgress: false,
    seekingInput: null,
    seekGuardTimer: null,
    viewEnterTimer: null,
    homeQueueMode: false,
    previewNotified: new Set(),
    waveAutoLoadNextAt: 0,
    waveAutoLoadFailures: 0,
    waveAutoLoadInFlight: false,
    sleepUntil: 0,
    censorIds: new Set(),
    censorMap: {},
    censorTitles: new Map(),
    lyrics: null,
    lyricsTrackId: null,
    statsPending: null,
    hooks: {
      visibleTracks(list) {
        return state.settings.hideExplicit ? list.filter(track=>!track?.explicit) : list;
      },
    },
  };

  /* Два аудио-элемента работают как «деки» диджейского пульта.
     Кроссфейд больше не перекладывает трек обратно в основной элемент
     (это и давало слышимый стык и повторы): после перехода деки просто
     меняются ролями. `audio` — всегда активная дека, `audioNext` — запасная.
     Слушатели событий вешаются на обе деки, но срабатывают только для
     той, что сейчас активна. */
  const audioEls = [$('#audio'), $('#audio-next')];
  const deck = { active: 0, levels: [1, 0] };
  const activeDeckEl = () => audioEls[deck.active];
  const standbyDeckEl = () => audioEls[1 - deck.active];

  const audio = makeDeckFacade(activeDeckEl);
  const audioNext = makeDeckFacade(standbyDeckEl);
  const view = $('#view');
  const searchInput = $('#search-input');

  const ICON_PATHS = window.meowModules.iconPaths;

  // Значок громкости: три волны, число волн зависит от уровня,
  // каждая волна прорисовывается плавно при изменении громкости.

  const SLIDER_DEFAULTS = {
    uiScale: 100, textFontSize: 100, textWeight: 600,
    textLetterSpacing: 0, textLineHeight: 100, textGradientAngle: 120,
    textShadow: 0, textGlow: 0,
    wallpaperScale: 100, wallpaperScaleX: 100, wallpaperScaleY: 100,
    wallpaperPositionX: 50, wallpaperPositionY: 50,
    winterSnowSpeed: 100, wallpaperBlur: 0, wallpaperOpacity: 100, wallpaperDim: 38, wallpaperSaturate: WALLPAPER_SATURATION.neutral,
    glassOpacity: 10, glassBlur: 12, sidebarBlur: 24,
    speed: 100, crossfade: 6, trimSilence: 0, sleepMinutes: 0,
  };

  const weightNames={300:'Тонкий',400:'Обычный',500:'Средний',600:'Усиленный',700:'Жирный',800:'Плотный',900:'Максимум'};
  const sizeKeys=new Set(['uiScale','textFontSize']);
  function neutralValue(input){
    if(input.hasAttribute('data-eq-band'))return 0;
    if(input.dataset.colorAlpha){
      const base=DEFAULT_THEME_COLORS[input.dataset.colorAlpha];
      return Math.round(100*Number(base?.match(/^rgba\([^)]*,\s*([\d.]+)\)$/)?.[1]??1));
    }
    return SLIDER_DEFAULTS[input.dataset.setting];
  }
  function markDefault(input,min,max,thumb){
    const value=neutralValue(input);
    if(!Number.isFinite(value)||max<=min)return;
    const eq=input.hasAttribute('data-eq-band');
    if(eq)return;
    let holder=input.parentElement;
    if(!holder.classList.contains('range-guide')){
      holder=document.createElement('span');
      holder.className='range-guide';
      input.before(holder);
      holder.append(input);
    }
    const ratio=(value-min)/(max-min);
    holder.classList.toggle('at-grip',Math.abs(Number(input.value)-value)/(max-min)<.035);
    holder.style.setProperty('--neutral','calc('+ratio*100+'% + '+((.5-ratio)*thumb)+'px)');
    if(input.dataset.setting==='textWeight')input.setAttribute('aria-valuetext',weightNames[input.value]);
  }

  // Keep the control at the same physical height as the WebView zoom settles.
  let stopPinning;
  function pinSetting(input){
    stopPinning?.();
    const y=()=>{const r=input.getBoundingClientRect();return (r.top+r.height/2)*devicePixelRatio};
    const anchor=y();
    const correct=()=>{
      if(!input.isConnected)return;
      const delta=(y()-anchor)/devicePixelRatio;
      if(Math.abs(delta)>.5)view.scrollBy({top:delta,behavior:'instant'});
    };
    const observer=new ResizeObserver(correct);
    observer.observe(view);
    observer.observe(input);
    let frame=requestAnimationFrame(correct);
    const stop=()=>{
      cancelAnimationFrame(frame);observer.disconnect();clearTimeout(timer);
      for(const type of ['wheel','pointerdown','keydown'])window.removeEventListener(type,stop,true);
      window.removeEventListener('resize',correct);stopPinning=null;
    };
    const timer=setTimeout(stop,650);
    for(const type of ['wheel','pointerdown','keydown'])window.addEventListener(type,stop,true);
    window.addEventListener('resize',correct);stopPinning=stop;
  }

  /* ------------------------------------------------------------------ */

  state.hooks.frameInterval=()=>1000/(state.settings.gameMode?20:Number(state.settings.effectsFps??60)||Infinity);
  document.addEventListener('keydown',e=>{
    // Chromium may re-enable :focus-visible for a mouse-focused button on Shift.
    if(e.key==='Shift' && !e.repeat && !document.documentElement.hasAttribute('data-key-nav')){
      const active=document.activeElement;
      if(active?.matches('button,[role=button],a[href]') && !active.isContentEditable)active.blur();
    }
    if(e.key==='Tab'||e.key.startsWith('Arrow'))document.documentElement.dataset.keyNav='';
  },true);
  document.addEventListener('pointerdown',()=>delete document.documentElement.dataset.keyNav,true);

  // Work from a small sample of the local wallpaper once per change.
  // Video and GIF use fixed limits to avoid flashing between frames.
  let wallpaperRevision = 0;
  let wallpaperRange = null;

  let artworkJob;

  const statsKey = () => 'volna:stats';
  let statsSample = null;
  let countedDay = '';
  let uncountedSeconds = 0;

  let playRequest = 0;

  /* Громкость = мастер (ползунок пользователя) × уровень деки (огибающая
     кроссфейда). С Web Audio графом уровни дек — это GainNode и плавные
     AudioParam-кривые, которые не зависят от троттлинга таймеров. */

  // Совместимость со старыми вызовами: громкость обеих дек задаёт мастер.

  let fallbackFadeFrame = 0;

  // Завершает переход: уходящая дека останавливается, активная — на 100%.

  // Любой ручной переход (клик по треку, «назад», пауза до начала
  // перехода) просто обрывает кроссфейд — без отката и без повторов.

  state.hooks.applyEqualizerSettings = applyEqualizerSettings;
  state.hooks.syncEqualizerSliders = syncEqualizerSliders;
  state.hooks.saveSettingsSoon = scheduleSettingsSave;

  let censorLoading;

  // «Моя волна» всегда держит пять следующих треков; обычный режим — один.
  // Следующий трек не только получает ссылку, но и начинает буферизоваться
  // в audio-next, чтобы кроссфейд не начинался с нуля.

  state.hooks.stopLocalPlayback=()=>{
    ++playRequest;
    state.pendingPlay=false;
    cancelCrossfade();
    if(!audio.paused)notifyTrack(false);
    for(const el of audioEls)el.pause();
    resetPrimedAudio();
  };

  // «Моя волна» по конкретному треку или исполнителю.
  let seedRequest = 0;

  // Обновляет сердечки у конкретного трека без перерисовки всей страницы.

  // Окно очереди: один трек до текущего, сам текущий и до 8 следующих.

  // Обновляет очередь на главной без перерисовки плеера.

  // Заранее догружаем волну, пока в очереди осталось около десятка треков,
  // чтобы она не обрывалась. Текущее воспроизведение не трогаем.
  let extendingWave;

  let searchSequence = 0;

  /* Сброс темы после перезапуска случался, когда окно закрывали раньше,
     чем срабатывал таймер сохранения. Пишем настройки синхронно на выходе. */

  const startupMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let startupFinished = false;
  let startupFallback = 0;
  const bootStartedAt = performance.now();

  // Paint the reveal and its glow together, so the two edges can never drift apart.

  function revealAccount(){
    const root=document.documentElement;
    if(!root.classList.contains('auth-form'))return;
    root.classList.remove('auth-pending','auth-form');
    document.querySelector('.auth-sky')?.remove();
    root.style.removeProperty('--auth-accent');
    document.body.classList.add('auth-arrival');
    setTimeout(()=>document.body.classList.remove('auth-arrival'),650);
  }

  async function boot() {
    await window.mwAccount.ready;
    if (!api) {
      document.body.innerHTML = '<div style="padding:40px;color:#fff;font:16px Segoe UI">Не удалось загрузить bridge приложения.</div>';
      return;
    }
    bindEvents();
    hydrateIcons(document);

    if (api.cancelDeviceLogin) api.cancelDeviceLogin().catch(() => {});

    try {
      setStartupProgress(.18);
      const bootstrap = await api.getBootstrap();
      loadFavorites();
      state.settings = Object.assign({}, state.settings, bootstrap.settings || {}, window.mwAccount.theme, {memorySaver:false,globalHotkeys:true});
      state.spotifyReady=!!(bootstrap.spotifyReady && state.settings.spotifyEnabled);
      state.hooks.spotifyRefresh?.();
      state.settings.lowSpecMode=state.settings.gameMode===true;
      state.hooks.loadHotkeys();
      state.buildVersion = bootstrap.version || '';
      state.version = bootstrap.version || state.version || '1.2.1';
      // Числа из файла настроек могут прийти строками — приводим к числу,
      // иначе ползунки и кроссфейд ведут себя непредсказуемо после перезапуска.
      ['crossfade', 'trimSilence', 'volume', 'speed', 'uiScale'].forEach((key) => {
        const value = Number(state.settings[key]);
        if (Number.isFinite(value)) state.settings[key] = value;
      });
      for(const k of ['textFontSize','textLineHeight','uiScale'])state.settings[k]=Math.round(Number(state.settings[k])||100);
      state.settings.textWeight=Math.max(300,Math.min(900,Math.round((Number(state.settings.textWeight)||600)/100)*100));
      if (state.settings.uiTheme !== 'md3e') state.settings.uiTheme = 'liquid-glass';
      // Retired palettes fall back to the built-in neutral light palette.
      if (['sakura','candy'].includes(state.settings.themePreset)) {
        const colors = {...DEFAULT_THEME_COLORS,...BUILTIN_THEME_PRESETS['mono-light'].colors};
        Object.assign(state.settings,{themePreset:'mono-light',themeColors:colors,accent:colors.accent,manualThemeKeys:[]});
      }
      if (state.settings.themePreset === 'glass-md3e') state.settings.themePreset = 'lilac-dusk';
      state.settings.themeColors = Object.assign({}, DEFAULT_THEME_COLORS, state.settings.themeColors || {});
      state.settings.themePresets = state.settings.themePresets && typeof state.settings.themePresets === 'object'
        ? state.settings.themePresets : {};
      state.roomsWsUrl = bootstrap.roomsWsUrl || "";
      state.authed = Boolean(bootstrap.authed);
      state.user = bootstrap.user || null;
      state.guest = false;
      if (api.setGuest) await api.setGuest(false).catch(() => {});
      state.downloads = bootstrap.downloads || [];
      state.downloadsFolder = bootstrap.defaultDownloads || '';
      state.booted = true;
      window.mwAccount.initialized();
      applyAppearance();
      setStartupProgress(.68);
      updateAuthUI();
      setActiveNav('home');
      document.body.classList.add('is-home-view');
      renderHome();
      const assets = [
        api.getWallpaper().then(wallpaper => {
          if (!wallpaper) return;
          setWallpaper(wallpaper);
          if (wallpaper.kind !== 'video' && wallpaper.dataUrl) {
            const image = new Image();
            image.src = wallpaper.dataUrl;
            return image.decode();
          }
        }),
        api.getFont?.().then(font => {
          if (font) applyUserFont(font);
        }),
        !state.current && restorePlayback(),
        state.authed && loadLikes()
      ];
      const homeReady = (async () => {
        if (!state.authed && !state.guest) return;
        if (api.resetWaveSession) await api.resetWaveSession().catch(() => {});
        await loadHome();
        if(state.resumeWaveTrack&&state.current===state.resumeWaveTrack&&state.waveQueue&&!state.waveSeed){
          state.queue=[state.current,...state.myWave.filter(t=>String(t.id)!==String(state.current.id))];
          state.queueSource=state.queue.slice();
          state.queueIndex=0;
        }
        state.resumeWaveTrack=null;
      })();
      // Keep the shell covered until the visible home data and its fonts settle.
      let completed = 0;
      const ready = Promise.allSettled([...assets,homeReady].map(async task => {
        try { await task; }
        finally { setStartupProgress(.68 + .28 * ++completed / (assets.length + 1)); }
      })).then(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
        await document.fonts.ready;
      });
      // A stalled remote request must not lock the user out.
      await Promise.race([ready, new Promise(resolve => { startupFallback = setTimeout(resolve,12000); })]);
      clearTimeout(startupFallback);
      applyAudioSettings();
      applyEqualizerSettings();
      updatePlaybackButtons();

      if (state.settings.sleepMinutes > 0) state.sleepUntil = Date.now() + state.settings.sleepMinutes * 60000;
      if (state.settings.autoCheckUpdates) {
        setTimeout(() => {
          const check = (window.__volnaApp && window.__volnaApp.checkUpdatesAuto) || state.hooks.checkUpdatesAuto;
          if (check) check(true);
        }, 4000);
      }
      if (state.hooks.afterBoot) state.hooks.afterBoot();
      revealAccount();
      await finishStartup();
      state.hooks.openOnboarding?.();
      state.hooks.profileReady?.();
    } catch (error) {
      toast('Ошибка запуска: ' + (error.message || error), true);
      renderHome();
      revealAccount();
      finishStartup();
    }
  }

  window.__volnaApp = {
    performSearch,finishStartup,
    releaseSpotify(){
      if(String(state.current?.id).startsWith('sp_'))++playRequest;
      if(state.crossfading && audioEls.some(el=>el.src?.endsWith('.wav')))cancelCrossfade();
      for(const el of audioEls)if(el.src?.startsWith('http://sound.localhost/')&&el.src.endsWith('.wav')){
        el.pause();el.removeAttribute('src');el.load();
      }
      state.queue=state.queue.filter(t=>!String(t.id).startsWith('sp_'));
      state.queueSource=state.queueSource.filter(t=>!String(t.id).startsWith('sp_'));
      state.queueIndex=state.queue.findIndex(t=>t.id===state.current?.id);
      if(String(state.current?.id).startsWith('sp_')){state.current=null;state.pendingPlay=false;updatePlayer(null)}
      state.searchResults=[];state.searchExtra=null;
      savePlayback();
    },
    readStats, resetStats, statsDate, stopStats,
    state, api, audio, audioNext, audioEls, deck, $, $$,
    icon, escapeHtml, escapeAttr, toast, formatTime, formatBytes,
    coverStyle, emptyState, trackRow, trackCard, settingSlider,
    isFavorite, isDisliked,
    applyAppearance, setWallpaper, updateAuthUI, updatePlayer, setPlayingUi,
    startSeedWave,
    updatePlaybackButtons, applyAudioSettings, setQueue, playTrack, playNext, startCrossfade,
    togglePlayPause, toggleShuffleMode, cycleRepeatMode, updateMobilePlayer,
    listForName, findTrack, trackTotalDuration, trackTableHeading, savePlayback, restorePlayback, notifyTrack, updateDiscord,
    renderCurrentView, renderHome, renderSearch, renderLikes, renderDownloads, renderSettings,
    switchView, setActiveNav, loadHome, loadLikes, loadMoreWave, autoAppendWaveMoreIfNeeded, refreshDownloads,
    login, logout, closeDeviceModal, downloadTrack, toggleFavorite, toggleDislike, scheduleSettingsSave, flushSettings,
    allThemePresets, applyThemePreset, saveThemePreset, deleteThemePreset, applyUserFont,
    paintRanges, updateRangeFill, onAction, bindEvents, boot,
    syncCurrentRow, readableInk, contrastRatio, relativeLuminance,
    coverShapeGroups: COVER_SHAPE_GROUPS, hooks: state.hooks,
  };

})();
