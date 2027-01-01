'use strict';
(() => {
  const app = window.__volnaApp;
  const {state, audio, api} = app;
  const open = document.getElementById('rooms-open');
  const dialog = document.createElement('section');
  dialog.id = 'rooms';
  dialog.setAttribute('aria-labelledby','room-heading');
  dialog.innerHTML = `
    <header><h1 class="page-title" id="room-heading">Комнаты</h1><button id="friends-open" type="button" class="small-button" aria-controls="queue-drawer" aria-expanded="false">Друзья</button></header>
    <p id="room-status" role="status"></p>
    <section id="room-start">
      <nav class="rm-tabs"><button type="button" aria-pressed="true" id="rm-browse">Лобби</button><button type="button" aria-pressed="false" id="rm-new">Создать</button></nav>

      <form><input class="text-input" aria-label="Код комнаты" placeholder="Код комнаты" maxlength="180" required autocomplete="off">
        <button class="small-button">Войти</button></form>
      <div class="rm-group" hidden><input class="text-input" id="rm-name" placeholder="Название и хэштеги" maxlength="42" aria-label="Название комнаты">
        <div class="rm-tags" role="group" aria-label="Хэштеги комнаты"></div>
        <div class="rm-custom"><input class="text-input" id="rm-tag" maxlength="42" aria-label="Свой хэштег" placeholder="#свой_хэштег" autocomplete="off"><button type="button" class="small-button" id="rm-add">Добавить</button></div>
        <label class="rm-limit">Лимит участников, включая вас<input class="text-input" id="rm-capacity" type="number" min="2" max="32" value="32" required></label>
        <label><input id="rm-public" type="checkbox"> Показывать всем в лобби</label>
        <button class="small-button primary" id="room-create">Создать комнату</button></div>
      <b>Открытые комнаты</b><div id="rm-listing"></div>
      <div class="rm-now"><span class="rm-now-art">♫</span><span><small>Сейчас у тебя играет</small><b></b><small></small></span></div>
      <div class="rm-steps"><div><i>1</i><b>Создай комнату</b><small>Добавь хэштеги и укажи лимит</small></div><div><i>2</i><b>Позови друзей</b><small>Отправь код или нажми «Пригласить»</small></div><div><i>3</i><b>Слушайте вместе</b><small>Один трек у всех и общий чат</small></div></div>
    </section>
    <section id="room-live" hidden>
      <div class="room-row"><b id="rm-title"></b><span id="rm-mode"></span></div>
      <div class="room-row"><strong id="room-code"></strong><button class="small-button" id="room-copy">Копировать код</button><button class="small-button" id="rm-invite">Пригласить</button></div>
<div id="rm-roster"><h3>Участники</h3><p id="room-people"></p><div id="rm-requests"></div><div id="rm-members"></div></div><dialog id="rm-person" aria-label="Профиль участника"></dialog>
      <div id="rm-chat"><h3>Чат</h3>
        <div id="rm-log" role="log"></div>
        <form><input class="text-input" placeholder="Сообщение" aria-label="Сообщение" maxlength="240" required><button class="small-button">Отправить</button></form>
      </div>
      <details id="rm-edit"><summary>Настройки комнаты</summary>
        <input id="rm-rename" class="text-input" maxlength="42" aria-label="Название комнаты">
        <label class="rm-limit">Лимит участников, включая вас<input class="text-input" id="rm-max" type="number" min="2" max="32" value="32" required></label>
        <label><input id="rm-list" type="checkbox"> Показывать всем в лобби</label>
        <button class="small-button" id="rm-update">Применить</button>
      </details>
      <label class="room-row">Управляет только хост<input type="checkbox" class="switch"></label>
      <button id="room-leave" class="small-button" aria-label="Выйти из комнаты">Выйти</button>
    </section>
`;

  const el = selector => dialog.querySelector(selector) || document.querySelector('#queue-drawer .pv-library')?.querySelector(selector);
  const input = el('form input'), lock = el('.switch');
  const unavailable = 'Трек недоступен в вашем режиме';
  let code='', socket, peer='', room, retry, attempt=0, pingTimer, timeout, syncTimer, sendTimer, restoreTimer;
  let clockOffset=0, offsets=[], failed='', pendingPing, applyingRemoteState=false, generation=0;
  let remoteEntry, internalSeek, localSpeed, baseSpeed, message='', correcting=false, dirty=false;
  const host = () => !!room && peer===room.hostId;
  const locked = () => !!room && !host() && room.hostOnlyControl;
  const trackKey = () => String(state.current?.id ?? '');
  const target = () => Math.max(0,room.positionMs + (room.isPlaying ?
    (Date.now()+clockOffset-room.updatedAt)*room.speed : 0));
  const position = () => Math.min(target()/1000, audio.duration || Infinity);
  function endpoint() {
    try {
      const url = new URL(state.roomsWsUrl);
      if (url.username || url.password || url.search || url.hash) return '';
      if (url.protocol!=='wss:' && !(url.protocol==='ws:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) return '';
      return url.href.replace(/\/+$/,'').replace(/\/ws$/,'');
    } catch { return ''; }
  }
  const avatars=['🌊','🍊','🌿','🌙','🎧','🎸','🪐','❄️'];
  const esc=x=>app.escapeHtml(String(x??''));
  const storageKey=()=> 'meow.rooms.v2.'+(window.mwAccount?.user?.id || state.user?.uid || 'guest');
  let profile,profileKey,joinedAt=0,played='',creating=false,people=[],lobby,refresh,selected='';
  const covers=new Map();
  function save() {
    try {localStorage.setItem(profileKey,JSON.stringify(profile))} catch {}
  }
  function loadProfile(){
    if (profileKey===storageKey()) return;
    profileKey=storageKey();
    let data;
    try {data=JSON.parse(localStorage.getItem(profileKey))} catch {}
    if(!data&&state.user?.uid&&window.mwAccount?.user?.id){
      try{data=JSON.parse(localStorage.getItem('meow.rooms.v2.'+state.user.uid))}catch{}
    }
    profile={nick:'Слушатель',avatar:0,status:'',visible:false,chime:true,
      stats:{since:Date.now(),tracks:0,created:0,seconds:0},...data};
    profile.friends??={};
    profile.open??=profile.sync!==false;
    Object.assign(profile,window.mwAccount?.privacy);
    save();
  }
  function countTime(){
    if (!joinedAt) return;
    const now=Date.now();
    profile.stats.seconds+=Math.floor((now-joinedAt)/1000);
    joinedAt=now;save();
  }
  let lastProfile='', refreshIdentity;
  const store=window.meowStore;
  const images=new WeakMap();
  function thumbnail(img,size,max){
    if (!img?.complete || !img.naturalWidth) return '';
    const key=img.currentSrc+'|'+size;
    const cache=images.get(img) || new Map();
    if(cache.has(key)) return cache.get(key);
    try {
      const canvas=document.createElement('canvas');
      const side=Math.min(img.naturalWidth,img.naturalHeight);
      for(const q of [.87,.7,.5,.36]){
        canvas.width=canvas.height=size;
        canvas.getContext('2d').drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,size,size);
        const data=canvas.toDataURL('image/webp',q);
        if(data.length<=max && data.startsWith('data:image/webp;')){
          cache.set(key,data);images.set(img,cache);return data;
        }
        size=Math.floor(size*.81);
      }
    } catch { /* Cross-origin photos are retried when the local avatar cache is ready. */ }
    return '';
  }
  function identity(explicit=false){
    const {nick,avatar,visible,stats}=profile;
    const basic={nick,status:state.hooks.localProfile?.()?.bio||'',avatar,stats:visible?stats:null};
    if(!explicit&&!profile.open)return {nick:window.meowNick||state.user?.name||nick,closed:true};
    const look=store?.nick() || {};
    const img=document.querySelector('#side-avatar img');
    const mark=document.querySelector('#side-user-name')?.closest('button')?.nextElementSibling;
    const badge=mark?.matches('.rw-mark')?mark.querySelector('img'):document.querySelector('#profile-card .rw-mark img');
    const display=state.hooks.localProfile?.()?.name || window.meowNick || (state.authed && state.user?.name) || nick;
    return {...basic,view:window.ProfileView.publicData(profile.music,profile.link?.id,profile.hours),music:!!profile.music,linked:true,nick:display,photo:thumbnail(img,128,11000),thumb:thumbnail(img,36,1500),
      plus:!!(state.authed && state.user?.plus),club:!!look.club,
      font:look.font||'',gradient:look.gradient?store.data.gradient:'',effect:look.effect||'',
      badge:look.badge?.name || '',mark:look.badge?thumbnail(badge,56,3500):''};
  }
  function shareProfile(){
    countTime();
    const data=identity();
    const signature=JSON.stringify(data);
    if(signature===lastProfile)return;
    lastProfile=signature;
    send({type:'profile',...data});
  }
  function identityChanged(){
    if(profileReady)directory.refresh();
    if(pendingRoom)queueMicrotask(enterPending);
    if(!joinedAt && !dialog.isConnected)return;
    clearTimeout(refreshIdentity);
    refreshIdentity=setTimeout(()=>{
      if(!joinedAt && !dialog.isConnected)return;
      loadProfile();
      if(joinedAt)shareProfile();

    },120);
  }
  state.hooks.roomIdentityChanged=identityChanged;
  store?.on(identityChanged);
  document.addEventListener('load',e=>{
    if(e.target.matches?.('#side-avatar img,.rw-mark img')) identityChanged();
  },true);
  function webp(src){
    return typeof src==='string' && /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(src);
  }
  const face=m=>'<span class="rm-face" title="'+esc(m.nick)+'">'+(webp(m.photo)?
    '<img src="'+m.photo+'" alt="">':m.linked?esc(m.nick.trim().slice(0,1).toUpperCase()):avatars[m.avatar%8])+'</span>';
  function nameplate(m){
    return '<span class="rm-nick">'+esc(m.nick)+'</span>'+
      (webp(m.mark)?'<img class="rm-mark" src="'+m.mark+'" title="'+esc(m.badge)+'" alt="">':'');
  }
  function styleNick(root,m){
    const el=root?.querySelector('.rm-nick');
    if(!el || !store || !window.meowRewards?.dress)return;
    const {fonts,gradients,effects}=store.cat;
    const has=(map,key)=>Object.prototype.hasOwnProperty.call(map,key);
    window.meowRewards.dress(el,{
      gradient:has(gradients,m.gradient)?gradients[m.gradient]:m.colors?.length?{colors:m.colors}:null,
      effect:has(effects,m.effect)?m.effect:'',
      font:m.font==='plain'||has(fonts,m.font)?m.font:''
    });
  }
  const categories=['Любимое','Плейлисты','Альбомы','Артисты','Награды'];
  function records(i){
    if(i===4){
      const badges=(store?.allBadges?.()||[]).filter(b=>store.owns('badge',b.id)).map(b=>b.name+' — '+b.text);
      return badges.concat((store?.cat.achievements||[]).filter(a=>store.completed(a.id)).map(a=>a.name+' — '+a.text));
    }
    return [state.likes,state.playlists,state.library?.albums,state.library?.artists][i]||[];
  }
  function title(row){
    return (typeof row==='string'?row:[row.title&&row.title!=='Без названия'?row.title:row.name||row.title,row.artist].filter(Boolean).join(' · ')).slice(0,240);
  }
  let cachedBanner='',bannerTask;
  async function banner(){
    const prefs=state.hooks.localProfile?.();
    if(prefs?.bannerHidden)return '';
    const src=prefs?.banner || (store?.club?.()&&store.data.banner);
    if(!src || !src.startsWith('data:image/'))return '';
    if(src!==cachedBanner){
      cachedBanner=src;
      bannerTask=(async()=>{
        const img=new Image();img.src=src;await img.decode();
        const canvas=document.createElement('canvas');
        for(const limit of [1280,960,720,480,320]){
          const scale=Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight));
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
          canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
          const result=canvas.toDataURL('image/webp',.8);
          if(result.length<=90000)return result;
        }
        return '';
      })().catch(()=>'');
    }
    return bannerTask;
  }
  // Only public catalog identifiers and artwork paths cross the room boundary.
  function catalogId(item,index){
    const value=index===1?(state.hooks.playlistKey(item)||(item.kind&&state.user?.uid?state.user.uid+':'+item.kind:'')):String(item.id||'');
    return validId(value,index)?value:'';
  }
  function validId(id,index){
    if(typeof id!=='string')return false;
    if(index===1)return /^\d{1,20}:\d{1,20}$/.test(id);
    return /^\d{1,20}$/.test(id)||((index===0||index===3)&&/^au_[a-zA-Z0-9_-]{1,63}$/.test(id))||
      (index===0&&/^sp_[a-zA-Z0-9]{22}$/.test(id));
  }
  function artworkPath(item){
    const url=String(item.cover?.uri||item.cover||item.image||item.coverUri||item.ogImage||'');
    const match=url.match(/^(?:https?:\/\/|\/\/)?avatars\.(?:mds\.)?yandex\.(?:net|ru)\/(get-music-content|get-music-user-playlist|get-music-artist-pics|get-music-playlist)\/([a-z0-9._/-]{1,200})\/[^/?#]+/i);
    if(!match||match[2].includes('..'))return '';
    return match[1]==='get-music-content'?match[2]:match[1]+'/'+match[2];
  }
  function lookupTrack(trackId){
    const source=trackId.startsWith('sp_')?'spotify':trackId.startsWith('au_')?'audius':'yandex';
    return api.roomTrack({trackId,source}).then(result=>{
      if(!result?.ok||String(result.track?.id)!==trackId)throw Error();
      return result.track;
    });
  }
  state.hooks.profileTrack=lookupTrack;state.hooks.profileLocked=locked;
  window.addEventListener('pv-change',identityChanged);
  let cardRequest=0;
  async function openCard(card,index,id,text){
    const request=++cardRequest;
    if(!validId(id,index)){
      showMember('');return app.performSearch(text.replaceAll(' · ',' '));
    }
    try{
      if(index!==0){
        showMember('');
        return await [null,state.hooks.openPlaylist,state.hooks.openAlbum,state.hooks.openArtist][index](id);
      }
      if(locked())return notify('Управляет только хост');
      card.disabled=true;
      const track=await lookupTrack(id);
      if(!card.isConnected||request!==cardRequest||locked())return;
      if(track.available===false)throw Error();
      showMember('');
      await app.playTrack(track,[track],{force:true,keepOrder:true});
    }catch{if(request===cardRequest)notify(index?'Не удалось открыть раздел':'Трек недоступен в вашем режиме')}
    finally{card.disabled=false}
  }
  // Recover missing art only for visible cards, with bounded parallelism.
  const pendingArt=new Map();
  let activeArt=0;
  async function nextArt(){
    while(activeArt<3&&pendingArt.size){
      const [card,job]=pendingArt.entries().next().value;
      pendingArt.delete(card);
      if(!card.isConnected)continue;
      activeArt++;
      try{await job()}catch{}finally{activeArt--}
    }
  }
  const visibleArt=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const card=entry.target;
      if(!entry.isIntersecting)continue;
      visibleArt.unobserve(card);
      pendingArt.set(card,card.loadArt);
    }
    nextArt();
  });
  function musicCard(card,index,id,cover,text){
    const [title,...artists]=text.split(' · ');
    card.type='button';card.title=text;
    card.innerHTML='<span>'+app.icon(['note','library','grid','mic'][index])+'</span><strong>'+esc(title)+'</strong><small>'+esc(artists.join(' · '))+'</small>';
    card.onclick=()=>openCard(card,index,id,text);
    const img=new Image();img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';
    function recover(){
      if(!validId(id,index)||!card.isConnected||!selected)return;
      card.loadArt=async()=>{
        if(!card.isConnected)return;
        const data=index===0?null:(await [null,api.getPlaylist,api.getAlbum,api.getArtist][index](id))?.value;
        const item=index===0?await lookupTrack(id):data?.[['','playlist','album','artist'][index]];
        const src=item?.cover||item?.image||data?.tracks?.find(t=>t.cover)?.cover;
        if(card.isConnected&&/^https:\/\//.test(src)&&src!==img.src){img.loading='eager';img.src=src}
      };
      visibleArt.observe(card);
    }
    img.onload=()=>{if(card.isConnected)card.firstChild.replaceChildren(img)};
    if(cover&&/^[a-z0-9._/-]{1,240}$/i.test(cover)&&!cover.includes('..')){
      const path=cover.startsWith('get-music-')?cover:'get-music-content/'+cover;
      const src='https://avatars.yandex.net/'+path+'/200x200';
      const fallback=[src,'https://avatars.mds.yandex.net/'+path+'/600x600'];
      img.onerror=()=>{
        if(fallback.length){img.src=fallback.shift();return}
        img.remove();img.onerror=null;recover();
      };
      img.loading='lazy';card.firstChild.append(img);
      img.src=meowRoutes.rewriteToProxy(src);
    }else queueMicrotask(recover);
  }
  async function answer(m){
    const owner=profileKey,session=socket;
    const allowed=()=>profile.open && owner===storageKey() && session===socket && (m.index>=4 || profile.music);
    if(!allowed())return;
    const out={type:'section',to:m.from,index:m.index,offset:m.offset};
    if(m.index===5){
      out.banner=await banner();
      out.medals=(store?.allBadges()||[]).filter(b=>store.owns('badge',b.id)).slice(0,6).map(b=>b.name);
    }
    else{
      if(m.index<4)await state.hooks.roomLibrary?.();
      if(!allowed())return;
      const rows=records(m.index);
      const page=rows.slice(m.offset,m.offset+100);
      out.rows=page.map(title);
      if(m.index<4){
        out.ids=page.map(item=>catalogId(item,m.index));
        out.covers=page.map(artworkPath);
      }
      out.more=rows.length>m.offset+100;
    }
    if(allowed())send(out);
  }
  let tab=-1,offset=0;
  function readSection(index,start=0){
    if(!selected)return;
    if(index!==5){
      tab=index;offset=start;
      if(!start){el('.rm-tab-content').scrollTop=0;visibleArt.disconnect();pendingArt.clear();el('#rm-results').replaceChildren()}
      el('#rm-more').hidden=true;
      el('#rm-section').textContent=categories[index];
      el('#rm-results').classList.toggle('rm-gallery',index===4);
      el('#rm-results').classList.toggle('profile-tracks',index<4);
      const collection=index>=1&&index<=3;
      el('#rm-library').hidden=!collection&&el('#rm-sections').dataset.music==='true';
      for(const b of el('#rm-library').children)b.setAttribute('aria-pressed',String(+b.dataset.index===index));
      el('#rm-empty').textContent='Загрузка…';
      const current=selected;
      setTimeout(()=>{
        if(current===selected && tab===index && offset===start && el('#rm-empty')?.textContent==='Загрузка…')
          el('#rm-empty').textContent='Нет ответа. Обновите приложение у обоих участников или повторите попытку.';
      },9000);
    }
    if(sharedMember?.id===selected){
      const m=sharedMember;
      const rows=m.lists[index]||[];
      const slice=list=>list?.slice(start,start+100);
      section({from:selected,index,offset:start,rows:slice(rows),more:rows.length>start+100,
        banner:m.banner,medals:(m.awards||[]).slice(0,6).map(a=>a.name),
        ids:slice(m.ids?.[index]),covers:slice(m.covers?.[index])});
      return;
    }
    send({type:'read',to:selected,index,offset:start});
  }
  let awardViewer;
  const rewardScene=()=>import('../rewards/scene.mjs');
  function awardInfo(name){
    return store?.allBadges?.().find(b=>b.name===name);
  }
  async function inspectAward(name,description,award=awardInfo(name)){
    if(!award?.model)return;
    awardViewer?.close();
    const modal=document.createElement('dialog');
    awardViewer=modal;
    modal.className='mw-qr rm-award-view';
    modal.innerHTML='<header><b></b><button type="button" aria-label="Закрыть" class="small-button">✕</button></header><canvas></canvas><p></p>';
    modal.querySelector('b').textContent=name;
    modal.querySelector('p').textContent=description;
    let viewer;
    modal.querySelector('button').onclick=()=>modal.close();
    modal.onclose=()=>{viewer?.destroy();modal.remove();if(awardViewer===modal)awardViewer=null};
    document.body.append(modal);modal.showModal();
    try{
      const scene=await rewardScene();
      if(!modal.open)return;
      viewer=await scene.showAward(modal.querySelector('canvas'),award.model,award.color,state.settings.animations===false);
      if(!modal.open)viewer.destroy();
    }catch{
      const img=new Image();img.src=award.image||'';
      if(award.model==='kotik')img.src='rewards/thumbs/kotik-9adcff.webp';
      else if(award.model&&award.color)img.src='rewards/thumbs/'+award.model+'-'+award.color.slice(1).toLowerCase()+'.webp';
      img.alt=name;modal.querySelector('canvas').replaceWith(img);
    }
  }
  function section(m){
    if(!selected||m.from!==selected)return;
    if(m.index===5){
      const hero=el('#rm-cover');
      hero.style.setProperty('--profile-art',webp(m.banner)?'url("'+m.banner+'")':'none');
      const row=el('#rm-person .profile-medals');
      const featured=(sharedMember?.id===selected?sharedMember:people.find(p=>p.id===selected))?.view?.featured;
      const names=Array.isArray(featured)?featured.map(id=>store.cat.badges[id]?.name).filter(Boolean):m.medals||[];
      const key=JSON.stringify(names.slice(0,5));
      if(row.dataset.medals===key)return;
      row.dataset.medals=key;
      row.replaceChildren();
      for(const name of names.slice(0,5)){
        const b=awardInfo(name);
        if(!b?.model)continue;
        const btn=document.createElement('button'),img=new Image();
        btn.title=name;btn.setAttribute('aria-label',name);btn.append(img);row.append(btn);
        btn.onclick=()=>inspectAward(name,b.text);
        const src=window.meowRewards.thumb(b);
        if(src)img.src=src;
        else window.meowRewards.picture(b).then(url=>img.src=url).catch(()=>btn.remove());
      }
      return;
    }
    if(tab!==m.index||offset!==m.offset)return;
    const list=el('#rm-results');
    for(const [index,text] of m.rows.entries()){
      const [name,...desc]=text.split(' — ');
      const award=tab===4 && awardInfo(name);
      const row=document.createElement(award?.model?'button':tab===4?'details':'button');
      if(award?.model){
        const icon=new Image();icon.alt='';icon.loading='lazy';
        row.append(icon,name);row.title=desc.join(' — ');
        row.onclick=()=>inspectAward(name,row.title);
        rewardScene().then(scene=>{if(row.isConnected)icon.src=scene.thumbnail(award.model,award.color)}).catch(()=>icon.remove());
      }else if(tab===4){
        const label=document.createElement('summary');label.textContent=name;row.append(label,desc.join(' — '));
      }else musicCard(row,tab,m.ids?.[index],m.covers?.[index],text);
      if(tab===0&&validId(m.ids?.[index],0)){
        const box=document.createElement('div');box.className='pv-cell';
        const like=document.createElement('button');like.className='pv-like';like.innerHTML=app.icon('heart');
        like.title='Добавить в любимое';like.setAttribute('aria-label',like.title);
        const id=m.ids[index];
        like.disabled=state.likes.some(t=>String(t.id)===id);
        like.onclick=async()=>{if(!state.likes.some(t=>String(t.id)===id))await window.ProfileView.play({target_id:id},'like');like.disabled=state.likes.some(t=>String(t.id)===id)};
        box.append(row,like);list.append(box);
      }else list.append(row);
    }
    offset+=100;
    el('#rm-empty').textContent=list.childElementCount?'':'Здесь пока пусто';
    el('#rm-more').hidden=!m.more;
  }
  function notify(text){window.mwNotify?.('🎧',text,'','rooms')}
  const webBase=()=>endpoint().replace(/^ws/,'http');
  const publicLink=path=>meowRoutes.rewriteToProxy(webBase()+path);
  // A launch argument can select a published snapshot, never a remote host.
  let sharedRequest,sharedMember,profileReady=false;
  function openSharedProfile(id){
    if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id))return;
    if(!endpoint())return app.toast('Сервер профилей не настроен',true);
    state.profilePeer='profile:'+id;
    if(state.view==='member'){app.setActiveNav('member');app.renderCurrentView()}
    else app.switchView('member');
  }
  async function loadSharedProfile(id,body){
    const controller=sharedRequest=new AbortController();
    try{
      const response=await window.mwAccount.profileFetch(webBase()+'/profiles/'+id,{signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store'});
      if(!response.ok){body.textContent='Профиль недоступен. Возможно, ссылка отозвана.';return}
      const m=await response.json();
      if(controller.signal.aborted||!body.isConnected)return;
      sharedMember={...m,id:'profile:'+id,status:m.bio,linked:true,music:m.lists.slice(0,4).some(Array.isArray)};
      showMember(sharedMember.id);
    }catch{body.textContent='Не удалось загрузить профиль. Проверьте подключение.'}
  }
  async function takeProfile(){
    if(!profileReady)return;
    try{await openSharedProfile(await window.__TAURI__.core.invoke('take_profile',{}))}
    catch{app.toast('Не удалось открыть ссылку профиля',true)}
  }
  let pendingRoom='', publicEntry=false, discordRoom=null;
  state.hooks.discordRoom=()=>discordRoom;
  function setDiscordRoom(next){
    if(JSON.stringify(discordRoom)===JSON.stringify(next))return;
    discordRoom=next;
    app.updateDiscord(undefined,!next);
  }
  function enterPending(){
    if(!pendingRoom||!profileReady||!state.booted||!(state.authed||state.guest))return;
    const value=pendingRoom;
    pendingRoom='';
    open.click();
    if(!endpoint())return notify('Сервер комнат не настроен');
    if(code!==value)join(value,false,true);
  }
  async function takeRoom(){
    if(!profileReady)return;
    try{
      const value=await window.__TAURI__.core.invoke('take_room',{});
      if(typeof value!=='string'||!/^[A-Z0-9]{6}$/.test(value))return;
      pendingRoom=value;
      enterPending();
    }catch{notify('Не удалось открыть приглашение')}
  }
  const roomSubscribed=window.__TAURI__?.event?.listen('room-pending',takeRoom);
  const subscribed=window.__TAURI__?.event?.listen('profile-pending',takeProfile);
  state.hooks.profileReady=async()=>{
    await Promise.all([subscribed,roomSubscribed]);
    profileReady=true;directory.start();
    await Promise.all([takeProfile(),takeRoom()]);
  };

  async function revoke(p){
    if(!p.link)return;
    const r=await window.mwAccount.profileFetch(webBase()+'/profiles/'+p.link.id,{method:'DELETE',headers:{'X-Account-Ticket':await window.mwAccount.ticket(),'X-Revoke':p.link.secret}});
    if(!r.ok&&r.status!==404)throw Error();
    delete p.link;
    if(p===profile)save();
  }
  function showQR(url,member){
    const modal=document.createElement('dialog');
    modal.className='mw-qr profile-qr';
    modal.innerHTML='<header><b>QR-код профиля</b><button type="button" class="small-button" aria-label="Закрыть">✕</button></header>'+
      '<canvas aria-label="Ссылка на профиль"></canvas><strong></strong><div class="qr-tools"></div><div id="qr-colors" hidden></div>';
    const qr=window.qrcode(0,'H');
    qr.addData(url);qr.make();
    const canvas=modal.querySelector('canvas'),size=qr.getModuleCount(),cell=14;
    canvas.width=canvas.height=(size+8)*cell;
    const ctx=canvas.getContext('2d'),mid=canvas.width/2;
    const tools=modal.querySelector('.qr-tools');
    tools.innerHTML=`
      <button type="button" class="small-button qr-palette" aria-label="Цвета QR-кода" title="Цвета QR-кода" aria-expanded="false" aria-controls="qr-colors">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M12 3a9 9 0 0 0 0 18c2 0 2.4-1.6 1.4-3.1-1.1-1.7.1-3.4 2-3.4H18c2 0 3-1.5 3-3.5 0-4.4-4.3-8-9-8Z"/>
          <path stroke-linecap="round" stroke-width="2.8" d="M7 13h0M8.5 8.5h0M13 7h0M17 10h0"/>
        </svg>
      </button>
      <button type="button" class="small-button primary qr-save">Сохранить PNG</button>`;
    const palette=tools.querySelector('.qr-palette'),panel=modal.querySelector('#qr-colors');
    panel.innerHTML='<label>QR-код<input type="color" name="ink"></label><label>Фон<input type="color" name="paper"></label>';
    palette.onclick=()=>{
      panel.hidden=!panel.hidden;
      palette.setAttribute('aria-expanded',String(!panel.hidden));
    };
    const [ink,paper]=panel.querySelectorAll('input');
    ink.value=localStorage.getItem('meoWWave:qr-color')||'#12141c';
    paper.value=localStorage.getItem('meoWWave:qr-paper')||'#ffffff';
    const nick=member?.nick||window.meowNick||state.user?.name||'Слушатель';
    modal.querySelector('strong').textContent=nick;
    const avatar=new Image();
    // Build the transparent module mask once per profile link.
    const mask=document.createElement('canvas');
    mask.width=mask.height=canvas.width;
    const shape=mask.getContext('2d');
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      if(!qr.isDark(y,x))continue;
      const finder=(x<7&&y<7)||(x>=size-7&&y<7)||(y>=size-7&&x<7);
      shape.roundRect((x+4)*cell,(y+4)*cell,cell,cell,finder?0:3);
    }
    shape.fill();
    let frame=0;
    function draw(){
      frame=0;
      const start=ink.value;
      ctx.fillStyle=start;ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.globalCompositeOperation='destination-in';
      ctx.drawImage(mask,0,0);
      ctx.globalCompositeOperation='destination-over';
      ctx.fillStyle=paper.value;ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.globalCompositeOperation='source-over';
      const radius=Math.floor(size*.083)*cell;
      ctx.save();ctx.translate(mid,mid);
      ctx.beginPath();ctx.arc(0,0,radius+cell*.65,0,Math.PI*2);ctx.fillStyle=paper.value;ctx.fill();
      ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.clip();
      ctx.fillStyle=start;ctx.fillRect(-radius,-radius,2*radius,2*radius);
      if(avatar.naturalWidth){
        const w=avatar.naturalWidth,h=avatar.naturalHeight,d=Math.min(w,h);
        ctx.drawImage(avatar,(w-d)/2,(h-d)/2,d,d,-radius,-radius,radius*2,radius*2);
      }else{
        ctx.fillStyle='white';ctx.font='bold '+radius+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(Array.from(nick)[0].toUpperCase(),0,0);
      }
      ctx.restore();
    }
    panel.oninput=()=>{if(!frame)frame=requestAnimationFrame(draw)};
    panel.onchange=()=>{
      localStorage.setItem('meoWWave:qr-color',ink.value);
      localStorage.setItem('meoWWave:qr-paper',paper.value);
    };
    tools.querySelector('.qr-save').onclick=()=>{
      if(frame){cancelAnimationFrame(frame);draw()}
      canvas.toBlob(blob=>{
        if(!blob)return;
        const link=document.createElement('a');
        link.download='meoWWave-profile.png';
        link.href=URL.createObjectURL(blob);
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      });
    };
    const img=member?(member.photo?{src:member.photo}:null):document.querySelector('.profile-dialog .account-avatar img,#side-avatar img');
    if(img){
      avatar.onload=draw;
      if(!img.src.startsWith('data:'))avatar.crossOrigin='anonymous';
      avatar.src=img.src;
    }
    draw();
    modal.querySelector('button').onclick=()=>modal.close();
    modal.onclose=()=>{cancelAnimationFrame(frame);avatar.onload=null;modal.remove()};
    document.body.append(modal);modal.showModal();
  }
  async function publishPage(button,feedback,asQR){
    const p=profile,key=profileKey;
    button.disabled=true;
    try{
      if(!endpoint()||key!==storageKey())throw Error();
      const music=p.music,openAtStart=p.open;
      feedback.textContent='Создаём ссылку…';
      if(p.music)await state.hooks.roomLibrary?.();
      const old=p.link;
      const bg=await banner();
      if(p!==profile||key!==storageKey())throw Error();
      const me=identity(true);
      const awards=(store?.allBadges?.()||[]).filter(b=>b.model && store.owns('badge',b.id)).map(({name,model,color})=>({name,model,color}));
      const library=music?[0,1,2,3].map(records):[];
      const ids=library.map((items,i)=>items.map(item=>catalogId(item,i)));
      const covers=library.map(items=>items.map(artworkPath));
      const payload={view:me.view,ids,covers,font:me.font,effect:me.effect,gradient:me.gradient,stats:me.stats,awards,permanent:true,bio:me.status,mark:me.mark,nick:me.nick,photo:me.photo,plus:me.plus,club:me.club,badge:me.badge,banner:bg,
        colors:store?.nick()?.gradient?.colors,lists:categories.map((_,i)=>i===4||p.music?records(i).map(title):null)};
      const body=JSON.stringify(payload);
      let r=old && await window.mwAccount.profileFetch(webBase()+'/profiles/'+old.id,{method:'PUT',body,headers:{'X-Account-Ticket':await window.mwAccount.ticket(),'X-Revoke':old.secret}});
      if(!r||r.status===404)r=await window.mwAccount.profileFetch(webBase()+'/profiles',{method:'POST',body,headers:{'X-Account-Ticket':await window.mwAccount.ticket()}});
      if(!r.ok)throw Error();
      p.link={id:old?.id,...await r.json()};
      if(key!==storageKey()||p!==profile||music!==p.music||openAtStart!==p.open){await revoke(p);feedback.textContent='Параметры изменились, создайте ссылку повторно';return}
      save();
      const url=publicLink('/profile#')+p.link.id;
      if(asQR){showQR(url);feedback.textContent='QR-код готов'}
      else {feedback.textContent=(await api.copyText(url))?.ok?'Ссылка скопирована':url;if(feedback.textContent!==url)app.toast('Скопировано')}
    }catch{feedback.textContent='Не удалось создать ссылку. Проверьте сеть и размер коллекции.'}
    finally{button.disabled=false}
  }
  function privacy(root){
    loadProfile();
    if(!root)return;
    const p=profile,feedback=root.querySelector('[data-feedback]');
    const share=root.querySelector('[data-share]');
    const qr=document.createElement('button');
    qr.type='button';qr.className='small-button';qr.textContent='QR-код';share?.after(qr);
    const revokeButton=root.querySelector('[data-revoke]')||document.createElement('button');
    revokeButton.type='button';revokeButton.dataset.revoke='';revokeButton.textContent='Отозвать ссылку';
    const scope=root.querySelector('[data-scope]');
    root.mountProfileLink=container=>{
      container.replaceChildren(revokeButton);
      container.closest('dialog').addEventListener('close',()=>revokeButton.remove(),{once:true});
      refresh();
    };
    function refresh(){
      revokeButton.hidden=!p.link || !!p.link.until && p.link.until<Date.now();
      const section=revokeButton.closest('[data-link]');
      if(section)section.dataset.active=String(!revokeButton.hidden);
      if(share)share.disabled=false;
      if(scope)scope.textContent='Любой по ссылке увидит профиль и награды'+(p.music?', лайки и коллекцию':'')+'. Адрес действует до отзыва. Копирование обновляет данные.';
    }
    for(const box of root.querySelectorAll('[data-privacy]')){
      const key=box.dataset.privacy;
      box.checked=!!p[key];
      box.onchange=async()=>{
        if(p!==profile||profileKey!==storageKey())return;
        p[key]=box.checked;save();window.mwAccount?.setPrivacy?.(p);directory.refresh();
        if(room)shareProfile();
        if(!box.checked && p.link)await revokeButton.onclick();
        refresh();
      };
    }
    async function publish(asQR){
      if(p!==profile||profileKey!==storageKey())return;
      qr.disabled=revokeButton.disabled=true;
      await publishPage(share,feedback,asQR);
      qr.disabled=revokeButton.disabled=false;refresh();
    }
    if(share){share.onclick=()=>publish(false);qr.onclick=()=>publish(true)}
    revokeButton.onclick=async()=>{
      if(p!==profile||profileKey!==storageKey())return;
      revokeButton.disabled=true;
      try{await revoke(p);feedback.textContent='Ссылка отозвана'}catch{feedback.textContent='Не удалось отозвать ссылку. Повторите после подключения.'}
      revokeButton.disabled=false;
      for(const button of document.querySelectorAll('[data-room-privacy] [data-revoke]'))button.hidden=!p.link;
      const status=revokeButton.closest('form')?.querySelector('output');
      if(status)status.textContent=feedback.textContent;
      refresh();
    };
    refresh();
  }
  // Random pair keys are only shared by two consenting peers. Never identify by nickname.
  const incoming=new Set(),outgoing=new Set(),online=new Map();
  function syncFriends(){
    if(room||joinedAt)send({type:'friends',keys:Object.keys(profile.friends)});
  }
  function forget(key){
    const id=[...online.keys()].find(id=>online.get(id)===key);
    if(id){send({type:'friend-remove',to:id});online.delete(id)}
    delete profile.friends[key];save();syncFriends();directory.render();
  }
  function friendActions(node,id){
    node.replaceChildren();
    if(id===peer)return;
    const action=(title,fn)=>{
      const b=document.createElement('button');b.type='button';b.className='small-button';
      b.textContent=title;b.onclick=fn;node.append(b);
    };
    const person=people.find(p=>p.id===id);
    if(!online.has(id)&&!incoming.has(id)&&!outgoing.has(id)&&directory.actions(node,person?.friendId))return;
    if(online.has(id)){
      action('Удалить из друзей',()=>directory.confirmRemove(person.nick,()=>forget(online.get(id))));
    }else if(incoming.has(id)){
      for(const accept of [true,false])action(accept?'Принять заявку':'Отклонить',()=>{
        send({type:'friend-reply',to:id,accept});incoming.delete(id);paintFriends();
      });
    }else if(outgoing.has(id))action('Отменить заявку',()=>send({type:'friend-cancel',to:id}));
    else if(!profile.open)node.textContent='Откройте профиль для участников, чтобы добавить друга';
    else action('Добавить в друзья',()=>{
      if(Object.keys(profile.friends).length>=512)return notify('Список друзей заполнен');
      outgoing.add(id);send({type:'friend-request',to:id});directory.render();
    });
  }
  function paintFriends(){
    const requests=el('#rm-requests');
    requests.replaceChildren();
    for(const id of incoming){
      const person=people.find(p=>p.id===id);
      if(!person||person.closed)continue;
      const row=document.createElement('div'),buttons=document.createElement('div');
      row.append(person.nick+' хочет добавить вас в друзья',buttons);
      friendActions(buttons,id);requests.append(row);
    }
    for(const request of directory.pending()){
      const person=people.find(p=>p.friendId===request.id);
      if(!person)continue;
      const row=document.createElement('div'),buttons=document.createElement('div');
      row.append(request.kind==='out'?'Исходящая заявка · '+request.nick:request.nick+' хочет добавить вас в друзья',buttons);
      directory.actions(buttons,request.id);requests.append(row);
    }
    if(selected&&el('#rm-friend')){
      if(selected!==sharedMember?.id)friendActions(el('#rm-friend'),selected);
      else if(sharedMember.friendId&&!directory.friend(sharedMember.friendId))showMember('');
    }
    for(const node of el('#rm-members').querySelectorAll('[data-peer]')){
      const id=people[node.dataset.peer]?.id;
      node.querySelector('.friend-tag')?.remove();
      if(!online.has(id)&&!directory.friend(people[node.dataset.peer]?.friendId))continue;
      const tag=document.createElement('em');tag.className='friend-tag';tag.textContent='Друг';node.append(tag);
    }
  }
  function friendship(m){
    const person=people.find(p=>p.id===m.from);
    if(!person||profileKey!==storageKey())return;
    if(m.type==='friend-request'){
      window.mwNotify?.('👋','Заявка в комнате',person.nick,'rooms');
      incoming.add(m.from);
    }else if(m.type==='friend-remove'){
      delete profile.friends[online.get(m.from)];online.delete(m.from);save();syncFriends();
    }else{
      incoming.delete(m.from);outgoing.delete(m.from);
      if(m.key){
        if(m.type==='friend-reply'){
          profile.friends[m.key]={nick:person.nick};save();syncFriends();
          notify(person.nick+' теперь в друзьях');
        }
        if(profile.friends[m.key])online.set(m.from,m.key);
      }
    }
    directory.migrate();directory.render();
  }
  const directory=window.meowModules.friends({
    app,trigger:el('#friends-open'),key:()=>window.mwAccount.user?.id?'meow.rooms.v2.'+window.mwAccount.user.id:storageKey(),endpoint,
    identity:()=>{loadProfile();return identity()},banner,
    openFriend(friendId,card){
      const live=people.find(p=>p.friendId===friendId||online.get(p.id)?.slice(0,8)===friendId);
      if(!live&&!card)return false;
      if(!dialog.isConnected){dialog.classList.add('profile-only');document.body.append(dialog)}
      if(live)showMember(live.id);
      else{
        const awards=card.awards||[];
        sharedMember={...card,id:'friend:'+friendId,friendId,lists:[[],[],[],[],awards.map(a=>a.name)],music:false};
        // Resolve only the already published library, never the owner's private local state.
        if(card.music&&/^[a-f0-9-]{36}$/.test(card.view?.link)){
          const person=sharedMember;
          window.mwAccount.profileFetch(webBase()+'/profiles/'+card.view.link,{credentials:'omit',redirect:'error',cache:'no-store'})
            .then(r=>r.ok?r.json():null).then(m=>{
              if(state.view!=='member'||state.profilePeer!==person.id||!m||person!==sharedMember||!Array.isArray(m.lists?.[0])||m.view?.handle!==card.view.handle)return;
              Object.assign(person,{music:true,lists:m.lists,ids:m.ids,covers:m.covers});
              el('#rm-person').replaceChildren();showMember(person.id);
            }).catch(()=>{});
        }
        showMember(sharedMember.id);
      }
      return true;
    },
    bind:ticket=>{if(joinedAt)send({type:'bind',ticket})},
    current:()=>code,
    join:id=>{state.hooks.closeDrawer();open.click();join(id,false,true)},
    repaint:paintFriends,
    migrate:keys=>{
      loadProfile();
      if(keys){for(const k of keys)delete profile.friends[k];save();syncFriends()}
      return Object.keys(profile.friends);
    },
    localRequests:()=>people.filter(p=>outgoing.has(p.id)&&!p.closed).map(p=>({
      id:p.id,nick:p.nick,photo:p.photo,kind:'out',
      cancel:()=>send({type:'friend-cancel',to:p.id})
    })),
    legacy:()=>Object.entries(profile?.friends||{}).map(([key,user])=>({
      nick:user.nick,id:key.slice(0,8),remove:()=>forget(key)
    }))
  });
  state.hooks.profileFriends=()=>{loadProfile();directory.start();directory.render()};
  function showMember(id){
    const shared=sharedMember?.id===id;
    const m=shared?sharedMember:people.find(p=>p.id===id);
    const panel=el('#rm-person');
    if(!m||m.closed){awardViewer?.close();visibleArt.disconnect();pendingArt.clear()}
    if(m?.closed){panel.close();panel.replaceChildren();selected='';if(state.view==='member')state.hooks.backProfile();notify('Профиль закрыт');return}
    selected=m?id:'';
    if (!m) {panel.close();panel.replaceChildren();if(state.view==='member')state.hooks.backProfile();return}
    if(state.view!=='member'||state.profilePeer!==id){
      state.profilePeer=id;
      if(state.view==='member'){app.setActiveNav('member');app.renderCurrentView()}
      else app.switchView('member');
      return;
    }
    if(!panel.open&&dialog.isConnected)panel.show();
    const stats=m.stats;
    const badges=[];
    const badge=Object.values(store?.cat?.badges||{}).find(item=>item.name===m.badge);
    if(m.badge==='Тестировщик')badges.push(['Ранний доступ','Значок тестировщика meoWWave']);
    if(m.club) badges.push(['VIP','Участник Мяу Клуба']);
    if(id===room?.hostId) badges.push(['Хост','Управляет этой комнатой']);
    if(stats?.tracks>=10) badges.push(['Меломан','Прослушано не менее 10 треков в комнатах']);
    if(stats?.created>=3) badges.push(['Создатель вечеринок','Создано не менее трёх комнат']);
    if(stats?.seconds>=3600) badges.push(['Завсегдатай','Час в комнатах']);
    const existing=panel.querySelector('#rm-cover');
    if(!existing || existing.dataset.id!==id){
      tab=-1;
      panel.innerHTML='<div class="profile-identity"><div class="profile-banner" id="rm-cover"></div><div id="rm-identity"></div>'+
        '<div class="profile-medals"></div><div id="rm-awards"></div><div id="rm-about" role="status"></div><div id="rm-friend" class="profile-actions"></div></div>'+
        '<div class="profile-body"><div id="rm-sections" hidden></div><div class="rm-tab-content"><div id="rm-library"></div><div id="rm-stats"></div>'+
        '<h3 id="rm-section"></h3><div id="rm-results"></div><small id="rm-empty"></small><button class="small-button" id="rm-more" hidden>Ещё</button></div></div>';
      panel.scrollTop=0;
      el('#rm-cover').dataset.id=id;
      el('#rm-more').onclick=()=>readSection(tab,offset);
      panel.onclick=e=>{
        const item=e.target.closest('[data-hint]');
        if(item){
          const about=el('#rm-about');
          about.replaceChildren();
          const name=document.createElement('b');
          name.textContent=item.getAttribute('aria-label')||item.textContent;
          about.append(name,document.createElement('br'),item.dataset.hint);
          inspectAward(name.textContent,item.dataset.hint);
        }
      };
      // Public featured IDs can be rendered before the banner packet arrives.
      if(m.view?.featured?.length)section({index:5,from:id,medals:[]});
      readSection(5);
    }
    const card=el('#rm-identity');
    if(!shared)friendActions(el('#rm-friend'),id);
    else if(m.friendId){
      el('#rm-friend').replaceChildren();
      directory.actions(el('#rm-friend'),m.friendId);
    }
    el('#rm-friend button:only-child')?.classList.toggle('primary',!online.has(id)&&!directory.friend(m.friendId)&&!outgoing.has(id));
    card.classList.toggle('is-club',!!m.club);
    card.innerHTML=face(m)+'<b class="account-name">'+nameplate(m)+(m.plus?'<span class="plus-badge">PLUS</span>':'')+'</b><span class="account-login">'+esc(m.status||(shared?'meoWWave':room?.isPlaying?'Слушает музыку':'В сети'))+'</span>';
    styleNick(card,m);
    if(m.badge)badges.unshift([m.badge,badge?.text||'Выбранный значок профиля']);
    if(m.club)badges.push(['Мяу Клуб','Клубное оформление, баннер и персональный значок']);
    if(m.plus)badges.push(['Яндекс Плюс','Подписка профиля Яндекс Музыки']);
    if(card.querySelector('.rm-mark')){
      const img=card.querySelector('.rm-mark');
      const medal=document.createElement('button');medal.className='rm-medal';
      medal.dataset.hint=badge?.text||m.badge;medal.setAttribute('aria-label',m.badge);
      img.replaceWith(medal);medal.append(img);
    }
    el('#rm-awards').innerHTML=badges.map(([name,desc])=>'<button class="rm-badge" title="'+esc(desc)+'" data-hint="'+esc(desc)+'">'+esc(name)+'</button>').join('');
    el('#rm-stats').textContent=stats?'В комнатах · '+Math.floor(stats.seconds/60)+' мин · Треков '+stats.tracks+' · Комнат '+stats.created+' · С '+new Date(stats.since).toLocaleDateString('ru'):'Статистика скрыта';
    const menu=el('#rm-sections');
    if(menu.dataset.music!==String(!!m.music)){
      menu.dataset.music=String(!!m.music);
      menu.replaceChildren();menu.hidden=true;
      const library=el('#rm-library');
      library.replaceChildren();
      function choice(parent,i,title,icon){
        const b=document.createElement('button');b.type='button';b.dataset.index=i;
        b.innerHTML=(icon?app.icon(icon):'')+'<span>'+title+'</span>';
        b.onclick=()=>readSection(i);parent.append(b);
      }
      if(m.music){
        [1,2,3].forEach(i=>choice(library,i,categories[i]));
      }else library.textContent=m.friendId&&shared?'':'Коллекция скрыта';
      if(panel.querySelector('.pv-right')){panel.replaceChildren();return showMember(id)}
    }
    const linkId=id.startsWith('profile:')?id.slice(8):m.view?.link;
    const url=linkId?publicLink('/profile#')+linkId:'';
    window.ProfileView.mount(panel,{mode:'friend',source:shared?'menu':'room',member:m,read:readSection,url,
      share:async k=>{
        if(k==='qr')showQR(url,m);
        else app.toast((await api.copyText(url))?.ok?'Скопировано':'Не удалось скопировать ссылку');
      },
      live(container){
        const a=directory.activityFor(m.friendId),same=!shared||!!code&&a?.room?.code===code;
        const place=same&&room?{name:el('#rm-title').textContent||code,code}:a?.room;
        const trackId=same?room?.trackId:a?.trackId,playing=same?room?.isPlaying:a?.playing;
        const current=trackId&&trackKey()===trackId?state.current:null;
        const sig=JSON.stringify([trackId,playing,place,a?.track,a?.privateRoom,current?.cover,code,room?.participantsCount,current?.title,current?.artist]);
        if(container.dataset.live===sig)return;
        container.dataset.live=sig;container.replaceChildren();
        const add=(parent,tag,text,fn)=>{
          const e=document.createElement(tag);e.textContent=text;if(fn)e.onclick=fn;parent.append(e);return e;
        };
        panel.classList.toggle('pv-online',!!place||!!trackId||!!a?.privateRoom);
        if(trackId||a?.track){
          const card=window.ProfileView.liveCard(container);
          card.show(current,playing,a?.track||'Сейчас слушает');
          if(trackId){
            const item={target_id:trackId,target_type:'track'};
            card.action('play','Слушать этот трек',()=>window.ProfileView.play(item),true);
            let resolved=current;
            const like=card.action('heartFill','В любимое',()=>app.toggleFavorite(resolved,'likes'));
            like.dataset.likeTrack=trackId;
            like.syncLike=()=>{
              const active=app.isFavorite(resolved);
              like.setAttribute('aria-pressed',String(active));
              like.title=active?'Убрать из любимого':'В любимое';
              like.setAttribute('aria-label',like.title);
            };
            like.disabled=!resolved;like.syncLike();
            if(!resolved&&validId(trackId,0))lookupTrack(trackId).then(t=>{
              if(!t||!like.isConnected||container.dataset.live!==sig)return;
              resolved=t;card.show(t,playing);like.disabled=false;like.syncLike();
            }).catch(()=>{like.title='Трек недоступен'});

          }
        }else add(container,'small','Сейчас ничего не слушает');
        const footer=document.createElement('div');
        footer.className='pv-now-room';container.append(footer);
        add(footer,'span',place?'В комнате · '+place.name+(same?' · '+room.participantsCount+' участников · Вы в одной комнате':place.full?' · Комната заполнена':''):a?.privateRoom?'Закрытая комната':'Не в комнате');
        const action=place&&!place.full&&!same?'Войти в комнату':!place&&!a?.privateRoom&&room?'Позвать в комнату':'';

        if(action){

          add(footer,'button',action,()=>{if(!place)return el('#rm-invite').click();showMember('');state.hooks.closeDrawer();open.click();join(place.code,false,true)}).dataset.roomAction='';
        }
      }});
  }
  let capacity=32,chatStart=0;
  function presence(m){
    if (!room) return;
    if(people.length){
      const arrived=m.members.filter(p=>!people.some(old=>old.id===p.id));
      for(const p of arrived)setTimeout(()=>{
        const current=people.find(person=>person.id===p.id);
        if(current){window.mwNotify?.('👋','Вход в комнату',current.nick,'rooms')}
      },500);
      const left=people.filter(p=>!m.members.some(next=>next.id===p.id));
      for(const p of left){window.mwNotify?.('👋','Выход из комнаты',p.nick,'rooms')}
    }
    people=m.members;
    for(const person of people)if(!person.closed)window.meowRewards?.warm?.({
      font:person.font,badges:(person.view?.featured||[]).slice(0,5).map(id=>store.cat.badges[id])
    });
    capacity=m.capacity??32;
    el('#rm-max').min=Math.max(2,people.length);
    paint();
    const listed=m.listed===true;
    setDiscordRoom({
      party:m.party,count:people.length,capacity,listed,
      name:listed?m.name:m.name.replaceAll(code,'••••••'),
      invite:listed?publicLink('/invite#')+code:undefined
    });
    for(const ids of [incoming,outgoing,online])for(const id of ids.keys())if(!people.some(p=>p.id===id))ids.delete(id);
    directory.render(false);
    el('#rm-title').textContent=m.name;
    el('#rm-edit').hidden=!host();
    if (!el('#rm-edit').open) {
      el('#rm-max').value=capacity;
      el('#rm-rename').value=m.name;
      el('#rm-list').checked=m.listed;
    }
    el('#rm-mode').textContent=m.listed?'Открытая':'По приглашению';
    el('#rm-members').innerHTML=people.map((p,i)=>'<button data-peer="'+i+'">'+face(p)+nameplate(p)+
      (p.id===room.hostId?'<em>Хост</em>':'')+(p.id===peer?'<em>Вы</em>':'')+'</button>').join('');
    people.forEach((p,i)=>styleNick(el('[data-peer="'+i+'"]'),p));
    if(selected)showMember(selected);
    paintFriends();
  }
  function stopLobby(){
    clearTimeout(refresh);
    const old=lobby;lobby=null;old?.close();
  }
  function browse(){
    if(code || !dialog.isConnected || !endpoint() || lobby) return;
    const list=el('#rm-listing');
    list.textContent='Ищем открытые комнаты…';
    const ws=lobby=window.mwAccount.socket(endpoint()+'/lobby');
    ws.onclose=e=>{
      if(ws!==lobby)return;
      if(e.code===4003){lobby=null;list.textContent='Для входа в комнаты нужен аккаунт meoWWave';return}
      lobby=null;list.textContent='Каталог временно недоступен';
      refresh=setTimeout(browse,8000);
    };
    ws.onmessage=(e,decoded)=>{
      if(ws!==lobby)return;
      let packet;
      try{packet=decoded??JSON.parse(e.data)}catch{return}
      if(packet?.type!=='lobby'||!Array.isArray(packet.rooms))return;
      list.replaceChildren();
      const cards=packet.rooms.filter(c=>Array.isArray(c?.members)&&c.members.length);
      if(!cards.length)list.textContent='Пока нет открытых комнат';
      for(const card of cards){
        const owner=card.members.find(p=>p.id===card.hostId)||card.members[0];
        const node=document.createElement('article');
        node.className='rm-card';
        node.innerHTML='<span class="rm-cover">♫</span><span class="rm-copy"><b>'+esc(card.name)+'</b><span>'+face(owner)+nameplate(owner)+'</span><span class="rm-track"></span></span><span class="rm-count">'+card.members.length+' / '+(card.capacity??32)+' чел.<br>'+card.members.slice(0,3).map(face).join('')+'</span>';
        styleNick(node,owner);
        const enter=document.createElement('button');
        enter.type='button';enter.className='small-button rm-join';
        enter.disabled=card.members.length>=(card.capacity??32);
        enter.textContent=enter.disabled?'Комната заполнена':'Присоединиться';
        enter.onclick=()=>join(card.code,false,true);
        node.append(enter);
        list.append(node);
        const title=node.querySelector('.rm-track');
        if(!card.trackId){title.textContent='Выбирают трек';continue}
        title.textContent=card.source==='yandex'?'Яндекс Музыка':card.source==='spotify'?'Spotify':'Audius';
        if(card.source==='spotify'&&!state.spotifyReady)continue;
        if(card.source==='yandex'&&!state.authed)continue;
        const key=card.source+card.trackId;
        if(!covers.has(key)){
          if(covers.size>=60)covers.delete(covers.keys().next().value);
          covers.set(key,api.roomTrack({trackId:card.trackId,source:card.source}));
        }
        covers.get(key).then(({track})=>{
          if(!track || !node.isConnected)return;
          title.textContent=(card.isPlaying?'▶ ':'Ⅱ ')+track.title+' · ';
          state.hooks.paintCsr?.(title,track);
          const by=document.createElement('span');title.append(by);
          window.meowModules.artistTones.paint(by,track.artist,track.artists);
          if(/^https:\/\//.test(track.cover)){
            const img=new Image();img.src=track.cover;img.alt='';
            node.querySelector('.rm-cover').replaceChildren(img);
          }
        }).catch(()=>covers.delete(key));
      }
    };
  }
  dialog.append(el('#rm-person'));
  el('#rm-person').onclose=()=>{if(!el('#rm-person').open){visibleArt.disconnect();pendingArt.clear();selected='';sharedMember=null;el('#rm-person').replaceChildren();
    if(dialog.classList.contains('profile-only')&&state.view!=='member'){dialog.remove();dialog.classList.remove('profile-only')}}};
  function updateNow(){
    const row=el('.rm-now'), track=state.current;
    if(row.hidden)return;
    const [,title,artist]=row.querySelectorAll('small,b');
    title.textContent=track?.title||'Пока ничего';
    state.hooks.paintCsr?.(title,track);
    if(track)window.meowModules.artistTones.paint(artist,track.artist||'',track.artists);
    else artist.textContent='Включи трек, и он заиграет в комнате';
    const art=row.querySelector('.rm-now-art');
    if(track?.cover?.startsWith('https://')){
      if(art.firstElementChild?.src===track.cover)return;
      const image=new Image();image.src=track.cover;image.alt='';image.onerror=()=>{if(image.isConnected)art.textContent='♫'};
      art.replaceChildren(image);
    }else art.textContent='♫';
  }
  for(const player of app.audioEls)player.addEventListener('play',()=>{if(dialog.isConnected)updateNow()});
  const roomName=el('#rm-name'), tags=el('.rm-tags');
  function syncTags(){
    const tokens=roomName.value.trim().toLowerCase().split(/\s+/);
    for(const button of tags.children){
      const on=tokens.includes(button.textContent.toLowerCase());
      button.setAttribute('aria-pressed',String(on));
      button.disabled=!on&&(roomName.value.trim()+' '+button.textContent).trim().length>roomName.maxLength;
    }
  }
  for(const tag of ['#чилл','#рок','#поп','#рэп','#электроника','#инди']){
    const b=document.createElement('button');
    b.type='button';b.textContent=tag;
    b.onclick=()=>{
      const words=roomName.value.trim().split(/\s+/).filter(Boolean);
      roomName.value=(b.getAttribute('aria-pressed')==='true'
        ? words.filter(word=>word.toLowerCase()!==tag) : [...words,tag]).join(' ');
      syncTags();
    };
    tags.append(b);
  }

  const customTag=el('#rm-tag');
  function addTag(){
    const value=customTag.value.trim();
    if(!value)return true;
    const words=roomName.value.trim().split(/\s+/).filter(Boolean);
    let error='';
    for(const part of value.split(/\s+/)){
      const tag='#'+part.replace(/^#/,'');
      if(!/^#[\p{L}\p{N}_-]+$/u.test(tag)){error='Используйте буквы, цифры, дефис или подчёркивание';break}
      if(!words.some(w=>w.toLowerCase()===tag.toLowerCase()))words.push(tag);
    }
    const name=words.join(' ');
    if(name.length>roomName.maxLength)error='Название вместе с хэштегами должно уложиться в 42 символа';
    customTag.setCustomValidity(error);
    if(!customTag.reportValidity())return false;
    roomName.value=name;
    customTag.value='';
    syncTags();
    return true;
  }
  customTag.oninput=()=>customTag.setCustomValidity('');
  customTag.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();addTag()}};
  el('#rm-add').onclick=addTag;
  roomName.addEventListener('input',syncTags);
  syncTags();
  function lobbyTab(create){
    el('#room-start form').hidden=create;
    el('#room-start .rm-group').hidden=!create;
    el('.rm-now').hidden=create;
    updateNow();
    el('#rm-new').setAttribute('aria-pressed',String(create));
    el('#rm-browse').setAttribute('aria-pressed',String(!create));
  }
  el('#rm-browse').onclick=()=>lobbyTab(false);
  el('#rm-new').onclick=()=>lobbyTab(true);
  const chat=el('#rm-chat'),log=el('#rm-log');
  el('#rm-chat form').onsubmit=e=>{
    e.preventDefault();
    const box=el('#rm-chat input'),text=box.value.trim();
    if(room && text && socket?.readyState===1){send({type:'chat',text});box.value=''}
  };
  el('#rm-members').onclick=e=>{
    const button=e.target.closest('button');
    if(button)showMember(people[button.dataset.peer].id);
  };
  let lastSummaryClick=0;
  el('#rm-edit').addEventListener('mousedown',e=>{
    if(e.target.closest('summary'))lastSummaryClick=performance.now();
    if(e.detail>1 && performance.now()-lastSummaryClick<500)e.preventDefault();
  });
  el('#rm-update').onclick=()=>{
    if(!el('#rm-max').reportValidity())return;
    if(host())send({type:'configure',capacity:el('#rm-max').valueAsNumber,name:el('#rm-rename').value,listed:el('#rm-list').checked});
    el('#rm-edit').open=false;
  };
  el('#rm-invite').onclick=async()=>{
    const link=publicLink('/invite#')+code;
    app.toast((await api.copyText(link))?.ok?'Приглашение скопировано':'Не удалось скопировать ссылку');
  };

  function paint() {
    el('#rm-person[open]')?.refreshLive?.();
    const configured = !!endpoint();
    el('#room-start').hidden=!!code || !configured;
    el('#room-live').hidden=!code;
    if(!room){el('#rm-title').textContent='';el('#rm-mode').textContent='';el('#rm-edit').hidden=true;}
    el('#room-status').classList.toggle('rm-hint',!!configured&&!room&&!message);
    el('#room-status').textContent=!configured ? 'Сервер комнат не настроен. Укажите roomsWsUrl в tools/local.json и пересоберите приложение.' :
      message || (room ? (room.trackId ? 'Подключено' : 'Подключено · выберите трек') : 'Создайте комнату или введите код из шести символов.');
    el('#room-code').textContent=code;
    el('#room-people').textContent=room ? 'Участников: '+room.participantsCount+' / '+capacity+' · '+(host()?'Вы хост':'Вы участник') : '';
    lock.checked=room?.hostOnlyControl ?? true;
    lock.disabled=!host();
    open.classList.toggle('room-online',!!room);
    open.title=code ? 'Комнаты · '+code+' · '+el('#room-status').textContent : 'Комнаты';
  }
  function status(text) {
    if (text && text!==message && !dialog.isConnected) app.toast(text);
    message=text; paint();
  }
  function send(packet) {
    if (socket?.readyState===WebSocket.OPEN) socket.send(JSON.stringify(packet));
  }
  function ping() {
    if(room && joinedAt) shareProfile();
    pendingPing=Date.now();
    send({type:'ping',t0:pendingPing});
    clearTimeout(timeout);
    timeout=setTimeout(retryConnection,12000);
  }
  function resetRate() {
    clearTimeout(restoreTimer);
    correcting=false;
    if (baseSpeed) audio.playbackRate=baseSpeed;
  }
  function align(force=false) {
    if (!room?.trackId || failed || dirty || state.pendingPlay || trackKey()!==room.trackId || !audio.readyState) return;
    const diff=position()*1000-audio.currentTime*1000;
    if (force || Math.abs(diff)>1500 || (!room.isPlaying && Math.abs(diff)>=120)) {
      resetRate();
      internalSeek={id:trackKey(),position:position(),at:Date.now()};
      audio.currentTime=internalSeek.position;
    } else if (room.isPlaying && Math.abs(diff)>=120 && !correcting && !audio.paused) {
      correcting=true;
      audio.playbackRate=room.speed*(1+Math.sign(diff)*.03);
      restoreTimer=setTimeout(resetRate,2500);
    }
  }
  function rejectTrack() {
    failed=room.trackId;
    audio.pause();
    status(unavailable);
  }
  async function apply() {
    if (!room?.trackId || failed || applyingRemoteState) return;
    const token=generation;
    const valid=()=>generation===token;
    applyingRemoteState=true;
    try {
      if (room.source==='spotify' && (!state.settings.spotifyEnabled || !state.spotifyReady)) return rejectTrack();
      if (room.source==='yandex' && (state.guest || !state.authed)) return rejectTrack();
      const changed=trackKey()!==room.trackId || !audio.src || audio.error;
      if (changed) {
        audio.pause();
        const result=await api.roomTrack({source:room.source,trackId:room.trackId});
        if (!valid()) return;
        if (!result?.ok || String(result.track?.id)!==room.trackId || result.track.available===false) return rejectTrack();
        // Keep the personal queue and replace only the room's temporary entry.
        const list=state.queue.filter(t=>t!==remoteEntry);
        const exists=list.some(t=>String(t.id)===room.trackId);
        remoteEntry=exists ? null : result.track;
        if (remoteEntry) list.splice(Math.max(0,state.queueIndex),0,remoteEntry);
        const ok=await app.playTrack(result.track,list,{silent:true,force:true,keepOrder:true,
          room:{valid,position:()=>target()/1000,playing:()=>room.isPlaying}});
        if (!valid()) return;
        if (!ok) return rejectTrack();
      }
      if (baseSpeed!==room.speed || changed) {
        baseSpeed=room.speed;
        resetRate();
        state.hooks.speedState();
      }
      align(changed);
      if (room.isPlaying && audio.paused && !audio.ended) await audio.play();
      if (valid() && baseSpeed!==room.speed) {baseSpeed=room.speed;resetRate();state.hooks.speedState()}
      if (valid() && !room.isPlaying && !audio.paused) audio.pause();
    } catch {
      if (valid()) rejectTrack();
    } finally {
      if (valid()) applyingRemoteState=false;
    }
  }
  function publish(policy) {
    dirty=false;
    if (!room || locked() || (applyingRemoteState && policy===undefined)) return;
    const trackId=trackKey();
    const source=trackId.startsWith('sp_')?'spotify':trackId.startsWith('au_')?'audius':'yandex';
    const supported=source==='spotify'?state.spotifyReady && /^sp_[A-Za-z0-9]{22}$/.test(trackId):source==='audius'?/^au_[a-zA-Z0-9_-]{1,63}$/.test(trackId):/^\d{1,20}$/.test(trackId) && state.authed && !state.guest;
    if (policy!==undefined) {
      send({type:'command',source:room.source,trackId:room.trackId,positionMs:target(),
        speed:room.speed,isPlaying:room.isPlaying,hostOnlyControl:policy});
      return;
    }
    if (!supported) {
      if (trackId) status('Выберите трек из Яндекс Музыки, Audius или Spotify');
      return;
    }
    if (failed===trackId || state.pendingPlay || audio.error) return;
    send({type:'command',source,trackId,positionMs:Math.round(audio.currentTime*1000),
      isPlaying:!audio.paused,speed:baseSpeed});
  }
  function changed(event) {
    if (!room || applyingRemoteState || state.pendingPlay || audio.ended) return;
    if (event?.type==='seeked' && internalSeek) {
      const expected=internalSeek;
      internalSeek=null;
      if (expected.id===trackKey() && Date.now()-expected.at<3000 && Math.abs(audio.currentTime-expected.position)<.12) return;
    }
    if (failed && event && (event.type!=='play' || failed===trackKey())) {if (locked()) audio.pause();return;}
    if (locked() && (failed || !room.trackId)) {audio.pause();return}
    if (event && !dirty && trackKey()===room.trackId && room.isPlaying===!audio.paused &&
      (event.type!=='seeked' || Math.abs(audio.currentTime*1000-target())<120)) return;
    if (locked()) { apply(); return; }
    dirty=true;
    clearTimeout(sendTimer);
    sendTimer=setTimeout(publish,90);
  }
  function receive(m) {
    if(m.type==='read'&&room){answer(m).catch(()=>{});return}
    if(m.type==='section'&&room){section(m);return}
    if(m.type?.startsWith('friend')&&room){friendship(m);return}
    if(m.type==='chat-delete'&&room){
      for(const node of log.children)if(node.dataset.message===m.id)node.remove();
      return;
    }
    if(m.type==='chat' && room){
      const line=document.createElement('p'),head=document.createElement('span');
      line.dataset.message=m.id;
      const author=document.createElement('strong');
      author.textContent=m.nick;
      const stamp=new Date(m.at||Date.now()),time=document.createElement('time');
      time.dateTime=stamp.toISOString();
      time.textContent=stamp.toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'});
      head.append(author,time);
      if(m.from===peer && m.id){
        const del=document.createElement('button');del.type='button';del.innerHTML=app.icon('trash');
        del.title='Удалить сообщение';del.setAttribute('aria-label',del.title);
        del.onclick=()=>send({type:'chat-delete',id:m.id});head.append(del);
      }
      line.append(head,document.createTextNode(m.text));
      log.append(line);
      if(log.childElementCount>60)log.firstElementChild.remove();
      if(!chat.hidden && dialog.isConnected) log.scrollTop=log.scrollHeight;
      else {
        open.classList.add('unread');
        if(m.from!==peer&&m.at>chatStart){
          window.mwNotify?.('💬','Новое сообщение в комнате',m.nick,'rooms');
        }
      }
      return;
    }
    if(m.type==='presence'){presence(m);return}
    if(m.type==='error'&&m.code==='CAPACITY'){notify('Лимит от 2 до 32 и не меньше текущего числа участников');return}
    if(m.type==='error' && ['NOT_FOUND','BUSY','CLOSED'].includes(m.code)){
      const text=m.code==='CLOSED'?'Комната закрыта':m.code==='BUSY'?(creating?'Код уже занят':'Комната заполнена'):'Комната не найдена';
      leave();status(text);if(dialog.isConnected)notify(text);return;
    }
    if (m.type==='pong' && m.t0===pendingPing) {
      clearTimeout(timeout);
      const rtt=Date.now()-m.t0;
      offsets.push(m.serverTime-(m.t0+rtt/2));
      if (offsets.length>5) offsets.shift();
      const sorted=[...offsets].sort((a,b)=>a-b);
      clockOffset=(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
      return;
    }
    if (m.type==='error') {
      if(m.code==='PRIVATE'||m.code==='BUSY_REQUESTS'){outgoing.clear();paintFriends();notify('Не удалось отправить заявку');return}
      status(m.code==='HOST_ONLY'?'Управляет только хост':'Команда отклонена');
      if (m.code==='HOST_ONLY') apply();
      return;
    }
    if (m.type==='welcome') {
      peer=m.peerId;
      chatStart=m.serverTime||Date.now();
      joinedAt=Date.now();
      if(creating) profile.stats.created++;
      shareProfile();directory.bind();
      if(Object.keys(profile.friends).length)syncFriends();
      if(creating)send({type:'configure',capacity:el('#rm-capacity').valueAsNumber,name:el('#rm-name').value.trim(),listed:el('#rm-public').checked});
      creating=false;
      clockOffset=m.serverTime-Date.now();
      attempt=0;
      ping();
      clearInterval(pingTimer);clearInterval(syncTimer);
      pingTimer=setInterval(ping,30000);
      syncTimer=setInterval(()=>{if (!applyingRemoteState) align()},3000);
    } else if (m.type!=='state' || !room || m.state.version<=room.version) return;
    if (m.state.trackId!==room?.trackId) {
      generation++;
      clearTimeout(sendTimer);dirty=false;internalSeek=null;
      applyingRemoteState=false;
      failed='';
      message='';
      resetRate();
    }
    const policyChanged=room && !room.hostOnlyControl && m.state.hostOnlyControl;
    room=m.state;
    if(room.trackId && room.isPlaying && room.trackId!==played && trackKey()===room.trackId && !audio.paused){
      played=room.trackId;profile.stats.tracks++;save();
    }
    if (policyChanged && !host()) {clearTimeout(sendTimer);dirty=false}
    if (!failed) message='';
    paint();if(selected)showMember(selected);
    if (room.trackId) apply();
    else if (host()) publish();
    else audio.pause();
  }
  function disconnect() {
    if(peer)directory.depart(peer);
    setDiscordRoom(null);
    lastProfile='';clearTimeout(refreshIdentity);
    incoming.clear();outgoing.clear();online.clear();paintFriends();
    log.replaceChildren();el('#rm-chat input').value='';lobbyTab(false);
    countTime();joinedAt=0;people=[];el("#rm-members").replaceChildren();if(!sharedMember)showMember("");el("#rm-edit").open=false;
    generation++;
    applyingRemoteState=dirty=false;
    clearTimeout(retry);clearTimeout(timeout);clearInterval(pingTimer);clearInterval(syncTimer);clearTimeout(sendTimer);
    resetRate();
    const old=socket;
    socket=null;room=null;peer='';offsets=[];failed='';
    old?.close();
  }
  function retryConnection() {
    if (!code) return;
    disconnect();
    message='Нет соединения · повторим автоматически';
    paint();
    retry=setTimeout(connect,Math.min(30000,1000*2**attempt++));
  }
  function connect() {
    disconnect();
    message=attempt?'Восстанавливаем соединение…':'Подключение…';
    paint();
    let ws;
    try { ws=socket=window.mwAccount.socket(endpoint()+(publicEntry?'/public/':creating?'/create/':attempt?'/ws/':'/join/')+code+(creating&&el('#rm-capacity').valueAsNumber!==32?'?capacity='+el('#rm-capacity').valueAsNumber:'')); }
    catch { status('Не удалось открыть сервер комнат');return; }
    timeout=setTimeout(retryConnection,12000);
    ws.onmessage=(e,decoded)=>{
      if (ws!==socket) return;
      let packet;
      try {packet=decoded??JSON.parse(e.data)} catch {return}
      if(typeof packet?.type!=='string')return;
      if(['welcome','state'].includes(packet.type)&&!packet.state)return;
      receive(packet);
    };
    ws.onclose=e=>{if(ws!==socket)return;if(e.code===4003){leave();window.mwAccount.open();return}retryConnection()};
  }
  function join(value,create=false,publicOnly=false) {
    if (!endpoint() || !/^[A-Z0-9]{6}$/.test(value)) return;
    publicEntry=publicOnly;stopLobby();loadProfile();creating=create;played="";code=value;
    baseSpeed=localSpeed=Number(state.settings.speed)||1;
    attempt=0;
    connect();
  }
  window.addEventListener('mw-session',()=>{
    stopLobby();
    if(!window.mwAccount.user)leave();
    paint();browse();
  });
  function leave() {
    if (!code) return;
    disconnect();
    el('#rm-public').checked=false;
    code=message='';directory.render();
    remoteEntry=internalSeek=baseSpeed=undefined;
    app.applyAudioSettings();
    paint();browse();
  }
  Object.assign(state.hooks,{
    roomChime:()=>{loadProfile();return profile.chime},
    setRoomChime:on=>{loadProfile();profile.chime=on;save()},
    roomPrivacy:privacy,
    roomLeave:leave, roomEnded:()=>{if(host()) publish()}, roomChanged:changed,
    roomFollower:()=>!!room&&!host(),
    roomLocked:()=>{if (!locked()) return false; app.toast('Управляет только хост');return true},
    roomSpeed:()=>baseSpeed,
    roomSpeedInput:rate=>{
      if (!room) return;
      baseSpeed=rate;
      resetRate();
      changed();
    },
    roomRate:rate=>{
      if (!room) return rate;
      if (rate!==localSpeed) {
        localSpeed=rate;
        if (!locked() && !applyingRemoteState) {baseSpeed=rate;resetRate();changed()}
      }
      return correcting ? audio.playbackRate : baseSpeed;
    }
  });
  for (const type of ['play','pause','seeked']) audio.addEventListener(type,changed);
  audio.addEventListener('loadedmetadata',()=>{if (room && !applyingRemoteState) align()});
  audio.addEventListener('error',()=>{if (room?.trackId && room.trackId===trackKey()) rejectTrack()});
  window.addEventListener('online',()=>{if(code && !socket) connect()});
  window.addEventListener('pagehide',leave);
  state.hooks.renderMemberPage=view=>{
    sharedRequest?.abort();
    stopLobby();
    dialog.classList.add('profile-only');
    if(dialog.parentElement!==view)view.replaceChildren(dialog);
    const id=state.profilePeer;
    if(id.startsWith('profile:')||id.startsWith('friend:')&&sharedMember?.id!==id){
      selected='';
      document.querySelectorAll('.titlebar .pv-nav,.titlebar .profile-edit').forEach(n=>n.remove());
      const panel=el('#rm-person');
      panel.classList.add('pv');
      panel.innerHTML='<p role="status">Открываем профиль…</p>';
      if(!panel.open)panel.show();
      const status=panel.querySelector('p');
      if(id.startsWith('profile:'))loadSharedProfile(id.slice(8),status);
      else directory.reopen(id.slice(7),status);
      return;
    }
    showMember(id);
  };
  state.hooks.renderRoomsPage=view=>{
    sharedRequest?.abort();selected='';
    el('#rm-person').close();
    dialog.classList.remove('profile-only');
    if(dialog.parentElement!==view)view.replaceChildren(dialog);
    loadProfile();directory.start();paint();browse();
    open.classList.remove('unread');
    log.scrollTop=log.scrollHeight;
  };
  state.hooks.exitRoomsPage=()=>{
    if(!dialog.isConnected)return;
    stopLobby();
    if(el('#friends-open').getAttribute('aria-expanded')==='true')state.hooks.closeDrawer();
    sharedRequest?.abort();selected='';
    el('#rm-person').close();
    dialog.remove();
  };
  audio.addEventListener('playing',()=>{
    if(room?.trackId && room.trackId===trackKey() && played!==room.trackId){
      played=room.trackId;profile.stats.tracks++;save();
    }
  });

  el('#room-create').onclick=()=>{
    if(!addTag()||!el('#rm-capacity').reportValidity())return;
    const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let value='';
    while(value.length<6) {
      const n=crypto.getRandomValues(new Uint8Array(1))[0];
      if(n<252) value+=alphabet[n%36];
    }
    join(value,true);
  };
  input.oninput=()=>{input.value=input.value.trim().split('#').pop().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)};
  el('form').onsubmit=e=>{e.preventDefault();if(input.value.length!==6)return status('Введите шесть символов');join(input.value)};
  el('#room-copy').onclick=async()=>app.toast((await api.copyText(code))?.ok?'Код скопирован':'Не удалось скопировать код');
  el('#room-leave').onclick=leave;
  lock.onchange=()=>publish(lock.checked);
})();

 (() => {
  const y = (a) => a?.id === "rm-capacity" || a?.id === "rm-max";
  document.addEventListener("beforeinput", (a) => {
    y(a.target) && a.data && /\D/.test(a.data) && a.preventDefault();
  }, true), document.addEventListener("input", (a) => {
    y(a.target) && Number(a.target.value) > 32 && (a.target.value = "32");
  }, true), document.addEventListener("change", (a) => {
    y(a.target) && (a.target.value = String(Math.min(32, Math.max(2, Math.round(Number(a.target.value) || 32)))));
  }, true);
})();
