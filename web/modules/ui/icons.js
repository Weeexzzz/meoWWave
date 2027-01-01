'use strict';

window.meowModules.iconPaths = {
    pencil:'<path d="m15 5 4 4M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1z"/>',
    grid: '<path fill="currentColor" stroke="none" transform="scale(1.2)" d="M2 2h7v7H2zm9 0h7v7h-7zM2 11h7v7H2zm9 0h7v7h-7z"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    forward: '<path d="m9 5 7 7-7 7"/>',
    words: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 13h7M7 17h4"/>',
    more: '<path d="M12 5v.1M12 12v.1M12 19v.1" stroke-width="3.6"/>',
    tune: '<path d="M3 6h10m5 0h3M3 12h3m5 0h10M3 18h10m5 0h3"/><circle cx="15.5" cy="6" r="2.3"/><circle cx="8.5" cy="12" r="2.3"/><circle cx="15.5" cy="18" r="2.3"/>',
    play: '<path d="M7.1 5.4c0-1 1.1-1.6 1.9-1.1l9.8 6.6c.8.5.8 1.7 0 2.2l-9.8 6.6c-.8.5-1.9-.1-1.9-1.1V5.4Z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="7.3" y="5" width="3.4" height="14" rx="1.7" fill="currentColor" stroke="none"/><rect x="13.3" y="5" width="3.4" height="14" rx="1.7" fill="currentColor" stroke="none"/>',
    prev: '<g transform="translate(24 0) scale(-1 1)" fill="currentColor" stroke="none"><rect x="17" y="5" width="2.6" height="14" rx="1.3"/><path d="M4.4 6.4Q4.4 4.25 6.25 5.4L15 10.95Q16.6 12 15 13.05L6.25 18.6Q4.4 19.75 4.4 17.6Z"/></g>',
    next: '<g fill="currentColor" stroke="none"><rect x="17" y="5" width="2.6" height="14" rx="1.3"/><path d="M4.4 6.4Q4.4 4.25 6.25 5.4L15 10.95Q16.6 12 15 13.05L6.25 18.6Q4.4 19.75 4.4 17.6Z"/></g>',
    download: '<path d="M12 4v11m0 0 4-4m-4 4-4-4M4 19h16"/>',
    heart: '<path d="M12 20.4S4.3 15.7 4.3 9.9A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.7 2.8c0 5.8-7.7 10.5-7.7 10.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    heartFill: '<path d="M12 20.4S4.3 15.7 4.3 9.9A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.7 2.8c0 5.8-7.7 10.5-7.7 10.5Z" fill="currentColor" stroke="none"/>',
    folder: '<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/>',
    more: '<circle cx="5.5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.4 4.4"/>',
    note: '<path d="M9 17.5V6.4l10-2v11.2"/><circle cx="6.8" cy="17.6" r="2.2"/><circle cx="16.8" cy="15.6" r="2.2"/>',
    logout: '<path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4M14 8l4 4-4 4M18 12H9"/>',
    shuffle: '<path d="M3.5 6.6h2.9c2.1 0 3.7 1 4.8 2.7l2.7 4c1.1 1.7 2.7 2.7 4.8 2.7H20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M3.5 17.4h2.9c2.1 0 3.7-1 4.8-2.7l2.7-4c1.1-1.7 2.7-2.7 4.8-2.7H20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M17.6 4.1 21.6 6.6l-4 2.5V4.1Z" fill="currentColor"/><path d="M17.6 14.9 21.6 17.4l-4 2.5v-5Z" fill="currentColor"/>',
    repeat: '<path d="M17 5H8.5A4.5 4.5 0 0 0 4 9.5V10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M7 19h8.5a4.5 4.5 0 0 0 4.5-4.5V14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M14.6 2.6 18 5l-3.4 2.4V2.6Z" fill="currentColor"/><path d="M9.4 16.6 6 19l3.4 2.4v-4.8Z" fill="currentColor"/>',
    repeatOne: '<path d="M17 5H8.5A4.5 4.5 0 0 0 4 9.5V10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M7 19h8.5a4.5 4.5 0 0 0 4.5-4.5V14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M14.6 2.6 18 5l-3.4 2.4V2.6Z" fill="currentColor"/><path d="M9.4 16.6 6 19l3.4 2.4v-4.8Z" fill="currentColor"/><path d="M11 11.6l1.4-1v4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    dislike: '<path d="M12 20.4S4.3 15.7 4.3 9.9A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.7 2.8c0 5.8-7.7 10.5-7.7 10.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M12.6 7.2 10.7 11l2.4 2.2-1.8 3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    like: '<path d="M12 20.4S4.3 15.7 4.3 9.9A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.7 2.8c0 5.8-7.7 10.5-7.7 10.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    volume: '<path d="M4 10v4h3l4 3.2V6.8L7 10H4Z"/><path d="M15 9.4a3.6 3.6 0 0 1 0 5.2M17.6 6.8a7.4 7.4 0 0 1 0 10.4"/>',
    mute: '<path d="M4 10v4h3l4 3.2V6.8L7 10H4Z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
    speaker: '<path d="M4 10v4h3l4 3.2V6.8L7 10H4Z"/>',
    volumeLow: '<path d="M4 10v4h3l4 3.2V6.8L7 10H4Z"/><path d="M15 9.6a3.4 3.4 0 0 1 0 4.8"/>',
    volumeHigh: '<path d="M4 10v4h3l4 3.2V6.8L7 10H4Z"/><path d="M14.6 7.2a6.6 6.6 0 0 1 0 9.6M17.6 4.5a10.4 10.4 0 0 1 0 15"/>',
    eq: '<path d="M6 4v16M12 4v16M18 4v16"/><circle cx="6" cy="9" r="2" fill="currentColor" stroke="none"/><circle cx="12" cy="15" r="2" fill="currentColor" stroke="none"/><circle cx="18" cy="10" r="2" fill="currentColor" stroke="none"/>',
    list: '<circle cx="4.6" cy="7" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.6" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.6" cy="17" r="1.3" fill="currentColor" stroke="none"/><path d="M8.5 7H20M8.5 12H20M8.5 17h8"/>',
    queue: '<path d="M4 6h12M4 10h12M4 14h7"/><path d="M19 7v8"/><circle cx="16.8" cy="16.5" r="2.2"/>',
    share: '<circle cx="6" cy="12" r="2.4"/><circle cx="17.5" cy="6" r="2.4"/><circle cx="17.5" cy="18" r="2.4"/><path d="m8.2 10.8 7.1-3.6M8.2 13.2l7.1 3.6"/>',
    bookmark: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4.2L6 20V5a1 1 0 0 1 1-1Z"/>',
    cast: '<path d="M4 7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-6"/><path d="M4 12a6 6 0 0 1 6 6M4 16a2 2 0 0 1 2 2"/><circle cx="5" cy="19" r="1" fill="currentColor" stroke="none"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.4a7.8 7.8 0 0 0 0-2.8l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-2.4-1.4L14.3 3h-4.6l-.4 2.2a7.5 7.5 0 0 0-2.4 1.4l-2.3-.9-2 3.4 2 1.5a7.8 7.8 0 0 0 0 2.8l-2 1.5 2 3.4 2.3-.9a7.5 7.5 0 0 0 2.4 1.4l.4 2.2h4.6l.4-2.2a7.5 7.5 0 0 0 2.4-1.4l2.3.9 2-3.4-2-1.5Z"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    minimize: '<path d="M5 12h14"/>',
    maximize: '<rect x="5" y="5" width="14" height="14" rx="2.4"/>',
    chevronRight: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
    chevronLeft: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    home: '<path transform="translate(0 -.5)" d="M4 11.2 12 4l8 7.2V20a1 1 0 0 1-1 1h-4.4v-5.6H9.4V21H5a1 1 0 0 1-1-1v-8.8Z"/>',
    together: '<circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
    library: '<path d="M5 4.5h3v15H5zM10.2 4.5h3v15h-3zM16.4 7.6l2.6 11-2.9.7-2.6-11z"/>',
    bell: '<path d="M6 9.5a6 6 0 0 1 12 0c0 5 1.8 5.8 1.8 5.8H4.2S6 14.5 6 9.5Z"/><path d="M10 19a2 2 0 0 0 4 0"/>',
    history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4.5V8h3.5"/><path d="M12 8v4.3l3 1.8"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.8h5V7M7 7l.9 13h8.2L17 7M10.2 10.5v6M13.8 10.5v6"/>',
    mic: '<path d="M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3Z"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    thumbsUp: '<path d="M8 10.6V20h6.9a2 2 0 0 0 2-1.7l1.1-6A2 2 0 0 0 16 10h-3.2l.9-4.1A1.8 1.8 0 0 0 12 3.9l-4 6.7Z" fill="currentColor" stroke="none"/><rect x="4.1" y="10.6" width="3" height="9.4" rx="1.4" fill="currentColor" stroke="none"/>',
    thumbsDown: '<path d="M8 13.4V4h6.9a2 2 0 0 1 2 1.7l1.1 6a2 2 0 0 1-2 2.3h-3.2l.9 4.1a1.8 1.8 0 0 1-1.7 2l-4-6.7Z" fill="currentColor" stroke="none"/><rect x="4.1" y="4" width="3" height="9.4" rx="1.4" fill="currentColor" stroke="none"/>',
  };

window.meowModules.createUiIcons = function createUiIcons(mw) {
  function toast(message, isError) {
    if(message)window.mwNotify?.(isError?'⚠️':'ℹ️',String(message),'','info');
  }

  function volumeIcon(level) {
    const value = Math.min(100, Math.max(0, Math.round(Number(level) || 0)));
    const waves = value <= 0 ? 0 : value < 35 ? 1 : value < 70 ? 2 : 3;
    const wavePaths = ['M15 9.4a3.6 3.6 0 0 1 0 5.2', 'M17.6 6.8a7.4 7.4 0 0 1 0 10.4', 'M19.6 4.6a11 11 0 0 1 0 14.8'];
    const body = value <= 0
      ? '<path d="M4 10v4h3l4 3.2V6.8L7 10H4Z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>'
      : '<path d="M4 10v4h3l4 3.2V6.8L7 10H4Z"/>' +
        wavePaths.map((d, index) =>
          '<path class="volume-wave' + (index < waves ? ' is-on' : '') + '" style="--wave-i:' + index + '" d="' + d + '"/>').join('');
    return '<svg class="volume-icon" data-icon="' + (value <= 0 ? 'mute' : 'wave' + waves) + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }

  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (mw.ICON_PATHS[name] || mw.ICON_PATHS.note) + '</svg>';
  }

  function hydrateIcons(root) {
    mw.$$('svg[data-icon]', root || document).forEach((node) => {
      const name = node.getAttribute('data-icon');
      if (!mw.ICON_PATHS[name]) return;
      node.setAttribute('viewBox', '0 0 24 24');
      node.setAttribute('fill', 'none');
      node.setAttribute('stroke', 'currentColor');
      node.setAttribute('stroke-width', node.getAttribute('data-stroke') || '2');
      node.setAttribute('stroke-linecap', 'round');
      node.setAttribute('stroke-linejoin', 'round');
      node.innerHTML = mw.ICON_PATHS[name];
    });
  }

  function initials(name) {
    const parts = String(name || 'В').trim().split(/\s+/).filter(Boolean);
    return (parts[0] || 'В').slice(0, 1).toUpperCase();
  }

  return { toast, volumeIcon, icon, hydrateIcons };
};
