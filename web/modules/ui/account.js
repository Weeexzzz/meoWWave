'use strict';

window.meowModules.createUiAccount = function createUiAccount(mw) {
  function accountInitials(name) {
    return String(name || '').trim().split(/\s+/).slice(0, 2)
      .map((part) => part.charAt(0)).join('').toUpperCase() || 'В';
  }

  function openAccountModal() {
    mw.closeSelectMenu();
    if(mw.state.view!=='profile')return mw.switchView('profile');
    const host=mw.view;
    if (!host) return;
    const prefs=mw.state.hooks.localProfile();
    const user = mw.state.user;
    const authed = Boolean(mw.state.authed && user);
    const guest = Boolean(mw.state.guest);
    const name = authed
      ? mw.escapeHtml(prefs.name || user.name) + (user.plus ? '<span class="plus-badge">PLUS</span>' : '')
      : mw.escapeHtml(prefs.name || (guest ? 'Гостевой режим' : 'Вы не вошли'));
    const status = authed
      ? ''
      : (guest ? 'Audius · лайки и история на этом устройстве' : 'Войдите по коду');
    const actions = authed
      ? '<button type="button" class="small-button danger" data-extra-action="account-logout">Выйти из аккаунта</button>'
      : '<button type="button" class="small-button" data-extra-action="account-login">Войти через Яндекс</button>' +
        '<button type="button" class="small-button" data-extra-action="account-guest">' +
        (guest ? 'Выйти из гостя' : 'Слушать как гость') + '</button>';
    host.innerHTML=`<div class="profile-page">
      <section class="account-modal profile-dialog world" role="region" aria-label="Профиль">
      <button class="profile-edit" type="button" aria-label="Редактировать профиль" title="Редактировать профиль">${mw.icon('pencil')}</button>
      <div class="world-scroll" data-room-privacy>
        <div class="profile-identity">
          <div class="profile-banner"></div>
          <div class="account-avatar"></div>
          <div class="profile-name"><span class="account-name">${name}</span></div>
          ${prefs.bio?'<p class="profile-bio">'+mw.escapeHtml(prefs.bio)+'</p>':''}
          <div class="profile-medals"></div>
          <div class="profile-actions">
            <button type="button" class="small-button" data-share>Поделиться профилем</button>
          </div>
          <div role="status" data-feedback></div>
        </div>
        <div class="profile-body">
          <div id="panel-extras" hidden>
          <section class="profile-section"><h2>Ссылка на профиль</h2><div class="surface">
            <label class="profile-field">Разрешить просмотр профиля в комнате<input class="switch" type="checkbox" data-privacy="open"></label>
            <label class="profile-field">Показывать лайки и коллекцию в профиле<input class="switch" type="checkbox" data-privacy="music"></label>
            <label class="profile-field">Показывать часы прослушивания<input class="switch" type="checkbox" data-privacy="hours"></label>
            <label class="profile-field">Показывать статистику комнат<input class="switch" type="checkbox" data-privacy="visible"></label>
            <p class="panel-text" data-scope></p>
          </div></section>
          <section class="profile-section"><h2>Аккаунт и интеграции</h2><div class="surface access-panel"><h3>Яндекс Музыка</h3>
            ${status?`<p class="panel-text">${status}</p>`:''}
            <div class="account-modal-actions">${actions}</div>
            <details><summary>Вход по токену</summary>` +

      '<div class="account-modal-token"><input id="token-input" class="text-input" type="password" placeholder="Или вставьте OAuth-токен" autocomplete="off">' +
      '<button type="button" class="small-button" data-extra-action="account-token">Применить</button></div>' +
      '<p class="account-modal-hint">Токен хранится локально, пока вы не привяжете Яндекс к meoWWave. Подтвердите вход в Яндекс в браузере.</p>' +
        `</details>
            <details data-spotify-integration><summary>Spotify</summary>
              <label class="setting-row">Включить Spotify<input type="checkbox" class="switch" data-sp-switch></label>
              <p class="panel-text" data-sp-info></p>
              <button type="button" class="small-button" data-sp-account hidden></button>
            </details></div>
          </section>
          </div>
        </div></div></section></div>`;

    mw.state.hooks.spotifyPanel?.(host);
    mw.state.hooks.profileFriends?.();
    const edit=host.querySelector('.profile-edit');

    mw.state.hooks.paintProfile();
    mw.state.hooks.roomPrivacy?.(document.querySelector('.account-modal [data-room-privacy]'));
    window.ProfileView.mount(host.querySelector('.profile-dialog'),{mode:'self',source:'menu'});
    window.meowRewards?.decorate();
    if(document.activeElement?.matches(':focus-visible'))edit.focus({preventScroll:true});
  }

  return { openAccountModal };
};
