'use strict';

window.meowModules.createApiLibrary = function createApiLibrary(mw) {
  let likesRequest, downloadsRevision=0;
  function loadLikes() {
    const {state}=mw;
    if (!state.authed && !state.guest) return Promise.resolve();
    if (likesRequest && likesRequest.owner===state.user && state.loadingLikes) return likesRequest.promise;
    state.likesVisible=100;
    if (!state.authed) {
      likesRequest=null;
      state.loadingLikes=false;
      if(state.view==='home') state.hooks.refreshMixes();
      if(state.view==='likes') mw.renderLikes();
      return Promise.resolve();
    }
    const job=likesRequest={owner:state.user};
    state.loadingLikes=true;
    const valid=()=>likesRequest===job && job.owner===state.user && state.authed;
    job.promise=Promise.resolve().then(()=>mw.api.getLikes()).then(result=>{
      if(!valid())return;
      if(!result?.ok || !Array.isArray(result.tracks))throw Error(result?.error||'Не удалось загрузить любимые треки');
      state.likes=result.tracks;
      if(Array.isArray(result.blocked))state.remoteBans=new Set(result.blocked);
      mw.syncServerLikes(result.tracks);
    }).catch(error=>{
      if(valid())mw.toast(error?.message||'Не удалось загрузить любимые треки',true);
    }).finally(()=>{
      if(likesRequest!==job)return;
      const active=valid();
      likesRequest=null;
      state.loadingLikes=false;
      if(!active)return;
      state.hooks.refineWave();
      if(state.view==='home')state.hooks.refreshMixes();
      if(['likes','dislikes','library'].includes(state.view))mw.renderCurrentView();
      if(state.current)mw.updatePlayer(state.current);
    });
    if(state.view==='likes')mw.renderLikes();
    return job.promise;
  }

  async function performSearch(query) {
    clearTimeout(mw.state.searchTimer);
    const request = ++mw.searchSequence;
    mw.state.hooks.resetResults();
    const owner=mw.state.user;
    mw.state.searchQuery = query;
    mw.state.searchExtra = null;
    mw.state.searchError = '';
    mw.state.view = 'search';
    mw.setActiveNav('search');
    if (!query.trim()) {
      mw.state.searchResults = [];
      mw.state.loadingSearch = false;
      mw.renderSearch();
      return;
    }
    mw.state.loadingSearch = true;
    mw.renderSearch();
    try {
      const spotify=mw.state.spotifySearch && mw.state.spotifyReady;
      const result = await (spotify ? mw.api.spotifySearch(query) : mw.api.searchFull(query));
      if (request !== mw.searchSequence || owner !== mw.state.user || query !== mw.state.searchQuery) return;
      if(spotify && !mw.state.spotifyReady)throw Error('Для поиска подключите Spotify');
      if (!result?.ok) throw Error(result?.error || 'Ошибка поиска');
      mw.state.searchExtra = result.value;
      mw.state.searchResults = result.value?.tracks || [];
      mw.state.hooks.rememberQuery(query);
    } catch (error) {
      if (request !== mw.searchSequence || owner !== mw.state.user || query !== mw.state.searchQuery) return;
      mw.state.searchResults = [];
      mw.state.searchError=error?.message || 'Ошибка поиска';
    }
    mw.state.loadingSearch = false;
    if (mw.state.view === 'search') mw.renderCurrentView();
  }

  async function refreshDownloads() {
    const revision=++downloadsRevision,owner=mw.state.user;
    try {
      const result = await mw.api.getDownloads();
      if(revision!==downloadsRevision || owner!==mw.state.user)return;
      if(!Array.isArray(result?.items))throw Error(result?.error||'Не удалось обновить загрузки');
      mw.state.downloads = result.items || [];
      mw.state.downloadsFolder = result.folder || '';
      if (mw.state.view === 'downloads') mw.renderDownloads();
      if (mw.state.view === 'settings') mw.renderSettings();
    } catch (error) {
      if(revision===downloadsRevision && owner===mw.state.user && mw.state.view==='downloads')mw.toast(error?.message||'Не удалось обновить загрузки',true);
    }
  }

  return { loadLikes, performSearch, refreshDownloads };
};
