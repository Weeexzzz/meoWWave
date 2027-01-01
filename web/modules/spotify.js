'use strict';
(() => {
  const app=window.__volnaApp;
  const {state,api,hooks}=app;
  const version='spotify-librespot-v1';
  const selector=document.getElementById('spotify-source');
  const input=document.getElementById('search-input');
  const placeholder=input.placeholder;
  let busy=false;
  function refresh(){
    selector.hidden=!(state.settings.spotifyEnabled && state.spotifyReady);
    if(selector.hidden)state.spotifySearch=false;
    selector.setAttribute('aria-pressed',String(!!state.spotifySearch));
    input.placeholder=state.spotifySearch?'Поиск треков в Spotify':placeholder;
    const panel=document.querySelector('[data-spotify-integration] [data-sp-switch]');
    if(!panel)return;
    const enabled=!!state.settings.spotifyEnabled;
    panel.checked=enabled;
    panel.disabled=busy;
    const button=document.querySelector('[data-sp-account]');
    button.hidden=!enabled;
    button.disabled=busy;
    button.textContent=busy?'Подождите…':state.spotifyReady?'Выйти из Spotify':'Войти через Spotify';
    document.querySelector('[data-sp-info]').textContent=busy?'Завершите действие в браузере или дождитесь ответа.':
      state.spotifyReady?'Spotify подключён. Выбирайте источник рядом с полем поиска.':
      enabled?'Для воспроизведения нужен Spotify Premium. Вход откроется после подтверждения.':
      'Выключено. При отключении сессия Spotify удаляется с компьютера.';
  }
  hooks.spotifyRefresh=refresh;
  selector.onclick=()=>{
    if(!state.spotifyReady)return;
    state.spotifySearch=!state.spotifySearch;
    refresh();
    app.performSearch(input.value);
    input.focus();
  };
  function warning(){
    if(document.getElementById('sp-warning'))return;
    const dialog=document.createElement('dialog');
    dialog.id='sp-warning';
    dialog.setAttribute('aria-labelledby','sp-title');
    dialog.innerHTML=`<h2 id="sp-title">Экспериментальный вход в Spotify</h2>
      <p>meoWWave использует неофициальную библиотеку librespot и не связан со Spotify AB.</p>
      <ul><li>Spotify может счесть вход подозрительным, сбросить пароль, завершить сессии на всех устройствах или временно/навсегда ограничить аккаунт.</li>
      <li>Для воспроизведения нужна активная подписка Spotify Premium; на новых аккаунтах возможны сбои получения аудиоключей (audio key error).</li>
      <li>Учётные данные сессии хранятся только локально на этом компьютере и не отправляются на серверы статистики или комнат.</li>
      <li>Подключая аккаунт, вы делаете это добровольно и принимаете риски для своего аккаунта самостоятельно.</li></ul>
      <label><input type="checkbox" autocomplete="off">Я прочитал предупреждение, понимаю риски для аккаунта и подключаю Spotify на свой страх и риск</label>
      <footer><button class="small-button" autofocus>Отмена</button><button class="small-button" disabled>Продолжить и войти</button></footer>`;
    const box=dialog.querySelector('input'),[cancel,accept]=dialog.querySelectorAll('button');
    box.checked=false;
    box.onchange=e=>{accept.disabled=!e.isTrusted||!box.checked};
    cancel.onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    accept.onclick=e=>{
      if(!e.isTrusted||accept.disabled||!box.checked||busy||!state.settings.spotifyEnabled)return;
      accept.disabled=true;
      dialog.close();
      run(async()=>{
        const result=await api.spotifyLogin(true,version);
        if(!result.ok)throw Error(result.error||'Не удалось войти в Spotify');
        state.spotifyReady=state.spotifySearch=true;
        app.toast('Spotify подключён. Откройте поиск.');
      });
    };
    document.body.append(dialog);
    dialog.showModal();
  }
  async function run(fn){
    if(busy)return;
    busy=true;refresh();
    try{await fn()}catch(e){app.toast(e.message||'Ошибка Spotify',true)}
    finally{busy=false;refresh()}
  }
  async function logout(){
    const playing=String(state.current?.id).startsWith('sp_');
    state.spotifyReady=state.spotifySearch=false;
    const revoke=api.spotifyLogout();
    app.releaseSpotify();
    if(playing){app.setPlayingUi(false);app.notifyTrack(false)}
    const result=await revoke;
    if(!result.ok)throw Error(result.error);
    app.toast('Сессия Spotify завершена');
  }
  hooks.spotifyPanel=grid=>{
    const toggle=grid.querySelector('[data-sp-switch]');
    if(!toggle)return;
    toggle.onchange=()=>{
      const next=toggle.checked;
      run(async()=>{
        const result=await api.setSettings({spotifyEnabled:next});
        if(!result?.ok)throw Error(result?.error||'Не удалось сохранить настройку');
        state.settings.spotifyEnabled=next;
        if(!next)await logout();
      });
    };
    grid.querySelector('[data-sp-account]').onclick=()=>state.spotifyReady?run(logout):warning();
    refresh();
  };
  api.onSpotifyError?.(event=>{
    if(event?.id===state.current?.id && state.spotifyReady){
      state.spotifyFailure=event;
      app.toast(event.error,true);
    }
  });
})();