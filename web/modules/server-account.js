'use strict';
(() => {
  const app=window.__volnaApp;
  let current=null, pending, modal, block, checked=Date.now();
  const messages={
    CONSENT_REQUIRED:'Отметьте все три пункта для регистрации.',
    VAULT_READ:'Windows не удалось прочитать сохранённую сессию.',
    CONFLICT:'Профиль изменён на другом устройстве. Перезапустите приложение.',
    PROMO:'Код недействителен или уже использован.',
    CONFIRM:'Пароли не совпадают',WEAK:'Используйте более сложный пароль с буквами и цифрами.',
    YANDEX_UNAVAILABLE:'Не удалось подключиться к Яндексу. Повторите привязку позже.',
    YANDEX_TIMEOUT:'Яндекс не ответил вовремя. Повторите привязку.',
    YANDEX_RESPONSE:'Яндекс не вернул данные профиля. Попробуйте позже.',
    YANDEX_REDIRECT:'Яндекс перенаправил запрос. Повторите привязку позже.',
    YANDEX_LIMIT:'Яндекс временно ограничил запросы. Попробуйте позже.',
    LINK_ENCRYPTION:'Не удалось зашифровать привязку. Токен не сохранён.',
    LINK_STORAGE:'Не удалось записать привязку в базу. Повторите попытку.',
    ACCOUNT_TIMEOUT:'Сервер аккаунтов meoWWave не ответил вовремя. Проверьте подключение к Cloudflare.',
    ACCOUNT_CONNECT:'Не удалось установить соединение с сервером аккаунтов meoWWave. Проверьте DNS и доступ к Cloudflare.',
    ACCOUNT_BODY:'Ответ сервера аккаунтов обрывается или заменён другим содержимым. Проверьте подключение через другую сеть.',
    ACCOUNT_SERVER:'Сервер аккаунтов временно недоступен. Попробуйте позже.',
    ACCOUNT_DENIED:'Сеть или сервер ограничили доступ к сервису аккаунтов meoWWave.',
    NETWORK:'Нет ответа от сервера meoWWave. Проверьте подключение.',
    INVALID_USERNAME:'Укажите новый юзернейм из 3–32 символов (a–z, цифры и _).',USERNAME_WAIT:'Менять юзернейм можно раз в 7 дней.',UNAUTHORIZED:'Войдите в аккаунт meoWWave',INVALID:'Юзернейм от 3 до 32 символов (a–z, цифры и _), пароль от 8 до 128 символов.',TAKEN:'Этот юзернейм уже занят',CREDENTIALS:'Неверный юзернейм или пароль',RATE_LIMIT:'Слишком много попыток. Повторите через 10 минут.',YANDEX:'Войдите в Яндекс Музыку и повторите привязку.',YANDEX_UNAVAILABLE:'Яндекс временно недоступен. Повторите попытку.',YANDEX_TIMEOUT:'Яндекс не ответил вовремя. Повторите попытку.',LINK_ENCRYPTION:'Сервер не смог зашифровать привязку.',LINK_STORAGE:'Не удалось сохранить привязку на сервере.',YANDEX_IN_USE:'Этот Яндекс уже привязан к другому аккаунту meoWWave. Сначала отвяжите его там.',LINKED:'Аккаунт уже привязан',WINDOWS_VAULT:'Не удалось сохранить сессию в Windows',CONFIG:'Сервер аккаунтов не настроен'};
  function update(value){
    const changed=current?.id!==value?.id;
    current=value;
    document.querySelector('.world-scroll.pv')?.refreshPlate?.(value?.nameplate);
    document.querySelectorAll('[data-mw-user]').forEach(x=>x.textContent=current?'@'+current.login:'Войти в meoWWave');
    window.meowStore?.changed();
    if(changed)window.dispatchEvent(new Event('mw-session'));
    if(value?.linked)window.dispatchEvent(new Event('mw-account-updated'));
  }
  let unlock,ending=false,expiry;
  const ready=new Promise(resolve=>unlock=resolve), sockets=new Set();
  const ipc=(channel,payload)=>window.__TAURI__.core.invoke('dispatch',{channel:'volna:'+channel,payload});
  const account=async(action,fields)=>{
    const data=await ipc('account',{action,...fields,...(action==='me'&&!current?{hydrate:true}:{})});
    if(data.profile)meowRoutes.rewriteJSON(data.profile);
    if(data.friends)meowRoutes.rewriteJSON(data.friends);
    if(data.error==='UPDATE_REQUIRED'){
      if((isHydrated||current?.linked)&&!ending){
        preserveDraft();
        ending=true;
        for(const audio of app.audioEls)audio.pause();
        for(const socket of sockets)socket.close();
        location.reload();
      }else showAccess(data);
    }
    return data;
  };
  // Store the profile visibility flags in the existing account preferences JSON.
  const visibilityKeys=['open','music','hours','visible'];
  let privacy;
  function setPrivacy(flags){
    privacy=Object.fromEntries(visibilityKeys.map(key=>[key,flags[key]===true]));
    changed();
  }
  const skinKeys=['theme','themeMode','uiTheme','accent','themePreset','themeColors','coverTheme','manualThemeKeys'];
  const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
  const media=['avatar','banner','clubBanner','ownBadge'];
  let isHydrated=false,revision=0,previous='',images={},timer,chain=Promise.resolve(),ownerKey='',dirty=false;
  function collect(){
    const profile=JSON.parse(localStorage.getItem(ownerKey)||'{}');
    const data=window.meowStore.data;
    const rewards=pick(data,['outfit','ride','badge','gradient','plateColor','plateStyle','font','effect','ownName','done','count','flags','seen','legacyRewards']);
    const body={display_name:profile.name||'',bio:profile.bio||'',petName:profile.petName||'',featured:profile.featured,photoSource:profile.photoSource||'yandex',
      bannerBlur:profile.bannerBlur??0,bannerDim:profile.bannerDim??0,
      bannerCropped:!!profile.bannerCropped,rewards,theme:{...pick(app.state.settings,skinKeys),privacy,hideAvatar:profile.photoSource==='none',hideBanner:!!profile.bannerHidden}};
    return {body,assets:{avatar:profile.avatar||'',banner:profile.banner||'',clubBanner:data.banner||'',ownBadge:data.ownBadge||''}};
  }
  let resumeTimer;
  const resumeKey=(id,name)=>name==='playback'?'meoWWave:music:'+id+':yandex:playback':'meoWWave:'+name+':'+id;
  const resumeFields=['queries','wavePlayed','waveOffers','playback'];
  async function rememberNow(){
    clearTimeout(resumeTimer);
    if(!current||ending)return;
    const owner=current.id,resume={};
    for(const name of resumeFields){
      const value=JSON.parse(localStorage.getItem(resumeKey(owner,name))||'null');
      if(Array.isArray(value))resume[name]=value.slice(0,name==='queries'?10:50);
      if(name==='playback'&&value?.current?.id){
        const track=pick(value.current,['id','source','title','artist','artists','album','albumId','cover','coverUri','duration','durationMs','localPath','explicit']);
        resume.playback={current:track,queue:[track],queueIndex:0,position:value.position,waveQueue:value.waveQueue,savedAt:value.savedAt};
      }
    }
    await account('remember',{owner,resume});
  }
  function remember(){
    clearTimeout(resumeTimer);
    resumeTimer=setTimeout(()=>rememberNow().catch(()=>{}),350);
  }
  // Detailed stats stay local. The server credits only increases of this session's counter.
  let credited=0,prior=0;
  function localMs(){
    const days=Object.values(app.readStats?.()||{});
    return Math.round(days.reduce((n,d)=>n+(Number(d?.seconds)||0),0)*1000);
  }
  function sessionTime(){
    return Math.max(credited,localMs()+(Number(localStorage.getItem('volna:stats-offset'))||0));
  }
  function captureTime(){
    if(!current||!isHydrated)return {};
    app.stopStats?.();
    const listeningMs=sessionTime();
    return listeningMs>credited?{listeningMs}:{};
  }
  window.__TAURI__.event.listen('volna:prepare-exit',async()=>{
    try{
      const payload=captureTime();
      if(payload.listeningMs&&!ending)await account('listening',{...payload,owner:current.id});
    }finally{await ipc('finish-exit',{})}
  });
  // A WebView reload keeps both the native session and sessionStorage.
  const draftKey=id=>'meoWWave:profile-pending:'+id;
  function preserveDraft(){
    if(!isHydrated||!current)return;
    try{
      const {body,assets}=collect();
      const changedMedia=media.filter(k=>assets[k]!==images[k]);
      if(JSON.stringify(body)!==previous||changedMedia.length)
        sessionStorage.setItem(draftKey(current.id),JSON.stringify({revision,body,assets:pick(assets,changedMedia)}));
    }catch{app.toast('Не удалось сохранить локальные изменения профиля',true)}
  }
  let restoring=false, mergedProgress=false;
  function hydrate(data){
    credited=data.sessionMs||0;prior=Math.max(0,(data.listeningMs||0)-credited);
    for(const name of resumeFields){
      const key=resumeKey(data.id,name);
      if(data.resume?.[name]&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data.resume[name]));
    }
    delete data.resume;
    const store=window.meowStore;
    const sameOwner=store.data.progressOwner===data.id ||
      (!store.data.progressOwner && !!localStorage.getItem('meoWWave:profile:'+data.id));
    const earned=sameOwner ? store.data.done : {};
    store.data.progressOwner=data.id;
    let p=data.profile;
    if(data.mediaPending&&p){
      // Keep local media for this account until the full response arrives.
      const saved=JSON.parse(localStorage.getItem('meoWWave:profile:'+data.id)||'{}');
      for(const field of ['avatar','banner']){
        if(p[field+'_key']&&!p[field]&&saved[field])p[field]=saved[field];
      }
    }else if(media.some(k=>p?.[k+'_key']&&!p[k]))throw Error('Не удалось загрузить изображения профиля.');
    const draft=JSON.parse(sessionStorage.getItem(draftKey(data.id))||'null');
    if(draft&&draft.revision===(data.revision||0)){
      p=data.profile={...p,...draft.body,...draft.assets};
      restoring=true;
    }else sessionStorage.removeItem(draftKey(data.id));
    privacy=undefined;
    if(p?.theme?.privacy)setPrivacy(p.theme.privacy);
    revision=data.revision||0;
    ownerKey='meoWWave:profile:'+data.id;
    if(p){
      const profile={name:p.display_name,bio:p.bio,petName:p.petName,featured:p.featured,photoSource:p.theme?.hideAvatar?'none':p.photoSource,bannerHidden:!!p.theme?.hideBanner,bannerCropped:p.bannerCropped,
        bannerBlur:p.bannerBlur??0,bannerDim:p.bannerDim??0,avatar:p.avatar,banner:p.banner};
      localStorage.setItem(ownerKey,JSON.stringify(profile));
      Object.assign(store.data,{plateColor:'',plateStyle:{}},p.rewards,{banner:p.clubBanner||'',ownBadge:p.ownBadge||''});
      const remote=p.rewards?.done||{};
      store.data.done={...earned,...remote};
      mergedProgress=Object.keys(earned).some(id=>earned[id]&&!remote[id]);
      store.save();
    }else if(data.localUid&&!localStorage.getItem(ownerKey)){
      const old=localStorage.getItem('meoWWave:profile:'+data.localUid);
      if(old)localStorage.setItem(ownerKey,old);
    }
    const {body,assets}=collect();
    previous=mergedProgress?'':JSON.stringify(body);images=assets;
  }
  let accessDialog,linkDialog;
  function showAccess(data){
    if(accessDialog?.open)return;
    document.documentElement.classList.add('auth-pending');
    for(const audio of app.audioEls)audio.pause();
    for(const socket of sockets)socket.close();
    window.__TAURI__.core.invoke('mini_close',{}).catch(()=>{});
    modal?.close();linkDialog?.close();block?.close();
    const d=accessDialog=document.createElement('dialog');
    d.className='mw-access mw-gate';
    d.innerHTML='<small>meoWWave</small><h2></h2><p></p><strong></strong><button class="small-button primary"></button><button class="small-button">Проверить снова</button><button class="small-button">Закрыть приложение</button><p role="status"></p>';
    d.querySelector('h2').textContent='Обязательное обновление';
    const [action,recheck,exit]=d.querySelectorAll('button'),status=d.querySelector('[role=status]'),value=d.querySelector('strong');
    d.querySelector('p').textContent='Для продолжения установите новую версию meoWWave.';
    action.textContent='Установить обновление';
    let checking=false;
    const check=async()=>{
      if(checking)return;
      checking=true;
      try{
        const result=await ipc('account',{action:'access'});
        if(result.ok)location.reload();
        else if(result.error===data.error)value.textContent='Минимальная версия · '+result.minimum;
        else status.textContent='Сервер недоступен. Повторите проверку позже.';
      }finally{checking=false}
    };
    value.textContent='Минимальная версия · '+data.minimum;
    action.onclick=async()=>{
      action.disabled=recheck.disabled=true;
      status.textContent='Проверяем релиз GitHub…';
      try{
        const info=await ipc('check-updates',{});
        if(!info.ok||!info.available||!info.installerUrl)throw Error(info.error||'Установщик пока недоступен. Попробуйте позже.');
        status.textContent='Скачиваем и проверяем установщик…';
        const result=await ipc('install-update',{installerUrl:info.installerUrl});
        if(!result.ok)throw Error(result.error||'Ошибка установки');
        status.textContent='Установщик запущен. После обновления откройте приложение снова.';
      }catch(e){status.textContent=e.message}
      finally{action.disabled=recheck.disabled=false}
    };
    recheck.onclick=check;exit.onclick=()=>ipc('window-close',null);
    d.oncancel=e=>e.preventDefault();
    document.body.append(d);d.showModal();
  }
  function requireYandex(){
    if(linkDialog?.open||accessDialog?.open)return;
    modal?.close();block?.close();
    const d=linkDialog=document.createElement('dialog');
    d.className='mw-access mw-gate mw-link-required';
    d.innerHTML='<small>meoWWave · Завершение входа</small><h2>Привяжите Яндекс Музыку</h2><p>Для доступа к приложению нужен аккаунт Яндекса. Подтвердите вход в браузере. Токен будет сохранён на сервере meoWWave в зашифрованном виде.</p><strong hidden></strong><button class="small-button primary">Привязать Яндекс</button><button class="small-button" hidden>Открыть страницу Яндекса</button><button class="small-button">Выйти из аккаунта</button><p role="status"></p>';
    const [connect,site,exit]=d.querySelectorAll('button'),code=d.querySelector('strong'),status=d.querySelector('[role=status]');
    const listen=window.__TAURI__.event.listen('volna:device-code',({payload})=>{
      if(!d.open||!payload?.userCode)return;
      code.hidden=site.hidden=false;code.textContent=payload.userCode;
      status.textContent='Введите этот код на странице Яндекса. После подтверждения вход завершится автоматически.';
    });
    site.onclick=()=>ipc('open-external','https://oauth.yandex.ru/device');
    connect.onclick=async()=>{
      connect.disabled=true;code.hidden=site.hidden=true;status.textContent='Запрашиваем код…';
      try{
        await listen;
        const login=await ipc('device-login',{});
        if(!d.open)return;
        if(!login?.authed)throw Error(login?.error||'Вход не подтверждён. Получите новый код.');
        status.textContent='Сохраняем привязку…';
        const result=await request('link');
        if(!result.linked)throw Error('Не удалось подтвердить привязку.');
        d.close();
      }catch(e){status.textContent=e.message}
      finally{connect.disabled=false}
    };
    exit.onclick=()=>end(null,true);
    d.oncancel=e=>e.preventDefault();d.onclose=()=>{listen.then(stop=>stop?.());d.remove()};
    document.body.append(d);d.showModal();
  }
  function offerLink(){if(current&&!current.linked&&!ending)requireYandex()}
  function initialized(){
    offerLink();
    const {body}=collect();
    previous=JSON.stringify(body);
    isHydrated=true;
    // The local snapshot has already unlocked the player. Reconcile only after boot.
    if(current.cached||current.mediaPending)queueMicrotask(()=>{if(!ending)void refresh()});
    if(current.restoreFailed){
      app.toast('Яндекс привязан. Повторяем подключение…',true);
      const owner=current.id;
      setTimeout(async()=>{
        if(ending||current?.id!==owner||!current.linked||app.state.authed)return;
        const result=await refresh();
        if(result?.localUid)location.reload();
        else if(!ending)app.toast('Не удалось восстановить Яндекс. Повторите попытку в профиле.',true);
      },3500);
    }
    if(mergedProgress){previous='';changed()}
    if(!revision||restoring){
      previous='';
      images={};
      changed();
    }
  }
  function changed(){
    if(!isHydrated||ending)return;
    dirty=true;
    clearTimeout(timer);
    timer=setTimeout(()=>flush().catch(()=>app.toast('Не удалось сохранить профиль на сервере',true)),300);
  }
  function flush(){
    clearTimeout(timer);
    chain=chain.catch(()=>{}).then(async()=>{
      if(!dirty||!isHydrated||ending)return;
      const {body,assets}=collect(),encoded=JSON.stringify(body);
      const fields=media.filter(k=>assets[k]!==images[k]);
      if(previous===encoded&&!fields.length){dirty=false;return}
      dirty=false;
      try{
        const result=await request('profile',{owner:current.id,revision,profile:{...body,...pick(assets,fields)}});
        revision=result.revision;mergedProgress=false;previous=encoded;images=assets;
        if(!ending)sessionStorage.removeItem(draftKey(current.id));
      }catch(e){dirty=true;throw e}
    });
    return chain;
  }
  const clearCache=async()=>{
    try{
      sessionStorage.clear();
      for(const key of Object.keys(localStorage)){
        if(/^(volna:(playback|stats)|meow\.rooms\.|meoWWave:(linkOffer|music|rewards|profile|photo|radio|wavePlayed|waveOffers|queries|pins|recent|mixes|guestVotes)|.*(?:yandex|oauth|authToken|sessionToken|\.friends$))/i.test(key))localStorage.removeItem(key);
      }
    }catch{}
    try{
      for(const {name} of await indexedDB.databases()){
        if(name&&/yandex|oauth|session|profile|playlist|avatar/i.test(name))indexedDB.deleteDatabase(name);
      }
    }catch{}
  };
  function rememberBan({userId,reason,bannedBy,banned_until}){
    localStorage.setItem('mw:restriction',JSON.stringify({userId,reason,bannedBy,banned_until}));
  }
  async function end(data,logout=false){
    if(ending)return;
    if(logout&&isHydrated){
      app.savePlayback?.();
      await rememberNow().catch(()=>{});
      try{await flush()}catch{if(!ending&&!window.confirm('Изменения профиля не синхронизированы. Выйти без сохранения?'))return}
    }
    if(ending)return;
    const time=logout?captureTime():{};
    ending=true;isHydrated=false;clearTimeout(timer);
    window.addEventListener('pagehide',()=>{localStorage.removeItem('volna:stats');localStorage.removeItem('volna:playback')},{once:true});
    document.documentElement.classList.add('auth-pending');
    modal?.close();
    ipc('discord-update',{}).catch(()=>{});
    if(data?.error==='BANNED')rememberBan(data);
    else localStorage.removeItem('mw:restriction');
    const reset=account(logout?'logout':'clear',{...time,blocked:data?.error==='BANNED'}).catch(()=>null);
    clearTimeout(expiry);
    for(const audio of app.audioEls){audio.pause();audio.removeAttribute('src');audio.load()}
    try{app.state.hooks.roomLeave?.()}catch{}
    for(const socket of sockets)socket.close();
    Object.assign(app.state,{authed:false,guest:false,user:null,current:null,likes:[],history:[],myWave:[],queue:[],queueSource:[],library:{}});
    current=null;
    window.dispatchEvent(new Event('mw-session'));
    window.__TAURI__.core.invoke('mini_close',{}).catch(()=>{});
    await clearCache();
    const result=await reset;
    if(logout&&!result?.ok&&result?.error!=='UNAUTHORIZED')sessionStorage.setItem('mw:warning','Локальный выход выполнен. Сервер не подтвердил отзыв сессии.');
    location.reload();
  }
  function schedule(){
    clearTimeout(expiry);
    if(!current?.expires)return;
    const left=current.expires-Date.now();
    if(left<=0){end();return}
    expiry=setTimeout(schedule,Math.min(left,86400000));
  }
  let registrationRequired=false;
  async function request(action,fields={},draft=null,onAccepted=null){
    const data=await account(action,fields);
    if(ending)throw Error('Сессия завершена');
    if(data.registrationRequired)registrationRequired=true;
    if(action==='register'&&data.ok)registrationRequired=false;
    if(action==='retry'&&data.error==='BANNED'){
      rememberBan(data);
      showReason(data);
      throw Error('Блокировка ещё действует');
    }
    if(data.error==='BANNED'){await end(data);throw Error('Доступ ограничен')}
    if((action==='unlink'&&data.ok)||data.error==='YANDEX_REQUIRED'||(data.error==='UNAUTHORIZED'&&current)){
      await end();
      throw Error('Сессия завершена');
    }
    if(!data.ok)throw Error(messages[data.error]||'Сервер аккаунтов недоступен');
    if(data.id){
      if(onAccepted)await onAccepted();
      if(!current){
        hydrate(data);
        if(action==='register' && draft){
          setPrivacy({open:true,music:true,hours:true,visible:true});
          localStorage.setItem(ownerKey,JSON.stringify(draft));
          previous='';images={};
        }
      }
      // Background snapshots only contain media keys. Keep the fully loaded profile.
      if(current&&action==='me'){
        if((current.mediaPending||current.cached)&&fields.hydrate&&current.id===data.id&&data.revision===revision&&data.profile){
          const saved=JSON.parse(localStorage.getItem(ownerKey)||'{}');
          const assets=collect().assets;
          for(const k of media){
            const image=data.profile[k];
            if(!image||assets[k]!==images[k])continue;
            if(k==='avatar'||k==='banner')saved[k]=image;
            else window.meowStore.data[k==='clubBanner'?'banner':'ownBadge']=image;
            images[k]=image;
          }
          localStorage.setItem(ownerKey,JSON.stringify(saved));
          window.meowStore.save();
          data.profile={...current.profile,...pick(data.profile,media)};
          app.state.hooks.paintProfile?.();
        }else if((current.cached||current.mediaPending)&&data.id===current.id&&isHydrated&&!dirty&&!restoring&&data.revision!==revision&&data.profile&&!data.mediaPending){
          isHydrated=false;
          try{hydrate(data)}finally{isHydrated=true}
          app.state.hooks.paintProfile?.();
        }else delete data.profile;
        data.cached=false;
      }
      update({...current,...data});schedule();
      if(current.yandexLinked!==true&&current.linked!==true){
        if(isHydrated)await end();else {await beforeSignIn();requireYandex()}
        return data;
      }
      linkDialog?.close();
      skipReloadSplash();
      await window.ProfileView.load();
      if(!document.documentElement.classList.contains('auth-form'))document.documentElement.classList.remove('auth-pending');
      unlock(data);
    }
    return data;
  }
  async function profileFetch(url,options={}){
    const target=new URL(url);
    const profile=!options.method && /^\/profiles\/([a-f0-9-]{36})$/.exec(target.pathname);
    options.signal?.throwIfAborted();
    const routes=target.protocol==='https:' ? await ipc('rooms-http',profile?{profile:profile[1]}:{}) : null;
    options.signal?.throwIfAborted();
    if(profile&&routes?.status){
      const data=meowRoutes.rewriteJSON(routes.data);
      if(routes.status===403&&data?.error==='BANNED')await end(data);
      if(routes.status===401)refresh();
      return Response.json(data,{status:routes.status});
    }
    const bases=Array.isArray(routes)?routes:[target.origin];
    let response;
    for(const [index,base] of bases.entries()){
      options.signal?.throwIfAborted();
      const timeout=AbortSignal.timeout(10000);
      const signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
      try{
        const requestURL=new URL(base+target.pathname+target.search);
        if(requestURL.hostname==='functions.yandexcloud.net'){
          requestURL.pathname='/'+requestURL.pathname.split('/')[1];
          requestURL.searchParams.set('route','rooms');
          requestURL.searchParams.set('path',target.pathname.slice(1));
        }
        const result=await fetch(requestURL.href,{...options,signal,credentials:'omit',redirect:'error',cache:'no-store'});
        if([502,503,504].includes(result.status)&&index+1<bases.length){
          await result.body?.cancel();
          continue;
        }
        // Keep the timeout active through the last byte, including inline images.
        let bytes=await result.arrayBuffer();
        if(bytes.byteLength&&result.headers.get('content-type')?.includes('application/json')){
          bytes=JSON.stringify(meowRoutes.rewriteJSON(JSON.parse(new TextDecoder().decode(bytes))));
        }
        response=new Response([204,205,304].includes(result.status)?null:bytes,{status:result.status,headers:result.headers});
        if(Array.isArray(routes)&&result.status<500)await ipc('rooms-http',{success:base});
        break;
      }catch(error){
        if(options.signal?.aborted||index+1===bases.length)throw error;
      }
    }
    if(response.status===403){
      const data=await response.clone().json().catch(()=>null);
      if(data?.error==='BANNED')await end(data);
    }
    if(response.status===401)refresh();
    return response;
  }
  function refresh(){
    checked=Date.now();
    if(!current||ending)return Promise.resolve(null);
    return pending ||= request('me',current.cached||current.mediaPending?{hydrate:true}:{}).then(result=>{
      if(dirty&&!ending)void flush().catch(()=>{});
      return result;
    }).catch(()=>null).finally(()=>pending=null);
  }
  function showReason(data){
    block.querySelector('[data-ban-reason]').textContent=data.reason||'Доступ ограничен администратором';
    const actor=block.querySelector('[data-ban-actor]');
    actor.hidden=!data.bannedBy;
    actor.textContent=data.bannedBy?'Администратор: '+data.bannedBy:'';
    block.querySelector('strong').textContent=data.banned_until>=253402300799000?'Навсегда':'До '+new Date(data.banned_until).toLocaleString('ru');
  }
  function blocked(data){
    block=document.createElement('dialog');block.className='mw-access mw-ban';
    block.innerHTML='<header class="ban-heading"><span aria-hidden="true"><img src="assets/logo.png" alt=""><svg viewBox="0 0 120 118"><path d="M72 51q-10 12 0 13 9 -1 0 -13" fill="#61bffa" stroke="#287cb2"/><circle cx="70" cy="60" r="1.5" fill="white"/></svg></span><h2>Аккаунт заблокирован</h2></header><section class="ban-details"><small>Причина блокировки</small><p data-ban-reason></p><div>Срок <strong></strong></div><span data-ban-actor hidden></span></section><button class="small-button primary">Подать апелляцию в Telegram</button><button class="small-button">Повторить попытку</button><button class="small-button ban-exit">Выйти из аккаунта</button><p role="status"></p>';
    showReason(data);
    const [appeal,retry,exit]=block.querySelectorAll('button'),status=block.querySelector('[role=status]');
    appeal.onclick=async()=>{if(!(await ipc('appeal',{userId:data.userId}).catch(()=>null))?.ok)status.textContent='Не удалось открыть Telegram'};
    retry.onclick=async()=>{
      retry.disabled=exit.disabled=true;
      status.textContent='Проверяем доступ…';
      try{
        const result=await request('retry');
        if(!result.id)throw Error('Не удалось проверить доступ');
        localStorage.removeItem('mw:restriction');
        block.close();block.remove();block=null;
      }catch(err){
        status.textContent=err.message===messages.UNAUTHORIZED?'Срок повторного входа истёк. Выйдите и войдите снова.':err.message;
      }finally{retry.disabled=exit.disabled=false}
    };
    exit.onclick=()=>end(null,true);
    block.oncancel=e=>e.preventDefault();
    document.body.append(block);block.showModal();
  }
  function registrationProfile(form,status){
    const select=key=>form.querySelector('[data-pick="'+key+'"]');
    const pictures={};
    const file=form.querySelector('input[type=file]');
    for(const key of ['avatar','banner']){
      const button=select(key);
      button.onclick=()=>{
        file.value='';
        file.onchange=async()=>{
          const image=file.files[0];
          if(!image)return;
          if(!['image/jpeg','image/webp','image/png','image/gif'].includes(image.type)||image.size>20*1024*1024){
            status.textContent='Выберите PNG, JPEG, GIF или WebP до 20 МБ';return;
          }
          status.textContent='';
          let bitmap;
          try{
            bitmap=await createImageBitmap(image,{imageOrientation:'from-image'});
            if(!button.isConnected)return bitmap.close();
            app.state.hooks.cropPhoto(bitmap,key==='avatar',key==='avatar'?1:4,image.type==='image/gif',data=>{
              pictures[key]=data;
              button.style.backgroundImage='url("'+data+'")';
              button.classList.add('has-image');
              button.textContent='';
            });
          }catch{bitmap?.close();status.textContent='Не удалось открыть изображение'}
        };
        file.click();
      };
    }
    form.profileDraft=()=>({
      name:form.querySelector('[data-nickname]').value.trim(),
      bio:form.querySelector('[data-bio]').value.trim(),...pictures,
      photoSource:pictures.avatar?'local':'yandex',bannerCropped:!!pictures.banner
    });
  }
  const documents={
    privacy:['Политика конфиденциальности','Я ознакомился с политикой конфиденциальности',
      'Для входа meoWWave хранит юзернейм, хеш пароля и сведения о сессиях. Для защиты от перебора учитываются попытки входа по IP-адресу и юзернейму.',
      'В аккаунте сохраняются данные профиля, оформление, награды, друзья и заявки, общее время прослушивания. Профиль по умолчанию открыт. Видимость музыки и статистики можно изменить в настройках конфиденциальности. Участники комнаты видят сообщения и совместное воспроизведение.',
      'Для прослушивания требуется привязка Яндекс Музыки. При привязке токен передаётся на сервер meoWWave и хранится в зашифрованном виде. Сервис использует инфраструктуру Cloudflare. Выход завершает текущую сессию и сохраняет серверные данные аккаунта. Отвязать Яндекс можно в настройках аккаунта.',
      'По вопросам доступа, исправления и удаления данных обратитесь в Telegram @meoWWave_SupportBot. Не отправляйте пароли и токены.'],
    terms:['Условия пользования','Я принимаю условия пользования',
      'meoWWave даёт доступ к плееру, комнатам и профилю. Используйте свой аккаунт и сохраняйте данные входа в тайне. Если заметили чужой вход, сообщите в поддержку.',
      'Доступность музыки зависит от подключённого сервиса и вашей подписки. Используйте только те материалы, на которые у вас есть права. Не передавайте доступ к аккаунту третьим лицам.',
      'Во время обслуживания доступ может быть временно ограничен. Для продолжения работы может потребоваться обновление. Нарушение правил может привести к блокировке. Обжаловать её можно через @meoWWave_SupportBot.'],
    rules:['Правила сообщества','Я принимаю правила сообщества',
      'Уважайте других людей в комнатах и личных профилях. Запрещены травля, угрозы, дискриминация, спам и выдача себя за другого человека.',
      'Не публикуйте личные данные и фотографии других людей без разрешения. Не распространяйте вредоносные ссылки и незаконные материалы, не запрашивайте чужие пароли или токены.',
      'Не обходите блокировки, не накручивайте статистику и награды, не мешайте работе сервиса. О нарушениях сообщайте в Telegram @meoWWave_SupportBot.']
  };
  function addDocuments(form,reg){
    const group=document.createElement('div');
    group.className='mw-consents';
    form.querySelector('[type=submit]').before(group);
    for(const [key,[title,caption,...paragraphs]] of Object.entries(documents)){
      const row=document.createElement('div'),read=document.createElement('button');
      if(reg){
        const label=document.createElement('label'),check=document.createElement('input');
        check.type='checkbox';check.name=key;check.required=true;
        label.append(check,caption);row.append(label);
      }
      read.type='button';read.textContent=reg?'Читать':title;
      read.setAttribute('aria-label','Читать · '+title);
      read.onclick=()=>{
        const doc=document.createElement('dialog');
        doc.className='mw-document';doc.setAttribute('aria-label',title);
        const heading=document.createElement('h2');heading.textContent=title;doc.append(heading);
        for(const text of paragraphs){
          const p=document.createElement('p');p.textContent=text;doc.append(p);
        }
        const close=document.createElement('button');
        close.className='small-button primary';close.textContent='Закрыть';
        close.onclick=()=>doc.close();doc.onclose=()=>doc.remove();
        doc.append(close);form.closest('dialog').append(doc);doc.showModal();
      };
      row.append(read);group.append(row);
    }
  }
  function credentials(form,status,reg=false){
    const login=form.elements.login?.value||'';
    const field=(name,title)=>`<label>${title}<span class="mw-password">
      <input class="text-input" name="${name}" type="password" maxlength="128" required autocomplete="${reg?'new-password':'current-password'}">
      <button class="small-button" type="button" aria-label="Показать пароль">Показать</button>
    </span></label>`;
    form.innerHTML=`<nav aria-label="Действие"><button type="button" class="small-button">Вход</button><button type="button" class="small-button">Регистрация</button></nav>
      <label>Юзернейм<input class="text-input" name="login" maxlength="32" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="Латиница, цифры и _ · регистр важен"></label>
      ${field('password','Пароль')}
      ${reg?field('passwordConfirm','Повторите пароль')+`<div class="mw-rules" id="mw-rules" aria-live="polite">
        <span>8–128 символов</span><span>Буквы и цифры</span><span>Пароли совпадают</span>
      </div>
      <section class="signup-profile">
        <div class="signup-media"><strong>Оформление профиля</strong>
        <div class="signup-art">
          <button type="button" data-pick="avatar" aria-label="Выбрать аватар">Фото</button>
          <button type="button" data-pick="banner" aria-label="Выбрать баннер">Баннер</button>
          <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif">
        </div></div>
        <label>Публичный ник<input class="text-input" data-nickname maxlength="48" autocomplete="nickname" placeholder="Имя, которое увидят другие"></label>
        <label>Описание<textarea class="text-input" data-bio maxlength="160" rows="2" placeholder="Расскажите о себе"></textarea></label>
      </section>`:''}
      <button class="small-button primary" type="submit" value="${reg?'register':'login'}">${reg?'Зарегистрироваться':'Войти'}</button>`;
    if(form.isConnected&&!document.body.classList.contains('no-animations')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      form.animate([{opacity:.55,transform:reg?'translateX(18px)':'translateX(-18px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'});
    addDocuments(form,reg);
    form.profileDraft=null;
    if(reg)registrationProfile(form,status);
    const rules=form.querySelectorAll('.mw-rules span');
    if(reg)for(const input of form.querySelectorAll('.mw-password input'))input.setAttribute('aria-describedby','mw-rules');
    form.oninput=()=>{
      if(!reg)return;
      form.querySelector('[type=submit]').disabled=Object.keys(documents).some(key=>!form.elements[key].checked);
      const pw=form.elements.password.value;
      const valid=[[...pw].length>=8,/\p{L}/u.test(pw)&&/[0-9]/.test(pw),!!pw&&pw===form.elements.passwordConfirm.value];
      rules.forEach((rule,i)=>{
        rule.classList.toggle('met',valid[i]);
        rule.setAttribute('aria-label',rule.textContent+(valid[i]?' — выполнено':' — не выполнено'));
      });
    };
    form.oninput();
    form.elements.login.value=login;
    form.querySelectorAll('nav button').forEach((b,i)=>{
      b.classList.toggle('primary',Boolean(i)===reg);
      b.setAttribute('aria-pressed',String(Boolean(i)===reg));
      b.onclick=()=>{if(Boolean(i)===reg)return;credentials(form,status,!!i);status.textContent=''};
    });
    for(const button of form.querySelectorAll('.mw-password button'))button.onclick=()=>{
      const input=button.previousElementSibling;
      input.type=input.type==='password'?'text':'password';
      button.textContent=input.type==='text'?'Скрыть':'Показать';
      button.setAttribute('aria-label',button.textContent+' пароль');
    };
  }
  function validate(fields,reg){
    const login=fields.login.toLowerCase(),pw=fields.password;
    if(!/^[a-zA-Z0-9_]{3,32}$/.test(fields.login)||pw.length<8||pw.length>128)return reg?messages.INVALID:messages.CREDENTIALS;
    if(reg&&pw!==fields.passwordConfirm)return messages.CONFIRM;
    if(reg&&([...pw].length<8||!/\p{L}/u.test(pw)||!/[0-9]/.test(pw)||pw.toLowerCase()===login||/^(?:password|passw0rd|qwerty|qwertyuiop|qazwsx|abc|abcd|admin|welcome|letmein|iloveyou|пароль|йцукен|meowwave|asdfgh|123456abc)[\d!@#$%._-]*$/i.test(pw)||/^(?:12345678?a|1q2w3e4r(?:5t)?|q1w2e3r4|1234qwer|123456789a|p@ssw0rd)$/i.test(pw)))return messages.WEAK;
  }
  function open(warning=""){
    if(ending||block)return;
    modal?.close();
    const d=modal=document.createElement('dialog');
    d.className='mw-access';d.setAttribute('aria-label','Аккаунт meoWWave');
    d.innerHTML='<header><h2>Аккаунт meoWWave</h2><button class="small-button" aria-label="Закрыть">×</button></header><form></form><p role="status"></p>';
    d.querySelector('header button').onclick=()=>d.close();
    const form=d.querySelector('form'),status=d.querySelector('[role=status]');
    if(current){
      form.innerHTML='<strong></strong><small></small><p></p><button class="small-button primary"></button><button class="small-button" value="logout">Выйти из meoWWave</button>';
      form.querySelector('strong').textContent='@'+current.login+' · '+current.role+(current.club?' · Мяу Клуб':'');
      const wait=current.usernameNextAt>Date.now();
      form.querySelector('small').textContent=wait?'Смена юзернейма доступна с '+new Date(current.usernameNextAt).toLocaleString('ru-RU'):'Юзернейм для входа можно менять раз в 7 дней. Публичный ник сохранится.';
      if(!wait)form.querySelector('small').insertAdjacentHTML('afterend','<label>Новый юзернейм<input class="text-input" name="username" maxlength="32" autocomplete="off"></label><button type="submit" class="small-button" value="username">Сменить юзернейм</button>');
      form.querySelector('p').textContent=current.linked?'Яндекс привязан. Отвязка удалит копию токена с сервера.':'При привязке токен текущего аккаунта Яндекса отправится на сервер meoWWave и сохранится в зашифрованном виде.';
      const link=form.querySelector('button.primary');
      link.textContent=current.linked?'Отвязать Яндекс':'Привязать Яндекс';
      link.value=current.linked?'unlink':'link';
      if(current.linked&&!app.state.authed){
        link.insertAdjacentHTML('beforebegin','<button class="small-button primary" value="me">Восстановить вход в Яндекс</button>');
        link.classList.remove('primary');
      }
    }else{
      d.classList.add('mw-signin');
      d.querySelector('h2').textContent='meoWWave';
      credentials(form,status,registrationRequired);
      if(registrationRequired){
        form.querySelector('nav').remove();
        d.querySelector('h2').textContent='Регистрация в meoWWave';
      }
      status.textContent=warning||(registrationRequired?'После обновления создайте аккаунт. Настройки приложения сохранены.':'');
      d.oncancel=e=>e.preventDefault();
      d.querySelector('header button').onclick=()=>ipc('window-close',null);
    }
    form.noValidate=true;
    let busy=false;
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy||ending)return;
      const action=e.submitter?.value||form.querySelector('[type=submit]')?.value;
      if(action==='logout')return end(null,true);
      const fields=Object.fromEntries(new FormData(form));
      if(action==='register'){
        fields.acceptance={};
        for(const key of Object.keys(documents)){
          if(!form.elements[key]?.checked){status.textContent=messages.CONSENT_REQUIRED;return}
          fields.acceptance[key]=true;
          delete fields[key];
        }
      }
      if(!current){
        for(const input of form.querySelectorAll('.mw-password input'))input.value='';
        form.oninput();
        const error=validate(fields,action==='register')||(action==='register'&&!form.profileDraft().name?'Введите публичный ник':'');
        if(error){status.textContent=error;return}
      }
      if(action==='link'&&!app.state.authed){status.textContent=messages.YANDEX;return}
      busy=true;status.textContent='Подключение…';
      for(const b of form.querySelectorAll('button,.mw-consents input'))b.disabled=true;
      try{
        const slide=d.classList.contains('mw-signin')&&!document.body.classList.contains('no-animations')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
        if(slide)d.classList.add('auth-moving');
        const result=await request(action,fields,form.profileDraft?.(),slide?async()=>{
          if(!d.open)return;
          d.classList.add('auth-depart');
          await Promise.race([d.getAnimations().filter(a=>a.animationName==='auth-depart').at(0)?.finished.catch(()=>{}),new Promise(resolve=>setTimeout(resolve,400))]);
        }:null);
        if(action==='me'){
          if(!result.localUid)throw Error('Не удалось восстановить Яндекс. Проверьте подключение и срок действия токена.');
          location.reload();return;
        }
        if(d.open){d.close();if(action==='link'||action==='unlink'||action==='username')open()}
      }catch(err){status.textContent=err.message}
      finally{d.classList.remove('auth-moving','auth-depart');busy=false;for(const b of form.querySelectorAll('button,.mw-consents input'))b.disabled=false}
    };
    d.onclose=()=>d.remove();document.body.append(d);d.showModal();
  }
  document.addEventListener('click',e=>{if(e.target.closest('[data-mw-user]'))open()});
  // A reload after logout isn't a new launch of the desktop window.
  const reloading=performance.getEntriesByType('navigation')[0]?.type==='reload';
  if(reloading)document.getElementById('startup-splash')?.classList.add('session-check');
  function skipReloadSplash(){
    if(!reloading)return;
    document.getElementById('startup-splash')?.remove();
    document.body.classList.remove('boot-pending');
  }
  let intro;
  function beforeSignIn(){
    return intro??=(async()=>{
      const prefs=await window.launchPreferences;
      for(const key of ['animations','startupAnimation','startupSound','winterMode','winterSnow','winterIntro','volume','uiTheme','accent','themeColors','themePreset','themeMode']){
        if(prefs?.[key]!=null)app.state.settings[key]=prefs[key];
      }
      document.body.classList.toggle('no-animations',prefs?.animations===false);
      if(prefs?.uiTheme)document.documentElement.dataset.uiTheme=prefs.uiTheme;
      if(prefs?.accent&&CSS.supports('color',prefs.accent))
        document.documentElement.style.setProperty('--auth-accent',prefs.accent);
      skipReloadSplash();
      try{await app.finishStartup()}
      catch{document.getElementById('startup-splash')?.remove()}
      const sky=document.createElement('div');
      sky.className='auth-sky';
      sky.setAttribute('aria-hidden','true');
      app.state.hooks.mountAuthWave?.(sky);
      document.body.append(sky);
      document.documentElement.classList.add('auth-form');
    })();
  }
  async function start(attempt=0){
    const restriction=localStorage.getItem('mw:restriction');
    if(restriction){
      try{
        const data=JSON.parse(restriction);
        if(data?.banned_until)return blocked(data);
      }catch{}
      localStorage.removeItem('mw:restriction');
    }
    try{await request('me',{localFirst:true})}
    catch(err){
      if(ending||accessDialog?.open)return;
      const warning=sessionStorage.getItem('mw:warning');
      if(err.message===messages.UNAUTHORIZED){
        await clearCache();
        await beforeSignIn();
        open(warning||'');
        return;
      }
      const d=modal=document.createElement('dialog');
      d.className='mw-access';
      d.innerHTML='<header><h2>Проверка сессии</h2><button class="small-button" aria-label="Закрыть">×</button></header><p role="status"></p><button class="small-button primary">Повторить проверку</button>';
      d.querySelector('p').textContent=err.message+' Повторим подключение автоматически.';
      d.querySelector('header button').onclick=()=>ipc('window-close',null);
      d.oncancel=e=>e.preventDefault();
      const retry=()=>{if(d.open&&!ending){d.close();start(attempt+1)}};
      const timer=setTimeout(retry,Math.min(30000,2000*2**attempt));
      d.lastElementChild.onclick=retry;
      d.onclose=()=>{clearTimeout(timer);d.remove()};
      document.body.append(d);d.showModal();
    }
  }
  start();
  setInterval(()=>{if(current&&!ending&&!accessDialog?.open)refresh()},60000);
  async function ticket(){
    await ready;
    if(!current){open();throw Error(messages.UNAUTHORIZED)}
    return (await request('ticket')).ticket;
  }
  // Session credentials never cross IPC. Each upgrade consumes a single-use ticket.
  function socket(url){
    let ws,closed=false;
    const proxy={get readyState(){return closed?3:ws?.readyState??0},send:m=>ws?.send(m),close(){closed=true;sockets.delete(proxy);ws?.close()}};
    sockets.add(proxy);
    (async()=>{
      await ready;
      if(closed)return;
      if(!current){sockets.delete(proxy);proxy.onclose?.({code:4003});return}
      const token=await ticket();
      if(closed)return;
      ws=new WebSocket(url,['meowwave',token]);
      ws.onopen=e=>{if(!closed)proxy.onopen?.(e)};
      ws.onclose=e=>{sockets.delete(proxy);if(!closed&&e.code===4003)refresh();if(!closed)proxy.onclose?.(e)};
      ws.onmessage=e=>{
        if(closed||e.data==='pong')return;
        let m;
        try{m=meowRoutes.rewriteJSON(JSON.parse(e.data))}catch{return}
        if(typeof m?.type!=='string')return;
        if(m.type==='account-block'){end(m.banned_until>Date.now()?{...m,error:'BANNED'}:null);return}
        if(m.type==='account-refresh'){refresh();return}
        proxy.onmessage?.(e,m);
      };
    })().catch(()=>{sockets.delete(proxy);if(!closed)proxy.onclose?.({code:current?1006:4003})});
    return proxy;
  }
  window.mwAccount={get privacy(){return privacy},setPrivacy,totalSeconds:()=>current?(prior+sessionTime())/1000:0,beforeStatsReset:()=>localStorage.setItem('volna:stats-offset',String(sessionTime())),rename:username=>request('username',{username}),offerLink,remember,get user(){return current},ticket,open,socket,ready,profileFetch,changed,initialized,get isHydrated(){return isHydrated},get theme(){return pick(current?.profile?.theme||{},skinKeys)},redeem:code=>request("redeem",{code}),logout:()=>end(null,true)};

  window.addEventListener('online',()=>{if(current&&!ending&&!accessDialog?.open)void refresh()});
  window.addEventListener('focus',()=>{if(current&&!accessDialog?.open&&Date.now()-checked>60000){refresh()}});
})();
