'use strict';
// This runs before the splash markup, while the account is still being verified.
(() => {
  const root = document.documentElement;
  const key = 'mw:launch-style';
  let last;
  function paint(s) {
    root.dataset.uiTheme = s.uiTheme === 'md3e' ? 'md3e' : 'liquid-glass';
    const accent = s.themeColors?.accent || s.accent;
    if (typeof accent === 'string' && /^#[0-9a-f]{6}$/i.test(accent)) {
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--accent-rgb', accent.slice(1).match(/../g).map(hex => parseInt(hex,16)).join(','));
    }
    const winter = s.winterMode !== 'off' && (s.winterMode === 'on' ||
      s.themePreset === 'newyear' || [11,0,1].includes(new Date().getMonth()));
    document.body.classList.toggle('season-intro', winter && s.winterIntro !== false);
    document.body.classList.remove('waiting-for-style');
  }
  window.rememberLaunchStyle = ({uiTheme,winterMode,winterIntro,themePreset},accent) => {
    const next = JSON.stringify({uiTheme,winterMode,winterIntro,themePreset,accent});
    if (last !== next) {
      last = next;
      try { localStorage.setItem(key,next); } catch {}
    }
  };
  try { last = localStorage.getItem(key); if (last) paint(JSON.parse(last)); } catch {}
  window.launchPreferences = (async () => {
    try {
      return await window.__TAURI__.core.invoke('dispatch',{channel:'volna:get-settings',payload:null});
    } catch { return null; }
  })();
  if (document.body.classList.contains('waiting-for-style')) {
    window.launchPreferences.then(settings => {
      if (document.body.classList.contains('waiting-for-style')) paint(settings || {});
    });
  }
})();
