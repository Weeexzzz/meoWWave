'use strict';

window.meowModules.createAudioQueue = function createAudioQueue(mw) {
  function setQueue(track, list, keepOrder) {
    if (list === mw.state.openMix?.tracks) keepOrder = true;
    if (list !== mw.state.queue) mw.state.waveQueue = list === mw.state.myWave;
    const source = Array.isArray(list) ? list.filter(item=>item?.id && (!mw.state.settings.hideExplicit || !item.explicit || String(item.id)===String(track.id))) : [];
    mw.state.queueSource = source.slice();
    let ordered = source.slice();
    if (mw.state.settings.hideAiMusic) ordered = ordered.filter(t=>String(t.id)===String(track.id) || !mw.state.hooks.isAi(t));
    if (!keepOrder && mw.state.settings.shuffle && ordered.length > 2) {
      for (let i = ordered.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = ordered[i];
        ordered[i] = ordered[j];
        ordered[j] = temp;
      }
    }
    const index = ordered.findIndex((item) => String(item.id) === String(track.id));
    mw.state.queue = ordered;
    mw.state.queueIndex = index >= 0 ? index : 0;
    if (!ordered.length) {
      mw.state.queue = [track];
      mw.state.queueSource = [track];
      mw.state.queueIndex = 0;
    }
    // Сохраняем уже полученные потоки для треков, которые остались в новой очереди:
    // это убирает повторный запрос и щелчок при кроссфейде.
    const allowed = new Set(mw.state.queue.map((item) => String(item.id)));
    for (const key of Array.from(mw.state.preloadedMap.keys())) {
      if (!allowed.has(key)) mw.state.preloadedMap.delete(key);
    }
    if (mw.state.preloaded && !allowed.has(String(mw.state.preloaded.id))) mw.state.preloaded = null;
  }

  function key() {
    const owner = window.mwAccount?.user?.id;
    return owner ? 'meoWWave:music:' + owner + ':yandex:playback' : 'volna:playback';
  }

  function migratePlayback() {
    const target = key();
    if (target === 'volna:playback') return;
    const prefix = 'meoWWave:music:';
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(prefix)) continue;
      const parts = name.slice(prefix.length).split(':');
      if ((parts.length === 2 && parts[1] === 'active') ||
          (parts.length === 4 && ['library','playback'].includes(parts[3]))) {
        localStorage.removeItem(name);
      }
    }
    const legacy = localStorage.getItem('volna:playback');
    if (!legacy) return;
    if (!localStorage.getItem(target)) {
      const current = JSON.parse(legacy)?.current;
      if (current && (!current.source || ['yandex','audius','spotify','local','jamendo'].includes(current.source))) {
        localStorage.setItem(target, legacy);
      }
    }
    localStorage.removeItem('volna:playback');
  }
  let pending;
  function savePlayback() {
    if (!mw.state.current || (window.mwAccount && !window.mwAccount.user)) return;
    const wave=mw.state.waveQueue&&!mw.state.waveSeed;
    const snapshot={
        current: mw.state.current,
        waveQueue: mw.state.waveQueue,
        waveSeed: mw.state.waveQueue ? mw.state.waveSeed : null,
        waveFormat: 3,
        queue: wave?[mw.state.current]:mw.state.queue,
        queueSource: wave?undefined:mw.state.queueSource,
        queueIndex: wave?0:mw.state.queueIndex,
        position: pending?.track===mw.state.current && !mw.audio.currentTime ? pending.position : Math.round(mw.audio.currentTime * 1000),
        savedAt: Date.now(),
    };
    try {localStorage.setItem(key(), JSON.stringify(snapshot))}
    catch {
      try {localStorage.setItem(key(),JSON.stringify({...snapshot,queue:[snapshot.current],queueSource:undefined,queueIndex:0}))} catch {return}
    }
    window.mwAccount?.remember?.();
  }

  async function restorePlayback() {
    let saved = null;
    try { migratePlayback(); } catch (_) {}
    try { saved = JSON.parse(localStorage.getItem(key()) || 'null'); } catch (_) {}
    if(!mw.state.spotifyReady&&/^sp_/.test(saved?.current?.id))return;
    if (mw.state.current || !saved?.current?.id) return;
    if(!Array.isArray(saved.queue)||!saved.queue.length)saved.queue=[saved.current];
    if(mw.state.settings.hideExplicit){
      saved.queue=saved.queue.filter(t=>!t?.explicit);
      if(Array.isArray(saved.queueSource))saved.queueSource=saved.queueSource.filter(t=>!t?.explicit);
      if(saved.current.explicit){
        if(!saved.queue.length)return;
        saved.current=saved.queue[0];saved.position=0;saved.queueIndex=0;
      }
    }
    mw.state.waveQueue = !!saved.waveQueue;
    mw.state.waveSeed = saved.waveSeed || null;
    mw.state.queue = saved.queue.filter((track) => track && track.id);
    if (mw.state.waveSeed) mw.state.myWave=mw.state.queue.slice();
    mw.state.queueSource = Array.isArray(saved.queueSource) ? saved.queueSource.filter(t=>t?.id) : mw.state.queue.slice();
    mw.state.queueIndex = Math.min(Math.max(0, Number(saved.queueIndex) || 0), mw.state.queue.length - 1);
    mw.state.current = saved.current;
    if(mw.state.queue[mw.state.queueIndex]?.id!==saved.current.id){
      const index=mw.state.queue.findIndex(t=>t.id===saved.current.id);
      if(index<0)mw.state.queue.unshift(saved.current);
      mw.state.queueIndex=Math.max(0,index);
    }
    // Keep playback position, but replace the previous session’s wave tail.
    if(mw.state.waveQueue && !mw.state.waveSeed){
      mw.state.resumeWaveTrack=mw.state.current;
      const next=mw.state.myWave.filter(t=>String(t.id)!==String(mw.state.current.id));
      mw.state.queue=[mw.state.current,...next];
      mw.state.queueSource=mw.state.queue.slice();
      mw.state.queueIndex=0;
    }
    mw.updatePlayer(mw.state.current);
    mw.syncCurrentRow(false);
    if (mw.coverThemeMode(mw.state.settings.coverTheme) !== 'off' && mw.state.hooks.coverPalette) mw.state.hooks.coverPalette(mw.state.current);
    const position = Math.max(0, Number(saved.position) || 0);
    const restoring=mw.playRequest;
    pending={track:mw.state.current,position};
    try {
      const source=await mw.resolveAudioSource(mw.state.current);
      if(restoring!==mw.playRequest)return;
      mw.audio.src = source;
      await new Promise((resolve) => {
        if (mw.audio.readyState >= 1) return resolve();
        mw.audio.addEventListener('loadedmetadata', resolve, { once: true });
        setTimeout(resolve, 4000);
      });
      if(restoring!==mw.playRequest)return;
      if (position > 0 && mw.audio.duration) mw.audio.currentTime = Math.min(position / 1000,mw.audio.duration);
      mw.applyAudioSettings();
      pending=null;
      if (mw.state.settings.autostart && restoring===mw.playRequest) {
        await mw.audio.play();
        mw.notifyTrack(true);
      }
    } catch (_) {}
  }

  return { setQueue, savePlayback, restorePlayback };
};
