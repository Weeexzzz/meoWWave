'use strict';

window.meowModules.createUiDialogs = function createUiDialogs(mw) {
  function dialog(title, body, parent=document.body) {
    const node = document.createElement('dialog');
    node.className = 'desk-dialog';
    node.innerHTML = '<header><h2>'+mw.esc(title)+'</h2><button class="route" aria-label="Закрыть">'+mw.icon('close')+'</button></header>'+body;
    node.querySelector('header button').onclick = () => node.close();
    node.onclose = () => node.remove();
    parent.append(node);
    if(parent.id==='queue-drawer')node.show();else node.showModal();
    return node;
  }

  let lastProfileText,parsedProfile;
  function profile() {
    try {
      const raw=localStorage.getItem(mw.profileKey());
      if(raw!==lastProfileText){
        parsedProfile=JSON.parse(raw)||{};
        lastProfileText=raw;
      }
      return {...parsedProfile};
    } catch { return {}; }
  }

  function avatarSource(prefs,user) {
    if(prefs.photoSource==='none')return '';
    if(prefs.avatar && prefs.photoSource==='local')return prefs.avatar;
    let cached='';
    if(user?.uid)try{cached=localStorage.getItem(mw.avatarCacheKey())||''}catch{}
    return cached.startsWith('data:image/')?cached:user?.avatar||cached;
  }

  function paintAvatar() {
    const prefs=profile(), user=mw.state.authed && mw.state.user;
    const name=prefs.name || user?.name || 'Вход';
    window.meowNick = prefs.name || user?.name || '';
    const side = mw.$('#side-user-name'); if (side) side.textContent = window.meowNick || 'Вход';
    const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('').toUpperCase();
    const original=avatarSource(prefs,user);
    const src=meowRoutes.rewriteToProxy(original);
    const button=mw.$('#profile-card');
    mw.$('#side-user-name').textContent=name;
    button.title=name;
    button.setAttribute('aria-label','Профиль · '+name);
    for(const node of [mw.$('#side-avatar'),mw.$('.profile-dialog .account-avatar')]){
      if(!node)continue;
      if(src && node.firstElementChild?.getAttribute('src')===src)continue;
      node.style.backgroundImage='none';
      node.textContent=initials;
      if(!src)continue;
      const img=new Image();
      img.alt='';
      img.referrerPolicy='no-referrer';
      img.onerror=()=>{
        if(!node.contains(img))return;
        if(img.getAttribute('src')!==original && meowRoutes.publicImage(original)){img.src=original;return}
        node.textContent=initials;
      };
      img.src=src;
      node.replaceChildren(img);
    }
    mw.state.hooks.roomIdentityChanged?.();
  }

  function syncPhoto(force=false) {
    const user=mw.state.user;
    if(!mw.state.authed || !user?.uid) {mw.lastPhotoKey=null;return;}
    const key=mw.profileKey();
    if (!force && mw.lastPhotoKey===key) return;
    if (mw.syncInFlight?.user===user) return force ? mw.syncInFlight.job.then(()=>mw.state.user===user && syncPhoto(true)) : mw.syncInFlight.job;
    mw.lastPhotoKey=key;
    const job=(async()=>{
      try{
        if(force){
          const status=await mw.api.authStatus();
          if(mw.state.user!==user || !status?.authed || String(status.user?.uid)!==String(user.uid)) throw Error();
          Object.assign(user,status.user);
        }
        const remote=await mw.api.profilePhoto().catch(()=>null);
        const data=remote?.avatar ? remote : (user.avatar ? {uid:user.uid,avatar:user.avatar} : null);
        if(mw.state.user!==user || key!==mw.profileKey())return;
        if(!data || String(data.uid)!==String(user.uid))throw Error();
        if(data.avatar){
          let image;
          const urls=new Set([data.avatar,data.avatar.replace('/islands-200','/orig'),data.avatar.replace('avatars.yandex.net','avatars.mds.yandex.net').replace('/islands-200','/islands-middle')]);
          for(const url of urls){
            if(mw.state.user!==user)return;
            image=await mw.api.fetchImageDataUrl(url).catch(()=>null);
            if(image?.ok && image.dataUrl?.startsWith('data:image/'))break;
          }
          if(mw.state.user!==user || key!==mw.profileKey())return;
          if(image?.ok && image.dataUrl?.startsWith('data:image/'))data.avatar=image.dataUrl;
          else throw Error();
        }
        user.avatar=data.avatar;
        try {
          if(data.avatar) localStorage.setItem(mw.avatarCacheKey(),data.avatar);
          else localStorage.removeItem(mw.avatarCacheKey());
        }catch{}
        if(force)mw.toast(data.avatar?'Профиль обновлён':'В профиле нет фото');
        return true;
      }catch{
        if(!force)setTimeout(()=>{if(mw.state.user===user&&mw.lastPhotoKey===key)mw.lastPhotoKey=null},30000);
        if(force && mw.state.user===user) mw.toast('Фото профиля недоступно. Проверьте подключение и доступ к фото.',true);
      }finally{
        if(mw.state.user===user){
          paintAvatar();
          if(force && mw.$('.profile-dialog') && !mw.$('.profile-editor'))mw.hooks.openAccountModal();
        }
      }
    })();
    mw.syncInFlight={user,job};
    job.finally(()=>{if(mw.syncInFlight?.job===job)mw.syncInFlight=null;});
    return job;
  }

  function profileDialog(title,body,kind) {
    const node=dialog(title,body,kind==='profile-editor'?mw.$('#queue-drawer'):document.body);
    node.classList.add(kind);
    node.setAttribute('aria-label',title);
    const outside=e=>{
      const r=node.getBoundingClientRect();
      return e.target===node && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom);
    };
    let backdrop=false;
    node.onpointerdown=e=>{backdrop=outside(e)};
    node.onclick=e=>{if(backdrop && outside(e))node.close()};
    node.querySelector('[data-cancel]').onclick=()=>node.close();
    return node;
  }

  // Keep the crop in image pixels so resizing the editor never shifts the selection.
  function cropPhoto(bitmap,avatar,ratio,gif,apply) {
    const node=profileDialog(avatar?'Кадрирование аватара':'Кадрирование баннера',`
      <div class="crop-field"><canvas aria-label="Перетащите изображение для выбора области"></canvas></div>
      <label>Масштаб <input type="range" min="1" max="6" step="0.01" value="1"><span>100%</span></label>
      <p>Перетащите фото. Для масштаба используйте ползунок, колесо или два пальца.${gif?' GIF сохранится как неподвижный кадр.':''}</p>
      <output role="status"></output><footer><button data-cancel>Отмена</button><button class="commit">Сохранить</button></footer>`,'profile-crop');
    const canvas=node.querySelector('canvas'), ctx=canvas.getContext('2d');
    const slider=node.querySelector('input'), points=new Map();
    const base=Math.min(bitmap.width,bitmap.height*ratio);
    let zoom=1,x=(bitmap.width-base)/2,y=(bitmap.height-base/ratio)/2;
    canvas.width=avatar?512:Math.min(1600,Math.round(1600*ratio));
    canvas.height=Math.max(1,Math.round(canvas.width/ratio));
    canvas.classList.toggle('round',avatar);
    const clamp=(v,max)=>Math.max(0,Math.min(v,max));
    function paint(){
      const w=base/zoom,h=w/ratio;
      x=clamp(x,bitmap.width-w);y=clamp(y,bitmap.height-h);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(bitmap,x,y,w,h,0,0,canvas.width,canvas.height);
      slider.value=zoom;
      node.querySelector('label span').textContent=Math.round(zoom*100)+'%';
    }
    function move(scale,from,to=from){
      const next=Math.max(1,Math.min(6,scale));
      x+=base*(from.x/zoom-to.x/next);
      y+=base/ratio*(from.y/zoom-to.y/next);
      zoom=next;paint();
    }
    function point(e){
      const r=canvas.getBoundingClientRect();
      return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
    }
    function gesture(){
      const [a,b]=points.values();
      return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(.001,Math.hypot(a.x-b.x,(a.y-b.y)/ratio))}:{...a,d:1};
    }
    canvas.onpointerdown=e=>{
      if(e.button!==0||points.size>=2)return;
      canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,point(e));
    };
    canvas.onpointermove=e=>{
      if(!points.has(e.pointerId))return;
      const before=gesture();
      points.set(e.pointerId,point(e));
      const after=gesture();
      move(zoom*after.d/before.d,before,after);
    };
    canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>points.delete(e.pointerId);
    canvas.onwheel=e=>{e.preventDefault();move(zoom*Math.exp(-e.deltaY*.0015),point(e))};
    slider.oninput=()=>move(Number(slider.value),{x:.5,y:.5});
    node.querySelector('.commit').onclick=()=>{
      try{
        let data=canvas.toDataURL('image/webp',.94);
        if(data.length>1700000)data=canvas.toDataURL('image/webp',.76);
        if(data.length>1700000)throw Error();
        apply(data);node.close();
      }catch{node.querySelector('output').textContent='Не удалось сохранить кадр. Попробуйте другое фото.'}
    };
    node.addEventListener('close',()=>bitmap.close(),{once:true});
    paint();
  }

  function editProfile() {
    const currentKey=mw.profileKey(), draft=profile();
    const trigger=mw.$('.profile-edit');
    if(mw.$('#queue-drawer .profile-editor[open]'))return mw.hooks.closeDrawer();
    mw.hooks.toggleDrawer(trigger,'Оформить профиль',()=>{});
    let root=mw.$('.profile-dialog [data-room-privacy]');
    let banner=root.querySelector('.profile-banner'), avatar=root.querySelector('.account-avatar');
    const node=profileDialog('Оформить профиль',`
      <form><div class="edit-scroll">
        <fieldset class="edit-media"><legend>Изображения</legend>
          <div class="edit-banner profile-banner"></div><div class="edit-avatar"></div>
          <div class="edit-uploads">
            <div><button type="button" data-photo>Аватар</button><button type="button" data-remove-avatar aria-label="Удалить аватар" title="Удалить аватар">×</button></div>
            <div><button type="button" data-banner>Баннер</button><button type="button" data-remove-banner aria-label="Удалить баннер" title="Удалить баннер">×</button></div>
            <div class="edit-background"></div>
          </div>
          <label class="banner-effect">Размытие <span></span><input name="bannerBlur" type="range" min="0" max="24" step="1"></label>
          <label class="banner-effect">Затемнение <span></span><input name="bannerDim" type="range" min="0" max="60" step="1"></label>
          <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif">
        </fieldset>
        <fieldset class="edit-identity"><legend>Основная информация</legend>
          <label>Ник<input class="text-input" name="nickname" maxlength="48"></label>
          <label>Описание <textarea name="bio" maxlength="160" rows="2" placeholder="Расскажите о себе"></textarea></label>
          <small class="bio-count"></small>
        </fieldset>
        <fieldset><legend>Синхронизация и ссылка</legend>
          <div class="edit-buttons"><button type="button" data-refresh>Обновить</button><div data-link></div></div>
          <small>Чтобы обновить публичную версию, поделитесь профилем повторно.</small>
        </fieldset>
      </div>
      <output role="status"></output><footer><button type="button" data-cancel>Отмена</button><button class="commit">Сохранить</button></footer></form>`,'profile-editor');
    const find=s=>node.querySelector(s), form=find('form'), {nickname,bio}=form.elements;
    const file=find('[type=file]'), feedback=find('output'), refresh=find('[data-refresh]');
    const portrait=find('.edit-avatar'), art=find('.edit-banner');
    const removeAvatar=find('[data-remove-avatar]'),removeBanner=find('[data-remove-banner]');
    removeAvatar.onclick=()=>{draft.avatar='';draft.photoSource='none';preview()};
    removeBanner.onclick=()=>{
      draft.banner='';draft.bannerHidden=true;draft.bannerCropped=false;
      for(const input of effects)input.value=0;
      paintEffects();preview();
    };
    const club=()=>window.meowStore?.club?.() && window.meowStore.data.banner;
    root.mountProfileLink?.(find('[data-link]'));
    refresh.hidden=!mw.state.authed;
    const effects=[form.elements.bannerBlur,form.elements.bannerDim];
    function paintEffects(){
      const [blur,dim]=effects;
      art.style.setProperty('--banner-blur',blur.value+'px');
      art.style.setProperty('--banner-light',1-dim.valueAsNumber/100);
      blur.previousElementSibling.textContent=blur.value+' px';
      dim.previousElementSibling.textContent=dim.value+'%';
    }
    for(const input of effects)input.oninput=paintEffects;
    function preview(){
      const src=avatarSource(draft,mw.state.authed && mw.state.user);
      const bg=draft.bannerHidden?'':draft.banner||club();
      removeAvatar.hidden=!src&&!draft.avatar;
      removeBanner.hidden=!bg;
      for(const input of effects)input.closest('label').hidden=!bg;
      art.style.setProperty('--profile-art',bg?'url("'+bg+'")':'none');
      art.classList.toggle('cropped',!!draft.bannerCropped);
      art.style.aspectRatio=banner.clientWidth/Math.max(1,banner.clientHeight);
      portrait.classList.toggle('is-club',avatar.classList.contains('is-club'));
      portrait.style.setProperty('--club-ring',getComputedStyle(avatar).getPropertyValue('--club-ring'));
      portrait.textContent=(nickname.value.trim()||nickname.placeholder).slice(0,1).toUpperCase();
      if(src){
        const img=new Image();img.alt='';img.referrerPolicy='no-referrer';
        img.onerror=()=>img.remove();img.src=src;portrait.append(img);
      }
    }
    const observer=new ResizeObserver(()=>{art.style.aspectRatio=banner.clientWidth/Math.max(1,banner.clientHeight)});
    observer.observe(banner);
    node.addEventListener('close',()=>observer.disconnect());
    function fill(){
      for(const input of effects)input.value=draft[input.name]??0;
      paintEffects();
      nickname.value=draft.name||'';nickname.placeholder=mw.state.user?.name||'Гость';
      bio.value=draft.bio||'';bio.oninput();preview();
    }
    const extra=window.ProfileView.editor(form,draft);
    let settings,original;
    node.classList.add('pv-drawer');
    node.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();node.close()}e.stopPropagation()};
    function attach(){
      settings=root.querySelector('#panel-extras');
      original=settings.parentElement;
      find('.edit-scroll').append(settings);
      settings.hidden=false;
    }
    node.restoreSettings=()=>{if(settings&&node.contains(settings)){settings.hidden=true;original.append(settings)}};
    node.addEventListener('close',()=>{
      node.restoreSettings();
      if(mw.$('#queue-drawer').getAttribute('aria-label')==='Оформить профиль'&&!mw.$('#queue-drawer .profile-editor[open]'))mw.hooks.closeDrawer();
    });
    attach();
    bio.oninput=()=>find('.bio-count').textContent=bio.value.length+' / 160';
    fill();
    refresh.onclick=async()=>{
      refresh.disabled=true;refresh.textContent='Обновляем…';
      try{
        const ok=await mw.hooks.refreshProfile();
        if(currentKey!==mw.profileKey())return node.close();
        nickname.placeholder=mw.state.user?.name||'Гость';
        feedback.textContent=ok?'Профиль обновлён':'Не удалось обновить профиль';
        preview();
      }finally{refresh.disabled=false;refresh.textContent='Обновить'}
    };
    for(const key of ['avatar','banner']){
      find(key==='avatar'?'[data-photo]':'[data-banner]').onclick=()=>{
        file.value='';file.onchange=async()=>{
          const image=file.files[0];if(!image)return;
          feedback.textContent='';
          if(!/^image\/(png|jpeg|webp|gif)$/.test(image.type)||image.size>20*1024*1024){
            feedback.textContent='Выберите PNG, JPEG, GIF или WebP до 20 МБ';return;
          }
          let bitmap;
          try{
            bitmap=await createImageBitmap(image,{imageOrientation:'from-image'});
            if(!node.open||currentKey!==mw.profileKey())return bitmap.close();
            const ratio=key==='avatar'?1:banner.clientWidth/Math.max(1,banner.clientHeight);
            cropPhoto(bitmap,key==='avatar',ratio,image.type==='image/gif',data=>{
              draft[key]=data;
              if(key==='avatar')draft.photoSource='local';
              else {draft.bannerCropped=true;draft.bannerHidden=false}
              preview();
            });
          }catch{bitmap?.close();feedback.textContent='Не удалось открыть изображение'}
        };
        file.click();
      };
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      if(currentKey!==mw.profileKey())return node.close();
      for(const input of effects)draft[input.name]=input.valueAsNumber;
      draft.name=nickname.value.trim();draft.bio=bio.value.trim();
      if(form.saving)return;form.saving=true;
      try{await extra.commit(draft)}catch(err){feedback.textContent=err.message||String(err);form.saving=false;return}
      form.saving=false;if(!node.open||currentKey!==mw.profileKey())return;
      try{localStorage.setItem(currentKey,JSON.stringify(draft));window.mwAccount.changed()}
      catch{feedback.textContent='Недостаточно места для сохранения профиля';return}
      node.close();mw.app.updateAuthUI();mw.hooks.openAccountModal();
    };
  }

  return { cropPhoto, dialog, profile, paintAvatar, syncPhoto, editProfile };
};
