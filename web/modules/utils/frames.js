'use strict';

// Only visual loops share this clock. Audio scheduling and user input stay independent.
window.meowFrames = (() => {
  const pending = new Map();
  let ticket = 0, raf = 0, timer = 0, memoryTimer = 0;
  let tray = false, focused = document.hasFocus(), mode = '';
  // A no-activate floating player can remain visible without ever taking focus.
  const floating = !!document.getElementById('mini');
  const idleStep = 1000 / 10;
  let drawing = false, wakeAt = Infinity, nextIdle = 0;
  // Quantize looping CSS effects without pausing playback-controlled animations.
  const stepped = new Set();
  function syncMotion(animations) {
    for (const effect of stepped) {
      if (mode !== 'idle' || !effect.target?.isConnected) {
        effect.updateTiming({easing:'linear'});
        stepped.delete(effect);
      }
    }
    if (mode !== 'idle') return;
    for (const animation of animations) {
      if (!(animation instanceof CSSAnimation)) continue;
      const effect = animation.effect;
      const {iterations,duration,easing} = effect.getTiming();
      if (iterations === Infinity && duration > 0 && easing === 'linear') {
        effect.updateTiming({easing:'steps('+Math.ceil(duration/idleStep)+',end)'});
        stepped.add(effect);
      }
    }
  }
  document.addEventListener('animationstart',e=>{
    if(mode==='idle')syncMotion(e.target.getAnimations());
  });
  function schedule() {
    if (drawing || raf || !pending.size || mode === 'hidden') return;
    let earliest = Infinity;
    for (const entry of pending.values()) earliest = Math.min(earliest, entry.at);
    const target = mode === 'idle' ? Math.max(nextIdle, earliest) : earliest;
    if (timer && target >= wakeAt) return;
    clearTimeout(timer);
    timer = 0;
    wakeAt = target;
    const wait = target - performance.now();
    if (wait > 20) {
      timer = setTimeout(() => { timer = 0; schedule(); }, wait - 16);
    } else raf = requestAnimationFrame(draw);
  }
  function draw(now) {
    raf = 0;
    if (mode === 'hidden') return;
    if (mode === 'idle') {
      if (now + .5 < nextIdle) { schedule(); return; }
      // Use the previous deadline to avoid drift on high refresh rate displays.
      nextIdle = (now - nextIdle < idleStep ? nextIdle : now) + idleStep;
    }
    drawing = true;
    const until = ticket;
    for (const [id, {callback, at}] of pending) {
      if (id > until) break;
      if (now + 0.35 < at) continue;
      pending.delete(id);
      try { callback(now); } catch (error) { console.error(error); }
    }
    drawing = false;
    schedule();
  }
  function request(callback, at = 0) {
    const id = ++ticket;
    pending.set(id, {callback, at});
    schedule();
    return id;
  }
  function cancel(id) {
    if(!pending.delete(id)||pending.size||drawing)return;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    raf=timer=0;
    wakeAt=Infinity;
  }
  // Accumulate deadlines, not late frame timestamps (e.g. 60 fps on 144 Hz).
  function nextFrame(now,previous,interval){
    if(mode==='idle' && interval<=idleStep)return nextIdle;
    return (previous>0 && previous<=now+.5 && now-previous<interval ? previous : now)+interval;
  }
  function sync() {
    const next = tray || document.hidden ? 'hidden' : focused || floating ? 'active' : 'idle';
    if (mode === next) return;
    const wasHidden = mode === 'hidden';
    mode = next;
    document.documentElement.dataset.windowActivity = mode;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    raf = timer = nextIdle = 0;
    syncMotion(mode === 'idle' ? document.getAnimations() : []);
    window.dispatchEvent(new CustomEvent('meow:activity',{detail:mode}));
    schedule();
    const video = document.querySelector('#wallpaper .wallpaper-video');
    const settings = window.__volnaApp?.state.settings;
    if (video) {
      if (mode === 'hidden' || settings?.lowSpecMode) video.pause();
      else video.play().catch(() => {});
    }
    clearTimeout(memoryTimer);
    const trim = low => window.volna?.memorySaver?.(low).catch(() => {});
    if (mode !== 'active') memoryTimer = setTimeout(() => trim(true), mode==='hidden'?1500:5000);
    else if (wasHidden || settings) trim(Boolean(settings?.gameMode));
  }
  window.addEventListener('focus', () => { focused = true; tray = false; sync(); });
  window.addEventListener('blur', () => { focused = false; sync(); });
  document.addEventListener('visibilitychange', () => { focused = document.hasFocus(); sync(); });
  const listen = document.getElementById('mini') ? undefined : window.__TAURI__?.event?.listen;
  listen?.('volna:tray-hidden', () => { tray = true; sync(); });
  listen?.('volna:tray-shown', () => { tray = false; focused = document.hasFocus(); sync(); });
  sync();
  return { request, cancel, nextFrame, get visible() { return mode !== 'hidden'; }, get active() { return mode === 'active'; } };
})();
