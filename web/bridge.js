'use strict';
(()=>{
const {core,event,webview,window:windows}=window.__TAURI__;
const send=(channel,payload)=>core.invoke('dispatch',{channel,payload:payload??null}).catch(error=>({ok:false,error:String(error),tracks:[]}));
let writes=Promise.resolve();
const save=patch=>{window.mwAccount?.changed();writes=writes.then(()=>send('volna:set-settings',patch));return true};
const invoke=async(channel,payload)=>{
 if(channel==='volna:set-settings'){save(payload);return writes}
 if(channel==='volna:clipboard-write'){try{await navigator.clipboard.writeText(String(payload));return {ok:true}}catch{return {ok:false}}}
 if(channel==='volna:configure-hotkeys'||channel==='volna:window-close'||channel==='volna:get-settings')await writes;
 return send(channel,payload);
};
const listen=(name,cb)=>{const off=event.listen(name,e=>cb(e.payload));return ()=>off.then(f=>f())};
let zoom=1;
const webFrame={getZoomFactor:()=>zoom,setZoomFactor:n=>webview.getCurrentWebview().setZoom(n).then(()=>zoom=n)};
document.addEventListener("mousedown",e=>{if(e.button===0&&e.target.closest(".titlebar-drag")){if(e.detail===2)invoke("volna:window-toggle-maximize");else windows.getCurrentWindow().startDragging()}});
window.volna=Object.freeze({
  listOutputs:()=>invoke('volna:list-outputs'),
  selectOutput:p=>invoke('volna:select-output',p),
  outputPacket:packet=>core.invoke('output_pcm',new Uint8Array(packet)),
  memorySaver: enabled=>invoke('volna:memory-saver',enabled),
  setInterfaceScale(percent) {
    if (!Number.isFinite(percent)) return;
    const factor = Math.min(150, Math.max(80, percent)) / 100;
    if (Math.abs(webFrame.getZoomFactor() - factor) > 0.00001) webFrame.setZoomFactor(factor);
  },
  reportError: (payload) => console.error(payload),
  getBootstrap: () => invoke('volna:get-bootstrap'),
  getSettings: () => invoke('volna:get-settings'),
  setSettings: (patch) => invoke('volna:set-settings', patch),
  setSettingsSync: (patch) => { try { return save(patch); } catch (_) { return false; } },
  pickFolder: () => invoke('volna:pick-folder'),
  pickMusicFolder: () => invoke('volna:pick-music-folder'),
  findLocalTrack: (payload) => invoke('volna:find-local-track', payload),
  openFolder: () => invoke('volna:open-folder'),
  openPath: (target) => invoke('volna:open-path', target),
  openMixer: () => invoke('volna:open-mixer'),
  openExternal: (target) => invoke('volna:open-external', target),
  showItem: (target) => invoke('volna:show-item', target),

  getWallpaper: () => invoke('volna:get-wallpaper'),
  pickWallpaper: () => invoke('volna:pick-wallpaper'),
  clearWallpaper: () => invoke('volna:clear-wallpaper'),
  getFont: () => invoke('volna:get-font'),
  pickFont: () => invoke('volna:pick-font'),
  clearFont: () => invoke('volna:clear-font'),
  copyText: (text) => invoke('volna:clipboard-write', text),
  fetchImageDataUrl: (url) => invoke('volna:fetch-image-data-url', url),

  profilePhoto: () => invoke('volna:profile-photo'),
  authStatus: () => invoke('volna:auth-status'),
  login: () => invoke('volna:login'),
  loginDevice: () => invoke('volna:device-login'),
  cancelDeviceLogin: () => invoke('volna:device-cancel'),
  setGuest: (enabled) => invoke('volna:set-guest', enabled),
  logout: () => invoke('volna:logout'),
  setToken: (token) => invoke('volna:set-token', token),

  search: (text) => invoke('volna:search', text),
  getLikes: () => invoke('volna:get-likes'),
  getMyWave: options => invoke('volna:get-my-wave', options),
  coverOptions: id => invoke('volna:cover-options',id),
  getWaveSeed: (payload) => invoke('volna:get-wave-seed', payload),
  getWaveMore: options => invoke('volna:get-wave-more', options),
  resetWaveSession: () => invoke('volna:reset-wave-session'),
  roomTrack: payload => invoke('volna:room-track', payload),
  getPremiere: () => invoke('volna:get-premiere'),
  getNewReleases: (all=false) => invoke('volna:get-new-releases',{all}),
  getReleaseTrailer: albumId => invoke('volna:get-release-trailer',{albumId}),
  getStream: (payload) => invoke('volna:get-stream', payload),
  download: (payload) => invoke('volna:download', payload),
  getDownloads: () => invoke('volna:get-downloads'),
  getLocalAudio: (filePath) => invoke('volna:get-local-audio', filePath),

  // Каталог и библиотека
  spotifyLogin:(consentAccepted,consentVersion)=>core.invoke('spotify_login',{consentAccepted,consentVersion}).catch(error=>({ok:false,error:String(error)})),
  spotifyLogout:()=>invoke('volna:spotify-logout'),
  spotifySearch:text=>invoke('volna:spotify-search',{text}),
  onSpotifyError:cb=>listen('spotify-error',cb),
  searchFull: (text) => invoke('volna:search-full', { text }),
  getAlbum: (albumId) => invoke('volna:get-album', { albumId }),
  getArtist: (artistId) => invoke('volna:get-artist', { artistId }),
  getSimilarTracks: (trackId) => invoke('volna:get-similar-tracks', { trackId }),
  getSaved: kind => invoke('volna:get-saved', { kind }),
  getLibrary: () => invoke('volna:get-library'),
  setLike: (payload) => invoke('volna:set-like', payload),
  setCollectionLike: (payload) => invoke('volna:set-collection-like', payload),
  getPlaylists: () => invoke('volna:get-playlists'),
  getPlaylist: (kind) => invoke('volna:get-playlist', { kind }),
  createPlaylist: (payload) => invoke('volna:create-playlist', payload),
  updatePlaylist: (payload) => invoke('volna:update-playlist', payload),
  playlistTracks: (payload) => invoke('volna:playlist-tracks', payload),
  playlistRecommendations: (kind) => invoke('volna:playlist-recommendations', { kind }),
  waveFeedback: (payload) => invoke('volna:wave-feedback', payload),
  censorIds: () => invoke('volna:censor-ids'),
  censorMap: () => invoke('volna:censor-map'),
  censorTitles: (ids) => invoke('volna:censor-titles', { ids }),
  aiArtist: (id) => invoke('volna:ai-artist', { id }),
  aiTrack: (id) => invoke('volna:ai-track', { id }),

  // Тексты и Genius
  getLyrics: (payload) => invoke('volna:get-lyrics', payload),
  geniusCheck: (token) => invoke('volna:genius-check', { token }),
  geniusSearch: (query) => invoke('volna:genius-search', { query }),
  geniusSong: (id) => invoke('volna:genius-song', { id }),
  geniusArtist: (id) => invoke('volna:genius-artist', { id }),

  // Импорт / экспорт
  exportLibrary: (payload) => invoke('volna:export-library', payload),
  importLibrary: (payload) => invoke('volna:import-library', payload),

  // Журнал приложения
  openLog: (path) => invoke('volna:open-log', { path }),

  // Система
  checkUpdates: async () => {
    try {
      const value = await invoke('volna:check-updates');
      return value && typeof value === 'object' ? value : { ok: false, error: 'Некорректный ответ' };
    } catch (error) {
      return { ok: false, error: (error && error.message) || String(error) };
    }
  },
  installUpdate: (payload) => invoke('volna:install-update', payload),
  discordUpdate: (payload) => invoke('volna:discord-update', payload),

  minimize: () => invoke('volna:window-minimize'),
  toggleMaximize: () => invoke('volna:window-toggle-maximize'),
  close: () => invoke('volna:window-close'),

  onAuthChanged: (callback) => listen('volna:auth-changed', callback),
  onDeviceCode: (callback) => listen('volna:device-code', callback),
  onWindowState: (callback) => listen('volna:window-state', callback),
  configureHotkeys: patch => invoke('volna:configure-hotkeys',patch),
  hotkeyStatus: () => invoke('volna:hotkey-status'),
  onHotkey: (callback) => listen('volna:hotkey', callback),
  onUpdateProgress: (callback) => listen('volna:update-progress', callback),
});

})();