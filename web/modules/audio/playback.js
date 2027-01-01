'use strict';

window.meowModules.createAudioPlayback = function createAudioPlayback(mw) {
  async function playTrack(track, list, options) {
    if (!track) return;
    const opts = options || {};
    mw.state.spotifyFailure=null;
    if (!opts.room && mw.state.hooks.roomLocked?.()) return;
    if (mw.state.pendingPlay && !opts.force && !opts.room && String(mw.state.current?.id)===String(track.id)) return;
    const swap=mw.audio.paused && mw.replacementUrl(track);
    if (!mw.state.pendingPlay && !mw.state.crossfading && mw.state.current && String(mw.state.current.id) === String(track.id) && mw.audio.src && !mw.audio.error && !opts.force && (!swap || swap===mw.audio.src)) {
      // Даже если трек уже играет, нажатие на строку должно пересобрать
      // очередь из выбранного списка — иначе панель показывает старую очередь.
      if (Array.isArray(list) && list.length && list !== mw.state.queue) {
        mw.setQueue(track, list, opts.keepOrder);
      }
      if (mw.audio.ended) mw.audio.currentTime = 0;
      if (mw.audio.paused) {
        await mw.audio.play().catch((error) => mw.toast(error.message, true));
        mw.notifyTrack(true);
      } else if (!opts.keepPlaying) {
        mw.audio.pause();
        mw.notifyTrack(false);
      }
      return;
    }

    mw.newStatsPlay();
    const request = ++mw.playRequest;
    mw.state.pendingPlay = true;
    const button=mw.$?.('#play-button');
    button?.setAttribute('aria-busy','true');
    try {
      mw.cancelCrossfade();
      // Resolve a remote selection before replacing the local track or queue.
      const remoteSource = opts.room ? await mw.resolveAudioSource(track, true, true) : null;
      if (request !== mw.playRequest || (opts.room && !opts.room.valid())) return;
      // Stop the outgoing decoder even when resolving the next URL takes time.
      mw.audio.pause();
      if (mw.audio.src) {
        mw.audio.removeAttribute('src');
        mw.audio.load();
      }
      mw.setQueue(track, list, list === mw.state.queue || opts.keepOrder);
      mw.state.current = track;
      mw.updatePlayer(track);
      mw.syncCurrentRow(false);
      mw.setPlayingUi(false);
      mw.applyAudioSettings();
      const source = remoteSource || await mw.resolveAudioSource(track);
      if (request !== mw.playRequest) return;
      if (mw.state.audioNextReadyId===String(track.id) && mw.audioNext.src===source && !mw.audioNext.error) {
        mw.deck.active=1-mw.deck.active;
        mw.finishCrossfade();
        mw.applyAudioSettings();
      } else {
        mw.audio.src = source;
      }
      if (opts.room) {
        mw.audio.currentTime = opts.room.position();
        if (!opts.room.playing()) {
          mw.notifyTrack(false);
          return true;
        }
      }
      try {
        await mw.audio.play();
      } catch (error) {
        if (request!==mw.playRequest || error.name==='AbortError') throw error;
        const flac=source.startsWith('http://sound.localhost/') && /\.flac(?:\.m4a)?$/.test(source);
        let fallback;
        if(flac){
          const result=await mw.api.getStream({trackId:track.id,quality:'hq',playback:true,foreground:true});
          if(!result?.ok || result.preview || !result.stream?.url)throw error;
          fallback=result.stream.url;
        }else if(source===mw.replacementUrl(track)){
          fallback=await mw.resolveAudioSource(track,true);
        }else throw error;
        if (request!==mw.playRequest || (opts.room && !opts.room.valid())) return;
        mw.audio.src = fallback;
        if(opts.room)mw.audio.currentTime=opts.room.position();
        await mw.audio.play();
        if(!flac)mw.toast('Замена недоступна, включена исходная версия');
      }
      if (request!==mw.playRequest) return;
      mw.syncCurrentRow(true);
      mw.notifyTrack(true);
      mw.savePlayback();
      if (!opts.room) queueMicrotask(() => mw.state.hooks.roomChanged?.());
      mw.preloadNextTrack();
      return true;
    } catch (error) {
      if (request===mw.playRequest && !opts.room) mw.audio.removeAttribute('src');
      const aborted = error && (error.name === 'AbortError' || /interrupted by/i.test(error.message || ''));
      if (!opts.room && request === mw.playRequest && !aborted && mw.state.spotifyFailure?.id!==track.id) mw.toast(error.message || 'Не удалось включить трек', true);
    } finally {
      if (request === mw.playRequest) {
        mw.state.pendingPlay = false;
        button?.removeAttribute('aria-busy');
      }
    }
  }

  return { playTrack };
};
