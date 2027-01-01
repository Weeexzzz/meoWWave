'use strict';

window.meowModules.createLyricsGenius = function createLyricsGenius(mw) {
  async function geniusSearchCurrent() {
    const track = mw.state.current;
    if (!track) return;
    if (!mw.state.settings.geniusToken) {
      mw.toast('Укажите Genius client access token в настройках', true);
      return;
    }
    const query = track.title + ' ' + String(track.artist || '').split(',')[0];
    const result = await mw.api.geniusSearch(query);
    if (track !== mw.state.current) return;
    if (!result || !result.ok) { mw.toast((result && result.error) || 'Genius недоступен', true); return; }
    mw.state.geniusResults = (result.value || []).slice(0, 8);
    if (mw.state.fullscreenLyrics) mw.renderLyricsTools();
  }

  async function geniusOpenSong(id) {
    const track = mw.state.current;
    const result = await mw.api.geniusSong(id);
    if (!track || track !== mw.state.current) return;
    if (!result || !result.ok) { mw.toast((result && result.error) || 'Не удалось открыть песню Genius', true); return; }
    mw.state.geniusSong = result.value;
    if (result.value.lines && result.value.lines.length) {
      ++mw.lyricsRequest;
      mw.state.lyricsLoading=false;mw.state.lyricsPending=null;
      mw.state.lyrics = { source: 'genius', lines: result.value.lines, trackId: mw.state.current && mw.state.current.id };
      mw.state.lyricsTrack = mw.state.current && mw.state.current.id;
      mw.state.lyricsError = '';
    }
    if (mw.state.fullscreenOpen) mw.renderLyricsOverlay();
  }

  return { geniusSearchCurrent, geniusOpenSong };
};
