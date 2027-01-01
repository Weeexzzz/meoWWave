'use strict';

window.meowModules.createApiSession = function createApiSession(mw) {
  function closeDeviceModal(dismiss) {
    const host = mw.$('#overlay-host');
    if (host) {
      const backdrop = host.querySelector('.modal-backdrop');
      if (backdrop && !backdrop.classList.contains('is-closing')) {
        backdrop.classList.add('is-closing');
        setTimeout(() => {
          if (host.contains(backdrop)) host.innerHTML = '';
        }, 180);
      } else if (!backdrop) {
        host.innerHTML = '';
      }
    }
    mw.state.deviceLoginInfo = null;
    mw.state.deviceLoginActive = false;
    if (dismiss !== false) mw.state.deviceLoginDismissed = true;
  }

  function showDeviceCode(info) {
    if (!info) return;
    mw.state.deviceLoginInfo = info;
    const host = mw.$('#overlay-host');
    if (!host) return;
    const ready = Boolean(info.userCode && info.userCode !== '…');
    const code = mw.escapeHtml(info.userCode || '…');
    const url = mw.escapeHtml(info.verificationUrl || mw.DEVICE_VERIFY_URL);
    host.innerHTML = '<div class="modal-backdrop" data-extra-action="close-overlay">' +
      '<div class="modal" data-device-modal>' +
      '<div class="modal-head"><h2>Код</h2>' +
      '<button type="button" class="small-button" data-device-action="cancel">Отмена</button></div>' +
      '<p class="panel-text">Подтвердите вход в Яндекс в браузере. Если окно не открылось, нажмите «Открыть сайт».</p>' +
      '<div class="device-code-box"><div class="device-code-value" id="device-code-value">' + code + '</div>' +
      '<div class="device-code-hint">Код действует ' + (Number(info.expiresIn) || 300) + ' секунд</div>' +
      '<div class="device-code-hint device-code-url">' + url + '</div></div>' +
      '<div class="action-row"><button type="button" class="primary-button" data-device-action="open-site"' + (ready ? '' : ' disabled') + '>Открыть сайт</button>' +
      '<button type="button" class="small-button" data-device-action="copy-code"' + (ready ? '' : ' disabled') + '>Скопировать код</button></div>' +
      '<div class="device-code-status" id="device-code-status">' + (ready ? 'Вставьте код в браузере. Вход завершится автоматически.' : 'Запрашиваем код…') + '</div>' +
      '</div></div>';
    if (ready && info.userCode) {
      Promise.resolve()
        .then(() => mw.api.copyText ? mw.api.copyText(info.userCode) : navigator.clipboard.writeText(info.userCode))
        .catch(() => {});
    }
  }

  function setDeviceStatus(text, isError) {
    const node = mw.$('#device-code-status');
    if (!node) return;
    node.textContent = text;
    node.classList.toggle('is-error', Boolean(isError));
  }

  async function login() {
    if (mw.state.deviceLoginActive) {
      mw.toast('Код уже запрошен');
      return;
    }
    mw.state.deviceLoginActive = true;
    mw.state.deviceLoginDismissed = false;
    showDeviceCode({ userCode: '…', verificationUrl: mw.DEVICE_VERIFY_URL, expiresIn: 300 });
    let result;
    try {
      result = await mw.api.loginDevice();
    } catch (error) {
      result = { ok: false, error: error.message || String(error) };
    } finally {
      mw.state.deviceLoginActive = false;
    }
    if (mw.state.deviceLoginDismissed) {
      closeDeviceModal(false);
      return;
    }
    if (result && result.cancelled) {
      closeDeviceModal();
      mw.toast('Код отменён');
      return;
    }
    if (result && result.authed) {
      closeDeviceModal(false);
      mw.state.authed = true;
      mw.state.user = result.user;
      if (mw.state.guest) {
        ++mw.playRequest;
        mw.state.pendingPlay = false;
        mw.cancelCrossfade();
        mw.resetPrimedAudio();
        mw.state.preloaded = null;
        mw.state.preloadPending.clear();
        mw.state.previewNotified.clear();
        mw.audio.pause();
        mw.audio.removeAttribute('src');
        mw.audio.load();
        mw.state.current = null;
        mw.state.queue = [];
        mw.state.queueSource = [];
        mw.state.queueIndex = -1;
        mw.state.waveQueue = false;
        mw.updatePlayer(null);
        mw.savePlayback();
      }
      mw.state.guest = false;
      mw.updateAuthUI();
      mw.toast('Добро пожаловать, ' + (window.meowNick || result.user?.name || 'друг') + '!');
      await mw.loadHome();
      mw.loadLikes();
      if (mw.state.view === 'settings') mw.renderSettings();
      return;
    }
    const error = (result && result.error) || 'Не удалось войти по коду';
    mw.state.deviceLoginInfo = null;
    setDeviceStatus(error, true);
    mw.toast(error, true);
  }

  async function logout() { return window.mwAccount.logout(); }

  return { closeDeviceModal, showDeviceCode, setDeviceStatus, login, logout };
};
