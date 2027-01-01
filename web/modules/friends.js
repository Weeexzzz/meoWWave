'use strict';

window.meowModules.friends=function friends({app,trigger,endpoint,key,identity,banner,openFriend,bind,join,current,repaint,legacy,localRequests,migrate}){
  const {state,audio}=app;
  const $=s=>document.querySelector(s);
  function add(parent,tag,text,cls){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text)node.textContent=text;
    parent.append(node);return node;
  }
  function button(parent,title,fn){
    const b=add(parent,'button',title,'small-button');
    b.type='button';b.onclick=fn;return b;
  }
  let ws,account='',self='',ticket='',rows=[],error='',status='Подключение…',query='';
  let lastInfo='',lastTrack='',retry,delay=1000,stopped=false,updateTimer,trackTimer;
  const saved=()=>account+'.friends';
  let prefs,seen;
  const ready=()=>account===key()&&ws?.readyState===1&&!!ticket;
  const incoming=()=>rows.filter(r=>r.kind==='in');
  function emit(data){
    if(ready())ws.send(JSON.stringify(data));
  }
  function action(type,to){
    if(!ready()){error='Нет соединения. Повторите после подключения.';render();return}
    error='';emit({type,to});
  }
  function save(){
    try{localStorage.setItem(saved(),JSON.stringify(prefs))}catch{error='Не удалось сохранить настройки друзей'}
  }
  function info(){
    const me=identity();
    return {nick:me.nick,photo:me.thumb,club:me.club,private:me.closed===true};
  }
  let pendingView;
  let lastCard='',pendingFriend='',cardSeq=0;
  async function publishCard(){
    const seq=++cardSeq,me=identity();
    if(me.closed){lastCard='';return}
    let art;
    try{art=await banner()}catch{return}
    if(seq!==cardSeq||!ready())return;
    const card={...me,type:'friend-card',music:!!me.music,banner:art,thumb:undefined,mark:undefined};
    if(JSON.stringify(card).length>94000)card.banner='';
    const data=JSON.stringify(card);
    if(data!==lastCard){ws.send(data);lastCard=data}
  }
  function activity(){
    if(!ready())return;
    const t=state.current;
    const share=prefs.activity&&!JSON.parse(lastInfo||'{}').private;
    const data={type:'activity',trackId:t&&share?String(t.id):'',playing:!!share&&!!t&&!audio.paused,track:t&&share?[t.title,t.artist].filter(Boolean).join(' · ').slice(0,128):''};
    const signature=JSON.stringify(data);
    if(lastTrack!==signature){lastTrack=signature;emit(data)}
  }
  function scheduleTrack(){
    clearTimeout(trackTimer);trackTimer=setTimeout(activity,350);
  }
  function refresh(){
    clearTimeout(updateTimer);
    updateTimer=setTimeout(()=>{
      if(key()!==account)return start();
      if(!ready())return;
      const data=info(), signature=JSON.stringify(data);
      if(signature!==lastInfo){lastInfo=signature;emit({type:'info',...data})}
      publishCard();scheduleTrack();
    },180);
  }
  function importContacts(){
    const keys=migrate();
    if(keys.length)emit({type:'migrate',keys});
  }
  function reconnect(){
    if(stopped||ws||!prefs||!endpoint())return;
    clearTimeout(retry);retry=null;
    const socket=ws=window.mwAccount.socket(endpoint()+'/friends');
    socket.onopen=()=>{
      if(socket!==ws||key()!==account)return socket.close();
      const data=info();lastInfo=JSON.stringify(data);
      socket.send(JSON.stringify({type:'login',secret:prefs.secret,...data}));
    };
    socket.onmessage=(e,decoded)=>{
      if(ws!==socket||key()!==account)return;
      let m;
      try{m=decoded??JSON.parse(e.data)}catch{return}
      if(!m || typeof m.type!=='string')return;
      if(m.type==='directory'){
        if(!Array.isArray(m.rows))return;
        const first=!ticket;
        const outgoing=new Set(rows.filter(r=>r.kind==='out').map(r=>r.id));
        const accepted=m.rows.filter(f=>f.kind==='friend'&&outgoing.has(f.id));
        for(const f of accepted)window.mwNotify?.('🤝','Заявка принята',f.nick||f.id,'friends');
        ticket=m.ticket;self=m.id;rows=m.rows;status=error='';delay=1000;
        if(first){lastCard='';publishCard();bind(ticket);activity();importContacts()}
        alerts();
      }else if(m.type==='friend-view'){
        if(m.id!==pendingFriend)return;
        pendingFriend='';
        const status=pendingView;pendingView=null;
        if(status&&!status.isConnected)return;
        if(status&&!m.card){status.textContent='Профиль закрыт или пока недоступен';return}
        if(!m.card)return app.toast('Профиль закрыт или пока недоступен');
        openFriend(m.id,m.card);return;
      }else if(m.type==='migrated'){
        migrate(m.keys);
      }else if(m.type==='activity'){
        const r=rows.find(x=>x.id===m.id);
        if(!r)return;
        if(m.card)Object.assign(r,m.card);
        r.activity=m.activity;
      }else if(m.type==='error'){
        error=({INVALID:'Проверьте код. Себе отправить заявку нельзя.',UNKNOWN:'Пользователь не найден',DUPLICATE:'Вы уже друзья или заявка уже отправлена',LIMIT:'Достигнут лимит друзей или заявок',RATE_LIMIT:'Слишком много действий. Подождите немного.'})[m.code]||'Действие недоступно';
      }else return;
      render(m.type!=='activity');
    };
    socket.onclose=e=>{
      if(ws!==socket)return;
      ws=null;ticket=lastTrack='';
      for(const row of rows)delete row.activity;
      stopped=e.code===4009||e.code===4003;
      status=stopped?'Сеанс друзей завершён':'Нет соединения · повторим автоматически';
      render();
      if(!stopped){retry=setTimeout(reconnect,delay);delay=Math.min(60000,delay*2)}
    };
  }
  function resetConnection(){
    const old=ws;ws=null;
    clearTimeout(retry);retry=null;clearTimeout(trackTimer);clearTimeout(updateTimer);
    pendingView=null;pendingFriend='';cardSeq++;
    lastTrack=lastCard=lastInfo='';
    old?.close();
  }
  window.addEventListener('mw-session',()=>{
    resetConnection();
    stopped=!window.mwAccount.user;ticket='';rows=[];
    if(stopped){self='';render();return}
    if(endpoint())start();
  });
  function start(){
    if(account===key()&&prefs){if(!ws&&!retry)reconnect();return}
    resetConnection();
    $('.friends-modal')?.close();
    account=key();rows=window.mwAccount.user?.friends||[];self=ticket=error=lastTrack=query='';stopped=false;delay=1000;
    status=endpoint()?'Подключение…':'Сервер комнат не настроен';
    try{
      const uid=window.mwAccount.user?.localUid;
      const old=uid&&localStorage.getItem('meow.rooms.v2.'+uid+'.friends');
      prefs=JSON.parse(localStorage.getItem(saved())||old||'null')||{};
      if(!prefs.secret){
        prefs.secret=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
        localStorage.setItem(saved(),JSON.stringify(prefs));
      }
      seen=new Set(prefs.seen||[]);
    }catch{prefs=null;status='Хранилище профиля недоступно'}
    render();reconnect();
  }
  function modal(title){
    const d=add(document.body,'dialog','','desk-dialog friends-modal');
    d.setAttribute('aria-label',title);
    const header=add(d,'header');add(header,'h2',title);
    button(header,'×',()=>d.close()).setAttribute('aria-label','Закрыть');
    d.onclick=e=>{
      const r=d.getBoundingClientRect();
      if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close();
    };
    d.onclose=()=>d.remove();d.showModal();return d;
  }
  function confirmRemove(name,fn){
    const d=modal('Удалить из друзей?');
    add(d,'p',name+' больше не будет видеть вашу активность.');
    const buttons=add(d,'div','','friends-actions');
    button(buttons,'Отмена',()=>d.close());button(buttons,'Удалить',()=>{d.close();fn()});
  }
  function controls(parent,r){
    if(r.kind==='in'){
      button(parent,'Принять',()=>action('accept',r.id));
      button(parent,'Отклонить',()=>action('decline',r.id));
    }else if(r.kind==='out'){
      button(parent,'Отменить',r.cancel||(()=>action('cancel',r.id)));
    }else button(parent,'Удалить из друзей',()=>confirmRemove(r.nick,()=>action('remove',r.id)));
  }
  function row(parent,r,detail){
    const item=add(parent,'div','','friend-row');
    const pic=add(item,'span',r.nick[0],'friend-avatar');
    if(r.club)pic.classList.add('club');
    if(/^data:image\/webp;base64,/.test(r.photo)){
      const img=add(pic,'img');img.alt='';img.src=r.photo;
    }
    const copy=add(item,'div','','friend-copy');
    add(copy,'strong',r.nick);add(copy,'small','#'+r.id);
    add(copy,'small',detail);
    return item;
  }
  state.hooks.openFriendRequests=requests;
  function requests(){
    if($('.friends-inbox'))return;
    const d=modal('Заявки в друзья');
    add(d,'div','','friends-inbox');render();
  }
  function alerts(){
    let changed=false;
    for(const r of incoming().slice().reverse()){
      const id=r.id+':'+r.at;
      if(seen.has(id))continue;
      if(window.mwNotify?.('👋','Заявка в друзья',r.nick||r.id,'requests',id)===undefined)continue;
      seen.add(id);changed=true;
    }
    if(changed){prefs.seen=[...seen].slice(-100);save()}
  }
  function list(parent,all){
    const filter=all?'':query.toLowerCase().trim().replace(/^#/,'');
    const items=rows.filter(r=>r.kind==='friend').concat(legacy()).filter(r=>(r.nick+' '+r.id).toLowerCase().includes(filter));
    items.sort((a,b)=>Number(!!b.activity?.online)-Number(!!a.activity?.online)||a.nick.localeCompare(b.nick));
    const sent=rows.concat(localRequests()).filter(r=>r.kind==='out'&&(r.nick+' '+r.id).toLowerCase().includes(filter));
    const signature=JSON.stringify([items,sent,status,filter,current(),ready()]);
    if(signature===parent.lastFriends)return;
    parent.lastFriends=signature;
    const top=parent.scrollTop;parent.replaceChildren();
    if(sent.length){
      const group=add(parent,'section','','friend-outbox');
      add(group,'strong','Исходящие · '+sent.length);
      for(const r of sent){
        row(group,r,'Ожидает ответа');
        controls(add(group,'div','','friends-actions'),r);
      }
    }
    if(!items.length&&!sent.length)add(parent,'p',filter?'Совпадений нет':status||'Пока нет друзей. Введите код друга или откройте его профиль в комнате.');
    for(const r of items){
      const a=r.activity,room=a?.room;
      const label=r.remove?'Локальный контакт':!ready()?'Статус неизвестен':!a?.online?'Не в сети':room?'В комнате':a.playing?'Слушает':'Онлайн';
      const item=row(parent,r,label);
      const view=()=>{
        pendingView=null;
        pendingFriend='';
        if(openFriend(r.id))return;
        if(!ready()||r.remove)return app.toast('Профиль пока недоступен');
        pendingFriend=r.id;emit({type:'read-friend',to:r.id});
      };
      const target=document.createElement('button');
      target.type='button';target.className='friend-view';target.setAttribute('aria-label','Открыть профиль · '+r.nick);
      target.append(...item.children);item.append(target);target.onclick=view;
      if(a?.online)item.classList.add('online');
      const copy=item.querySelector('.friend-copy');
      if(a?.track)add(copy,'small',(a.playing?'Слушает · ':'Пауза · ')+a.track);
      if(room){
        add(copy,'small',room.name);add(copy,'small','Код · '+room.code);
        if(room.code===current())add(copy,'small','Вы в одной комнате');
        else if(room.full)add(copy,'small','Комната заполнена');
        else button(parent,'Присоединиться',()=>join(room.code)).classList.add('friend-join');
      }
      const del=button(item,'',()=>confirmRemove(r.nick,r.remove||(()=>action('remove',r.id))));
      del.innerHTML=app.icon('trash');del.setAttribute('aria-label','Удалить из друзей · '+r.nick);
    }
    parent.scrollTop=top;
  }
  function render(full=true){
    document.querySelector('#rm-person[open]')?.refreshLive?.();
    const count=incoming().length;
    const friends=rows.filter(r=>r.kind==='friend');
    const counter=document.querySelector('[data-profile-friends]');
    if(counter)counter.textContent=String(friends.length);
    const active=friends.filter(r=>r.activity?.online).length;
    trigger.textContent='Друзья'+(ready()?' · '+active+' в сети':'');
    trigger.title='В открытых комнатах: '+friends.filter(r=>r.activity?.room).length;
    if(count)add(trigger,'b',String(count)).dataset.inCount='';
    for(const b of document.querySelectorAll('[data-requests]'))b.onclick=requests;
    for(const n of document.querySelectorAll('[data-in-count]')){n.hidden=!count;n.textContent=count||''}
    const panel=$('.friends-panel');
    if(panel&&!panel.closest('[inert]')){
      panel.querySelector('[data-code]').textContent=self?'Мой код · '+self:'Мой код';
      panel.querySelector('[data-code]').disabled=!self;
      panel.querySelector('[type=submit]').disabled=!ready();
      panel.querySelector('output').textContent=error||status;
      panel.querySelector('input[type=checkbox]').checked=!!prefs?.activity;
      list(panel.querySelector('.drawer-content'),false);
    }
    const profile=$('.profile-friends');
    if(profile&&!profile.closest('[hidden]'))list(profile,true);
    const box=$('.friends-inbox');
    if(box&&full){
      box.replaceChildren();
      if(error||status)add(box,'p',error||status);
      for(const [kind,title] of [['in','Входящие'],['out','Исходящие']]){
        const items=rows.concat(localRequests()).filter(r=>r.kind===kind);
        add(box,'h3',title+' · '+items.length);
        if(!items.length)add(box,'p','Нет заявок');
        for(const r of items){
          const date=!r.at?'В комнате':new Date(r.at).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
          row(box,r,(kind==='out'?'Ожидает ответа · ':'')+date);
          controls(add(box,'div','','friends-actions'),r);
        }
      }
    }
    if(full)repaint();
  }
  state.hooks.profileFriendCount=()=>rows.filter(r=>r.kind==='friend').length;
  trigger.onclick=()=>state.hooks.openProfileFriends(trigger);
  state.hooks.openProfileFriends=owner=>{
    start();
    state.hooks.toggleDrawer(owner,'Друзья',drawer=>{
      const panel=add(drawer,'div','','friends-panel');
      panel.innerHTML=`<header><h2>Друзья</h2><button class="route" aria-label="Закрыть">${app.icon('close')}</button></header>
        <button class="small-button" data-requests>Заявки в друзья <b data-in-count hidden></b></button>
        <button class="small-button" data-code title="Скопировать код"></button>
        <form><input class="text-input" placeholder="Код друга" aria-label="Код друга" maxlength="14" required>
        <button class="small-button" type="submit">Добавить</button></form>
        <label><input type="checkbox" class="switch"> Делиться треком с друзьями</label>
        <output role="status"></output>
        <input type="search" class="text-input" placeholder="Поиск по имени или коду" aria-label="Поиск друзей">
        <div class="drawer-content"></div>`;
      panel.querySelector('header button').onclick=state.hooks.closeDrawer;
      panel.querySelector('[data-code]').onclick=async()=>{
        const result=await app.api.copyText(self);
        panel.querySelector('output').textContent=result?.ok?'Код скопирован':'Не удалось скопировать код';
      };
      panel.querySelector('form').onsubmit=e=>{
        e.preventDefault();
        const field=e.target.querySelector('input');
        const to=field.value.trim().replace(/^#/,'').toUpperCase();
        if(!/^[A-F0-9]{12}$/.test(to)||to===self){error=to===self?'Это ваш код':'Введите 12 символов кода друга';return render()}
        action('request',to);field.value='';
      };
      const search=panel.querySelector('[type=search]');
      search.value=query;
      search.oninput=()=>{query=search.value;list(panel.querySelector('.drawer-content'),false)};
      panel.querySelector('[type=checkbox]').onchange=e=>{
        if(!prefs)return;
        prefs.activity=e.target.checked;save();refresh();
      };
      render();
    });
  };
  window.addEventListener('online',reconnect);
  window.addEventListener('pagehide',()=>{stopped=true;resetConnection()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){reconnect()}});
  for(const name of ['playing','pause','loadedmetadata','emptied'])audio.addEventListener(name,scheduleTrack);
  return {activityFor:id=>rows.find(r=>r.id===id)?.activity,start,refresh,render,confirmRemove,migrate:importContacts,bind:()=>{if(ready())bind(ticket)},
    reopen(id,status){
      if(!ready()){status.textContent='Профиль пока недоступен';return}
      pendingView=status;pendingFriend=id;emit({type:'read-friend',to:id});
    },
    friend:id=>id&&rows.some(r=>r.id===id&&r.kind==='friend'),
    actions(parent,id){
      if(!id)return false;
      const r=rows.find(x=>x.id===id);
      if(r)controls(parent,r);
      else button(parent,'Добавить в друзья',()=>action('request',id));
      if(error||status)add(parent,'small',error||status);
      return true;
    },
    depart:peer=>emit({type:'depart',peer}),
    pending:()=>rows.filter(r=>r.kind!=='friend')
  };
};
