'use strict';

window.meowModules.createUiComponents = function createUiComponents(mw) {
  function settingLabel(key, value) {
    return mw.state.hooks.settingLabel ? mw.state.hooks.settingLabel(key, value) : String(value);
  }

  function head(eyebrow, title, subtitle, actions) {
    return '<div class="section-head"><div><div class="eyebrow">' + mw.escapeHtml(eyebrow) + '</div>' +
      '<h1 class="page-title">' + mw.escapeHtml(title) + '</h1>' +
      (subtitle ? '<p class="page-subtitle">' + mw.escapeHtml(subtitle) + '</p>' : '') +
      '</div>' + (actions ? '<div class="action-row" style="margin-top:0">' + actions + '</div>' : '') + '</div>';
  }

  function panel(title, body, wide, category) {
    return '<section class="panel' + (wide ? ' panel-wide' : '') + '" data-category="' + mw.escapeAttr(category || 'system') + '">' +
      '<h2 class="panel-title">' + mw.escapeHtml(title) + '</h2>' + body + '</section>';
  }

  function rows(tracks, listName, showColumns = false) {
    if (!tracks || !tracks.length) return mw.emptyState({ icon: mw.icon('note'), title: 'Пока пусто', text: 'Здесь появятся треки.' });
    return '<div class="track-list' + (showColumns ? ' detailed-tracks' : '') + '">' +
      (showColumns ? mw.trackTableHeading() : '') + tracks.slice(0, mw.state.catalogVisible || 300).map((track, index) => mw.trackRow(track, index, listName)).join('') + '</div>' +
      (tracks.length > (mw.state.catalogVisible || 300) ? '<button class="small-button" data-more-catalog>Показать ещё</button>' : '');
  }

  return { settingLabel, head, panel, rows };
};
