;
window.mwBell = (b, n) => {
  const g = document.querySelector("#rail-game");
  if (!g) return;
  b.id = "mw-bell";
  b.innerHTML = '<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 10a6 6 0 0 1 12 0c0 5 3 7 3 7H3s3-2 3-7M10 20a2 2 0 0 0 4 0"/></svg><span>Уведомления</span>';
  b.append(n);
  g.before(b);
};
;
(() => {
  let resizeFrame, panel, btn, num, lastTone=-Infinity, S, u, key, st;
  const el = (t, c, x) => {
    const e = document.createElement(t);
    if (c) e.style.cssText = c;
    if (x != null) e.textContent = x;
    return e;
  };
  const save = () => {
    if(!st)return;
    try {
      const serialized=JSON.stringify(st);
      if(localStorage.getItem(key)!==serialized)localStorage.setItem(key,serialized);
    } catch {
    }
    badge();
  };

  function badge() {
    if (!num) return;
    const n = st.list.filter((x) => !x.r).length;
    num.textContent = n > 9 ? "9+" : n;
    num.hidden = !n;
    btn.toggleAttribute("data-on", n > 0);
  }
  function card(x) {
    const b=el('button'),copy=el('span'),glyph=el('span',null,x.i);
    b.type='button';
    b.className='mw-alert-card';
    copy.className='mw-alert-copy';
    glyph.className='mw-alert-glyph';
    glyph.setAttribute('aria-hidden','true');
    copy.append(el('b',null,x.t));
    if(x.s)copy.append(el('small',null,x.s));
    if(x.at){
      const date=new Date(x.at);
      copy.append(el('time',null,date.toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})));
    }
    b.append(glyph,copy);
    if(!x.r)b.append(el('i'));
    return b;
  }
  function read() {
    st.list.forEach((x) => x.r = 1);
    save();
  }
  function visit(x){
    const hooks=window.__volnaApp.state.hooks;
    if(x.page==='info')return;
    if(x.page==='requests'){
      if(!document.querySelector('.profile-dialog'))hooks.openAccountModal?.();
      hooks.openFriendRequests?.();
    }
    else if(x.page==='friends')hooks.openProfileFriends?.(btn);
    else if(x.page==='rooms')document.querySelector('#rooms-open')?.click();
    else window.meowRewards?.open(x.page||'badges');
  }
  function renderFeed(){
    if(!panel)return;
    const feed=panel.querySelector('.mw-alert-feed'),top=feed.scrollTop;
    feed.replaceChildren();
    for(const x of st.list){
      const c=card(x);
      c.onclick=()=>{toggle();visit(x)};
      feed.append(c);
    }
    if(!st.list.length){
      const empty=el('div');
      empty.className='mw-alert-empty';
      empty.append(btn.querySelector('svg').cloneNode(true),el('b',null,'Пока нет уведомлений'),el('small',null,'Здесь появятся награды, заявки в друзья и события комнат.'));
      feed.append(empty);
    }
    feed.scrollTop=top;
    read();
  }
  function position(){
    if(!panel)return;
    const r=btn.getBoundingClientRect();
    panel.style.setProperty('--alert-bottom',Math.max(12,Math.min(innerHeight*.4,innerHeight-r.top+6))+'px');
    panel.style.left=Math.min(Math.max(12,r.left),innerWidth-panel.offsetWidth-12)+'px';
  }
  function toggle(){
    btn.setAttribute('aria-expanded',String(!panel));
    if(panel){
      const old=panel;
      panel=null;
      old.inert=true;
      old.classList.add('closing');
      setTimeout(()=>old.remove(),150);
      return;
    }
    document.querySelector('.mw-alert-list.closing')?.remove();
    panel=el('section');
    panel.className='mw-alert-list';
    panel.setAttribute('aria-label','Уведомления');
    const header=el('header'),close=el('button'),feed=el('div');
    close.type='button';
    close.setAttribute('aria-label','Закрыть уведомления');
    close.innerHTML=window.__volnaApp.icon('close');
    close.onclick=()=>{toggle();btn.focus()};
    header.append(el('strong',null,'Уведомления'),close);
    feed.className='mw-alert-feed';
    panel.append(header,feed);
    document.body.append(panel);
    renderFeed();position();
    if(btn.matches(':focus-visible'))close.focus();
  }
  window.addEventListener('resize',()=>{
    if(panel&&!resizeFrame)resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;position()});
  });
  function reset(){
    lastTone=-Infinity;
    panel?.remove();panel=null;
    document.querySelector('.mw-alert-list.closing')?.remove();
    btn?.setAttribute('aria-expanded','false');
    btn?.removeAttribute('data-on');
    if(num)num.hidden=true;
    st=null;key='';
  }

  function add(i,t,s,page='badges'){
    const app=window.__volnaApp;
    const now=performance.now();
    // One chime per burst, even if a single action unlocks several rewards.
    if(page!=='info' && app?.state.settings.uiSounds && now-lastTone>=500 &&
       (page!=='rooms'||app.state.hooks.roomChime?.()!==false)){
      lastTone=now;
      app.state.hooks.rewardSound?.();
    }
    const x = { i, t, s, page, r: 0, at:Date.now() };
    st.list.unshift(x);
    st.list.length = Math.min(st.list.length, 30);
  }
  function watch() {
    S = window.meowStore;
    u = window.mwAccount?.user;
    if (!S || !u?.id || !u.linked) return reset();
    const k = "meoWWave:notified:" + u.id;
    if (k !== key) {
      reset();
      key = k;
      try {
        st = JSON.parse(localStorage.getItem(k));
      } catch {
        st = null;
      }
      if(!Array.isArray(st?.badges)||!Array.isArray(st?.items))st=null;
      if(st)st.list=Array.isArray(st.list)?st.list.filter(x=>x&&typeof x.t==='string').slice(0,30):[];
    }
    // Partial account updates must not erase the last known grants.
    const now = { role:u.role ?? st?.role, badges:u.badges ?? st?.badges ?? [],
      items:u.items ?? st?.items ?? [], club:u.club ?? st?.club ?? false,
      plate:u.nameplate === undefined ? st?.plate || "" : u.nameplate || "" };
    if (st) {
      if (!["admin", "creator", "tester"].includes(now.role)) {
        for (const id of now.badges) if (!st.badges.includes(id)) add("🎁", "Тебе подарили значок", S.badge(id)?.name || "Смотри в наградах");
        for (const item of now.items) if (!st.items.includes(item)) {
          const [c, id] = item.split(":");
          add("🎀", "Новый подарок", (S.cat[c + "s"] || S.cat[c])?.[id]?.name || "Смотри в наградах");
        }
      }
      if(st.role && now.role && now.role!==st.role)add("⭐","Изменена роль",now.role);
      if (now.club && !st.club) add("💎", "Тебе открыт Мяу Клуб", "Украшения доступны","club");
      if (now.plate && now.plate !== st.plate) add("👑", "Новый бейдж", now.plate);
    }
    st = { ...now, list: st?.list || [] };
    if (!btn && window.mwBell && document.querySelector("#rail-game")) {
      btn = el("button");
      btn.type = "button";
      btn.title = "Уведомления";
      btn.setAttribute("aria-label", "Уведомления");
      num = el("b");
      btn.setAttribute("aria-expanded","false");
      btn.onclick = toggle;
      window.mwBell(btn, num);
    }
    save();
    if(panel)renderFeed();
  }
  window.mwNotify=(icon,title,detail,page,eventId)=>{
    if(!st||u?.id!==window.mwAccount?.user?.id)watch();
    if(!st)return;
    if(eventId&&st.list.some(item=>item.eventId===eventId))return false;

    if(page==='info'&&st.list[0]?.t===title&&Date.now()-st.list[0].at<3000)return false;
    add(icon,title,detail,page);
    if(eventId)st.list[0].eventId=eventId;
    save();
    if(panel)renderFeed()
    return true;
  };
  document.addEventListener('pointerdown',e=>{if(panel&&!panel.contains(e.target)&&!btn.contains(e.target))toggle()});
  document.addEventListener('keydown',e=>{if(panel&&e.key==='Escape'){toggle();btn.focus()}});
  window.addEventListener("mw-account-updated", watch);
  window.addEventListener("mw-session", watch);
  window.mwAccount.ready.then(watch);
})();
