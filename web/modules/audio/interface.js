'use strict';

window.meowModules.createAudioInterface = function createAudioInterface(mw) {
  function playUiSound(isToggle) {
    if (isToggle === 'reward' ? !mw.state.settings.uiSounds : !mw.state.settings.buttonSounds) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!mw.uiAudioCtx) mw.uiAudioCtx = new Ctx();
      if (mw.uiAudioCtx.state === 'suspended') mw.uiAudioCtx.resume().catch(() => {});
      const now = mw.uiAudioCtx.currentTime;
      if (isToggle === 'reward') {
        // Bright attack followed by a softer, short shimmer on the UI bus.
        const ctx = mw.uiAudioCtx;
        for (const [delay,from,to,peak,length] of [[0,460,940,.065,.24],[.085,890,1540,.037,.42],[.093,1850,3090,.009,.29]]) {
          const start=now+delay, tone=ctx.createOscillator(), envelope=ctx.createGain();
          tone.frequency.setValueAtTime(from,start);
          tone.frequency.exponentialRampToValueAtTime(to,start+.054);
          envelope.gain.setValueAtTime(.0001,start);
          envelope.gain.exponentialRampToValueAtTime(peak,start+.008);
          envelope.gain.exponentialRampToValueAtTime(.0001,start+length);
          tone.connect(envelope).connect(ctx.destination);
          tone.onended=()=>{tone.disconnect();envelope.disconnect()};
          tone.start(start);
          tone.stop(start+length+.01);
        }
        return;
      }
      const osc = mw.uiAudioCtx.createOscillator();
      const gain = mw.uiAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isToggle ? 255 : 210, now);
      osc.frequency.exponentialRampToValueAtTime(isToggle ? 132 : 100, now + 0.055);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.048, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(gain);
      gain.connect(mw.uiAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } catch (_) {}
  }

  return { playUiSound };
};
