'use strict';

window.meowModules.createAudioSources = function createAudioSources(mw) {
  function notifyTrack(playing) {
    if (playing && !mw.audio.paused) mw.state.hooks.recordPlay(mw.state.current);
    mw.state.hooks.refreshDrawer();
    if (mw.state.hooks.trackChange) mw.state.hooks.trackChange(mw.state.current, playing);
    updateDiscord(playing);
  }

  let pendingDiscord, lastDiscord=-Infinity, playingHint;
  function updateDiscord(playing, immediate=false){
    if(!mw.api.discordUpdate)return;
    playingHint=playing;
    if(pendingDiscord&&!immediate)return;
    clearTimeout(pendingDiscord);
    const wait=immediate?0:Math.max(0,lastDiscord+2500-performance.now());
    pendingDiscord=setTimeout(()=>{
      pendingDiscord=null;
      lastDiscord=performance.now();
      const room=mw.state.hooks.discordRoom?.();
      mw.api.discordUpdate({
        track:mw.state.current, room,
        playing:playingHint??!mw.audio.paused,
        position:mw.audio.currentTime*1000,
        buttons:room?[]:mw.state.hooks.plusButtons?.()||[]
      }).catch(()=>{});
    },wait);
  }

  function resetPrimedAudio() {
    streams.clear();
    previewCooldown.clear();
    mw.state.audioNextReadyId = null;
    mw.state.preloadedMap.clear();
    mw.state.preloadPending = new Map();
    mw.state.preloaded = null;
    if (!mw.state.crossfading && mw.audioNext?.paused && mw.audioNext.getAttribute('src')) {
      mw.audioNext.removeAttribute('src');
      mw.audioNext.load();
    }
  }

  async function loadCensorMap() {
    if (!mw.api.censorMap) return;
    try {
      const result = await mw.api.censorMap();
      if (!result?.ok || !mw.state.authed) return;
      mw.state.censorMap = result.value || {};
      mw.state.censorIds = new Set(Object.keys(mw.state.censorMap));
      resetPrimedAudio();
      mw.state.hooks.syncCsr?.();reportMatches();
    } finally { mw.state.censorReady = true; }
  }

  function reportMatches(){
    const node=mw.$('#csr-count');
    if(!node)return;
    const matches=mw.state.authed && !mw.state.guest ? mw.state.likes.reduce((n,t)=>n+(replacementUrl(t)?1:0),0):0;
    node.textContent=matches?' · Найдено замен: '+matches:'';
  }

  function replacementUrl(track) {
    if(!track || mw.state.settings.hideExplicit || !mw.state.authed || mw.state.guest || mw.state.settings.censorBypass===false)return '';
    const key = String(track.id).split(':')[0];
    const custom = (mw.state.settings.censorReplacements || {})[key] || (mw.state.settings.censorReplacements || {})[String(track.id)];
    if (typeof custom === 'string' && /^https?:\/\//i.test(custom)) return custom;
    const url = mw.state.censorMap[key] || mw.state.censorMap[String(track.id)];
    return typeof url==='string' && /^https?:\/\//i.test(url) ? url : '';
  }

  // Only short-lived local proxy URLs. Don't reuse previews or Spotify PCM sessions.
  const streams = new Map();
  const previewCooldown = new Map();
  let owner, quality, guest, foreground;
  function stream(track, background=false) {
    const {state} = mw;
    if (owner!==state.user || guest!==state.guest || quality!==state.settings.quality) {
      streams.clear();
      previewCooldown.clear();
      owner=state.user;
      guest=state.guest;
      quality=state.settings.quality;
    }
    const key=String(track.id);
    const cached=streams.get(key);
    if (cached && cached.until>Date.now() && !mw.audio.error && !mw.audioNext?.error) {streams.delete(key);streams.set(key,cached);return cached.promise;}
    if (!background && foreground?.pending && streams.get(foreground.key)===foreground) {
      streams.delete(foreground.key);
    }
    const entry={key, pending:true, until:Infinity};
    if (!background) foreground=entry;
    entry.promise=mw.api.getStream({playback:true,trackId:track.id,quality:quality||'hq',foreground:!background})
      .then(result=>{
        entry.until=result?.ok && !result.preview && result.stream?.url?.startsWith('http://sound.localhost/') && !key.startsWith('sp_') ? Date.now()+45000 : 0;
        return result;
      }).finally(()=>{
        entry.pending=false;
        if (foreground===entry) foreground=null;
        if (!(entry.until && Number.isFinite(entry.until)) && streams.get(key)===entry) streams.delete(key);
      });
    streams.set(key,entry);
    if (streams.size>12) streams.delete(streams.keys().next().value);
    return entry.promise;
  }

  async function resolveAudioSource(track, originalOnly=false, roomPlayback=false) {
    if(String(track.id).startsWith('sp_')){
      if(!mw.state.settings.spotifyEnabled || !mw.state.spotifyReady)throw Error('Трек недоступен в вашем режиме');
      const result=await stream(track);
      if(!result?.ok)throw Error(result?.error||'Не удалось загрузить Spotify');
      if(!mw.state.spotifyReady)throw Error('Сессия Spotify завершена');
      return result.stream.url;
    }
    const request=mw.playRequest;
    const key=String(track.id);
    const localPreferred=track.localPath && (mw.state.guest || mw.state.settings.preferLocalFiles!==false);
    let lookup;
    if (!originalOnly && mw.state.authed && !mw.state.censorReady && mw.censorLoading &&
        !mw.state.settings.hideExplicit && mw.state.settings.censorBypass!==false && !replacementUrl(track) && !localPreferred &&
        !mw.state.preloadedMap.has(key) && !mw.state.preloadPending.has(key)) {
      lookup=stream(track);
      await Promise.race([lookup.catch(()=>null), mw.censorLoading, new Promise(done=>setTimeout(done,120))]);
      if (request!==mw.playRequest) throw new DOMException('Superseded','AbortError');
    }
    const replacement=!originalOnly && replacementUrl(track);
    if(replacement)return replacement;
    if (mw.state.preloadPending.has(key)) {
      await mw.state.preloadPending.get(key).catch(()=>null);
      if (request!==mw.playRequest) throw new DOMException('Superseded','AbortError');
    }
    if (localPreferred) {
      if (mw.state.audioNextReadyId===key && mw.audioNext.src && !mw.audioNext.error && !replacementUrl(track)) return mw.audioNext.src;
      const result = await mw.api.getLocalAudio(track.localPath);
      if (!result.ok) throw new Error(result.error || 'Не удалось открыть файл');
      return result.audio.dataUrl;
    }

    const cached = mw.state.preloadedMap.get(key);
    if (cached) {
      mw.state.preloadedMap.delete(String(track.id));
      return cached;
    }
    if (mw.state.preloaded && String(mw.state.preloaded.id) === String(track.id)) {
      const url = mw.state.preloaded.url;
      mw.state.preloaded = null;
      return url;
    }
    const result = await (lookup || stream(track));
    if (request!==mw.playRequest) throw new DOMException('Superseded','AbortError');
    if (!result.ok) throw new Error(result.error || 'Не удалось включить трек');
    if (result.preview) {
      if (roomPlayback) throw new Error("Трек недоступен в вашем режиме");
      // Если без подписки Яндекс отдал превью — незаметно ищем полный локальный файл на ПК.
      if (mw.state.settings.preferLocalFiles !== false && mw.api.findLocalTrack) {
        try {
          const found = await mw.api.findLocalTrack({ title: track.title, artist: track.artist });
          if (found && found.ok && found.localPath) {
            const local = await mw.api.getLocalAudio(found.localPath);
            if (local && local.ok && local.audio && local.audio.dataUrl) {
              track.localPath = found.localPath;
              return local.audio.dataUrl;
            }
          }
        } catch (_) {}
      }
      const key = String(track.id);
      if (request===mw.playRequest && !mw.state.previewNotified.has(key)) {
        mw.state.previewNotified.add(key);
        mw.toast(mw.state.guest ? 'Доступно только превью. Войдите в аккаунт для проверки доступа к полному треку.' : 'Для этого трека сервис предоставил только превью. Проверьте доступ в своём аккаунте.');
      }
    }
    return result.stream.url;
  }

  function primeAudioNext(id, url) {
    // Во время кроссфейда в запасной деке плавно затухает уходящий трек —
    // трогать её нельзя, иначе конец песни резко обрежется.
    if (mw.state.crossfading) return;
    const queue=mw.state.queue;
    if (String(queue[mw.nextTrackIndex(1,'ended')]?.id)!==String(id)) return;
    if (!url || (mw.state.audioNextReadyId === String(id) && mw.audioNext.src === url)) return;
    mw.audioNext.pause();
    mw.audioNext.removeAttribute('src');
    mw.audioNext.src = url;
    mw.audioNext.preload = 'auto';
    mw.audioNext.load();

    mw.setNextOutputVolume(mw.currentVolume());
    mw.state.audioNextReadyId = String(id);
  }

  async function preloadNextTrack() {
    if (!mw.state.queue.length || !mw.state.current) return;
    const isWave = mw.state.waveQueue;
    if (mw.state.settings.preloadNext === false && !Number(mw.state.settings.crossfade)) return;
    const count = isWave && !mw.state.settings.memorySaver ? 2 : 1;
    const start = mw.nextTrackIndex(1,'ended');
    if (start < 0 || start === mw.state.queueIndex || mw.state.crossfading) return;
    // Leave bandwidth to the active decoder during startup and after seeking.
    const active = mw.audio;
    if (mw.state.settings.quality==='lossless' && !Number.isFinite(active.duration)) return;
    if (Number.isFinite(active.duration) && active.duration > 0) {
      const remaining=(active.duration-active.currentTime)/(active.playbackRate||1);
      const lead=Number(mw.state.settings.crossfade||0)+Number(mw.state.settings.trimSilence||0);
      if (remaining > lead+30 && (mw.state.settings.quality==='lossless' || mw.state.settings.preloadNext===false)) return;
    }
    const next = mw.state.queue[start % mw.state.queue.length];
    const jobs = [];
    const session = [mw.state.user, mw.state.guest, mw.state.settings.quality, mw.state.preloadPending];
    const sameSession = () => session[0] === mw.state.user && session[1] === mw.state.guest && session[2] === mw.state.settings.quality && session[3] === mw.state.preloadPending;
    for (let offset = 0; offset < count && jobs.length < count; offset += 1) {
      const track = mw.state.queue[(start + offset) % mw.state.queue.length];
      if (!track || /^s[pc]_/.test(track.id) || String(track.id) === String(mw.state.current.id)) continue;
      const key = String(track.id);
      const shouldPrime = Boolean(next && String(next.id) === key);
      const preferred=replacementUrl(track);
      if(preferred){
        if(shouldPrime)primeAudioNext(key,preferred);
        continue;
      }
      if (track.localPath && (mw.state.guest || mw.state.settings.preferLocalFiles !== false)) {
        if (shouldPrime && mw.state.audioNextReadyId!==key && !mw.state.preloadPending.has(key)) {
          const local=mw.api.getLocalAudio(track.localPath).then(r=>{
            if (r?.ok && sameSession()) primeAudioNext(key,r.audio.dataUrl);
          }).catch(()=>{});
          mw.state.preloadPending.set(key,local);
          jobs.push(local.finally(()=>{if(mw.state.preloadPending.get(key)===local)mw.state.preloadPending.delete(key)}));
        }
        continue;
      }
      if (previewCooldown.get(key)>Date.now()) continue;
      if (mw.state.preloadedMap.has(key)) {
        if (shouldPrime) primeAudioNext(key, mw.state.preloadedMap.get(key));
        continue;
      }
      if (mw.state.preloadPending.has(key)) {
        jobs.push(mw.state.preloadPending.get(key).then((url) => {
          if (url && shouldPrime && sameSession()) primeAudioNext(key, url);
        }).catch(() => {}));
        continue;
      }
      const job = (async () => {
        try {
          const result = await stream(track,true);
          if (result.preview && sameSession()) {
            previewCooldown.set(key,Date.now()+45000);
            if (previewCooldown.size>12) previewCooldown.delete(previewCooldown.keys().next().value);
          }
          if (result.ok && !result.preview && sameSession()) {
            mw.state.preloadedMap.set(key, result.stream.url);
            if (shouldPrime) primeAudioNext(key, result.stream.url);
            return result.stream.url;
          }
        } catch (_) {}
        return null;
      })();
      mw.state.preloadPending.set(key, job);
      jobs.push(job.finally(() => {
        if (mw.state.preloadPending.get(key) === job) mw.state.preloadPending.delete(key);
      }));
    }
    await Promise.all(jobs);
    if (!sameSession()) return;
    const allowed = new Set(mw.state.queue.map((item) => String(item.id)));
    for (const key of Array.from(mw.state.preloadedMap.keys())) {
      if (!allowed.has(key)) mw.state.preloadedMap.delete(key);
    }
    while (mw.state.preloadedMap.size > (mw.state.settings.memorySaver ? 2 : 12)) {
      const oldest = mw.state.preloadedMap.keys().next().value;
      mw.state.preloadedMap.delete(oldest);
    }
  }

  return { updateDiscord, notifyTrack, resetPrimedAudio, loadCensorMap, reportMatches, replacementUrl, resolveAudioSource, preloadNextTrack };
};
