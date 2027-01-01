'use strict';
// Мяувик на главной, поддержка, ёлка, режим игры, темы и настройка плеера.
(() => {
  const app = window.__volnaApp, S = window.meowStore, {state,hooks,api} = app, {data} = S, links = window.meowLinks, body = document.body, root = document.documentElement;
  const $ = s => document.querySelector(s), esc = app.escapeHtml, one = list => list[Math.floor(Math.random()*list.length)];
  const NEW = ['newyear','neon','ocean','sunset','space','retro','forest','gold','lava','ruby','emerald','aurora','grape','amber','matrix','vapor'];

  function catMode(ride = data.ride) {
    const o=S.cat.outfit(data.outfit),wear={};
    for(const k of ['head','face','neck','back']){
      const id=o[k];
      if(id && S.cat.wear[id]?.slot===k && S.owns('wear',id))wear[k]=id;
    }
    const scene=o.scene||'plain',place=scene.replace('glass','');
    return {ride:ride||'',glass:!ride&&(scene.endsWith('glass')||scene==='full'),
      winter:!ride&&(scene==='tree'||scene==='full'),
      scene:!ride&&['beach','sea','meadow'].includes(place)?place:'',
      air:ride?'':o.air||'',fur:o.fur&&S.owns('fur',o.fur)?o.fur:'pearl',
      wear,music:!app.audio.paused&&!app.audio.ended};
  }

  /* Реакции */
  const talk = {
    head:['Мур?','Привет!','Ты вовремя','Поставь что-нибудь громкое','Я тут главный'],ear:['Ушко!','Щекотно','Я всё слышу'],belly:['Хи-хи, хватит!','Ой, животик!','Сдаюсь!'],tail:['Эй, это хвост!','Отпусти!','Мой хвост, мои правила'],paw:['Дай пять!','Лапа так лапа'],nose:['Апчхи!','Бип!'],
    stroke:['Мррр...','Не останавливайся','Мурчу на полной громкости'],squeeze:['Меня сжали!','Я антистресс?','Пфф...'],release:['Уф!','Пружинка!','Ещё раз!'],pull:['Я тянусь!','Я жидкость','Мяяяу!'],knock:['Кто там?','Не стучи, я сплю!','Тук-тук тебе'],dizzy:['Всё кружится...','Сколько вас?'],feed:['Ням!','Вкуснота','Ещё рыбку!','Лучший человек'],
    ride:['Поехали!','Держись!','Бип-бип!','С ветерком!','Дорогу котику!'],ground:['Приехали','Мягкая посадка','Лапы на месте'],
    play:['О, мой трек!','Танцуем!','Громче!'],idle:['Скучаю...','Включим что-нибудь?','Погладь меня','Кажется, пора за рыбкой'],
  };
  let cat = null, making = null, canvas = null, bubbleTimer = 0, sound = null, last = '';
  function say(text,near) {
    const host = near?.closest?.('.rw-cat,.plus-cat,.plus-rider') || $('.plus-rider') || $('.plus-cat'); if (!host) return;
    let b = host.querySelector('.plus-bubble'); if (!b) { b = document.createElement('span'); b.className = 'plus-bubble'; b.setAttribute('role','status'); host.append(b); }
    b.textContent = text; b.classList.remove('is-on'); void b.offsetWidth; b.classList.add('is-on'); clearTimeout(bubbleTimer); bubbleTimer = setTimeout(()=>b.classList.remove('is-on'),2200);
  }
  function burst(host,x,y,list) {
    if (state.settings.animations===false) return;
    for (let i=0;i<7;i++) { const p = document.createElement('i'); p.className = 'plus-bit'; p.textContent = one(list); p.style.cssText = `left:${x}px;top:${y}px;--x:${Math.random()*120-60}px;--y:${-50-Math.random()*70}px;--r:${Math.random()*80-40}deg;animation-delay:${i*30}ms`; host.append(p); setTimeout(()=>p.remove(),1300); }
  }
  /* Мяуканье и мурчание синтезируются, файлов нет. */
  function voice(kind) {
    if (state.settings.uiSounds===false) return;
    try {
      const a = sound ||= new AudioContext(), t = a.currentTime, g = a.createGain(), o = a.createOscillator(), f = a.createBiquadFilter(), v = .05*(Number(state.settings.volume)||0)/100+.008; a.resume();
      o.type = 'sawtooth'; f.type = 'bandpass'; f.Q.value = 3; o.connect(f).connect(g).connect(a.destination); const k = .9+Math.random()*.25;
      if (kind==='purr') { o.frequency.value = 28; f.frequency.value = 190; f.Q.value = .8; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v*3,t+.2); g.gain.linearRampToValueAtTime(0,t+1.4); o.start(t); o.stop(t+1.45); return; }
      const d = kind==='short' ? .16 : .48; o.frequency.setValueAtTime(430*k,t); o.frequency.linearRampToValueAtTime(740*k,t+d*.35); o.frequency.linearRampToValueAtTime(390*k,t+d); f.frequency.setValueAtTime(800,t); f.frequency.linearRampToValueAtTime(2100,t+d*.4); f.frequency.linearRampToValueAtTime(700,t+d);
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v*2,t+.05); g.gain.linearRampToValueAtTime(0,t+d); o.start(t); o.stop(t+d+.02);
    } catch {}
  }
  function react(kind,e) {
    const host = e?.target?.parentElement; say(one(talk[kind]||talk.head),e?.target);
    const icons = {stroke:['♥','♥','♪'],feed:['🐟','♥'],knock:['!','?'],dizzy:['★','✦'],pull:['~','♪'],release:['✦','♥'],squeeze:['·']}[kind] || ['♪','♥','✦'];
    if (host&&e.clientX) { const b = host.getBoundingClientRect(), z = b.width/host.offsetWidth||1; burst(host,(e.clientX-b.left)/z,(e.clientY-b.top)/z,icons); }
    if (kind==='stroke') { voice('purr'); S.bump('stroke'); } else if (kind==='squeeze') { voice('short'); S.bump('squeeze'); } else if (kind==='knock') { voice(); S.bump('knock'); } else if (kind!=='release'&&kind!=='pull') { voice(kind==='nose'?'short':''); S.bump('pets'); }
    clearTimeout(idle); idle = setTimeout(bored,50000);
  }
  let idle = 0;
  function bored() { idle = setTimeout(bored,60000+Math.random()*60000); if (!canvas?.isConnected||document.hidden||!cat) return; cat.act(data.ride?one(['jump','sing','hat','wow']):app.audio.paused?'sleep':'dance'); if (Math.random()<.5) say(one(app.audio.paused?talk.idle:talk.play)); }

  // A single resolved outfit for the sidebar, the pet menu and the startup sprite.
  const CORNER='meoWWave:portrait-v5';
  let logo=null,logoCanvas=null,cornerKey='',loading=null;
  function portraitMode(){
    const mode=catMode();
    return {...mode,glass:false,winter:false,scene:'',air:mode.air==='snow'?'':mode.air};
  }
  function paintPortrait(url){
    for(const img of document.querySelectorAll('.side-logo img,.splash-cat img')){
      if(img.getAttribute('src')!==url)img.src=url;
      img.classList.add('is-cat');
    }
  }
  try{
    const cached=localStorage.getItem(CORNER);
    if(cached?.startsWith('data:image/webp'))paintPortrait(cached);
  }catch{}
  function syncLogoVisibility(){
    logo?.pause(body.classList.contains('fullscreen-player-open'));
  }
  new MutationObserver(syncLogoVisibility).observe(body,{attributes:true,attributeFilter:['class']});
  async function corner(){
    if(loading)return loading;
    const img=$('.side-logo img');
    if(!img)return;
    const mode=portraitMode();
    const key=JSON.stringify({...mode,music:false});
    const live=state.settings.companion!==false&&!state.settings.gameMode;
    if(!live && (!$('#startup-splash')||state.settings.startupAnimation===false)){
      logo?.destroy();logo=null;logoCanvas?.remove();logoCanvas=null;img.style.display='';
      return;
    }
    if(!logo){
      const size=img.offsetWidth||40;
      logoCanvas=document.createElement('canvas');
      logoCanvas.style.cssText='width:'+size+'px;height:'+size+'px;flex:none;scale:1.15';
      img.after(logoCanvas);img.style.display='none';
      let hover=false;
      logoCanvas.addEventListener('pointerenter',()=>{hover=true;logo?.wake()});
      logoCanvas.addEventListener('pointerleave',()=>{hover=false;logo?.wake()});
      logoCanvas.addEventListener('pointermove',rub);
      loading=import('./cat.mjs').then(m=>m.createCat(logoCanvas,{passive:true,front:true,yaw:0,size:88,mode,
        interval:()=>state.settings.animations===false?1000:hover?33:app.audio.paused?250:125
      })).then(model=>{
        logo=model;loading=null;cornerKey='';syncLogoVisibility();
        // Re-read the outfit in case the wearer changed it while WebGL loaded.
        return corner();
      }).catch(e=>{
        console.error(e);loading=null;logo?.destroy();logo=null;
        logoCanvas?.remove();logoCanvas=null;img.style.display='';
      });
      return loading;
    }
    if(cornerKey!==key||logoCanvas.dataset.music!==String(mode.music)){
      logo.set(mode);
      logoCanvas.dataset.music=String(mode.music);
    }
    if(cornerKey!==key){
      cornerKey=key;
      const url=logo.portrait();
      paintPortrait(url);
      try{localStorage.setItem(CORNER,url)}catch{}
    }
    if(!live){
      logo.destroy();logo=null;logoCanvas.remove();logoCanvas=null;img.style.display='';
    }
  }
  async function prepareSplash(){
    await corner();
    await $('.splash-cat img')?.decode().catch(()=>{});
  }
  let cornerFrame=0;
  function refreshCorner(){
    if (document.hidden || cornerFrame) return;
    cornerFrame=window.meowFrames.request(()=>{cornerFrame=0;if (state.booted) corner()});
  }
  document.addEventListener('visibilitychange',refreshCorner);
  window.addEventListener('plus:look',refreshCorner);
  S.on(refreshCorner);
  for(const event of ['playing','pause','ended']) app.audio.addEventListener(event,refreshCorner);
  refreshCorner();

  /* Котик прячется в левом верхнем углу и выпрыгивает по нажатию. */
  document.addEventListener('click',e=>{if(!e.target.closest('.side-logo'))return;e.preventDefault();e.stopImmediatePropagation();window.meowRewards.open('cat')},true);

  async function syncCat() {
    const want = state.settings.companion!==false && !state.settings.gameMode;
    if (!want) { window.meowFrames.cancel(trip.raf); $('.plus-rider')?.remove(); cat?.destroy(); cat = null; making = null; canvas = null; last = ''; return; }
    garage();
    const host = data.ride ? $('.plus-rider .plus-stage') : $('.plus-cat .plus-stage');
    if (!host) {
      cat?.destroy();cat=null;canvas=null;making=null;last='';
      return;
    }
    if (!canvas) { canvas = document.createElement('canvas'); canvas.setAttribute('aria-label','Котик Мяувик. Нажми, погладь или сожми его'); }
    if (canvas.parentElement!==host) host.append(canvas);
    const mode = catMode(), key = JSON.stringify(mode);
    if (!cat) { const target=canvas; making ||= import('./cat.mjs').then(m=>m.createCat(target,{mode,react,noStroke:true,head:()=>trip.head,interval:()=>body.classList.contains('fullscreen-player-open')||document.querySelector('.rw-screen')?1e9:Math.max(1000/45,hooks.frameInterval())})).catch(e=>{ console.error(e); $('.plus-cat')?.remove(); return null; });
      const made = await making; if (canvas!==target||state.settings.gameMode||state.settings.companion===false) { made?.destroy(); return; } cat = made; last = ''; }
    if (!canvas.dataset.rub) { canvas.dataset.rub = '1'; canvas.addEventListener('pointermove',rub); }
    if (key!==last) { const rode = last.includes('"ride":"')&&!last.includes('"ride":""'); last = key; cat?.set(mode); if (rode&&!mode.ride) cat?.home(); }
  }

  /* Прогулка: котик ездит по верхнему краю плеера, летающий транспорт кружит по всему окну. */
  const FLY = ['ufo','rocket','broom','plane','cloud'], SIZE = 210;
  const trip = {x:-1,y:-1,vy:0,dir:1,hold:null,raf:0,prev:0,next:4,head:{yaw:1,pace:1}};
  function garage() {
    let box = $('.plus-rider');
    if (!data.ride) { if (box) { window.meowFrames.cancel(trip.raf); box.remove(); } return; }
    if (box) { box.dataset.ride = data.ride; return; }
    box = document.createElement('div'); box.className = 'plus-rider'; box.dataset.ride = data.ride;
    box.innerHTML = `<div class="plus-stage"></div><button type="button" class="rider-grip" aria-label="Мяувик на прогулке. Нажми, чтобы посигналить, или перетащи"></button><div class="rider-bar"><button type="button" data-plus="ride-next" title="Другой транспорт" aria-label="Другой транспорт">${svg(pics.swap)}</button><button type="button" data-plus="ride-home" title="Позвать домой" aria-label="Позвать домой">${svg(pics.home)}</button></div>`;
    const grip = box.querySelector('.rider-grip');
    grip.onpointerdown = e => { if (e.button) return; grip.setPointerCapture(e.pointerId); trip.hold = {x:e.clientX-trip.x,y:e.clientY-trip.y,sx:e.clientX,sy:e.clientY,far:0}; };
    grip.onpointermove = e => { const h = trip.hold; if (!h) return rub(e); h.far = Math.max(h.far,Math.hypot(e.clientX-h.sx,e.clientY-h.sy)); if (h.far>6) { trip.x = e.clientX-h.x; trip.y = e.clientY-h.y; trip.vy = 0; } };
    grip.onpointerup = e => { const h = trip.hold; trip.hold = null; if (!h) return; if (h.far>6) { say(one(talk.pull),grip); return; } honk(grip,e); };
    grip.onpointercancel = () => trip.hold = null; grip.onclick = e => { if (!e.detail) honk(grip,e); };
    body.append(box); trip.x = Math.max(80,innerWidth*.32); trip.y = -1; trip.vy = 0; trip.prev = 0; trip.raf = window.meowFrames.request(drive);
  }
  // [фраза, тип волны, длительность сигнала, ноты: частота или [от, до]]
  const HORNS = {
    balloon:['Летим!','sine',.3,[[300,500]]],carpet:['Шшшух!','triangle',.3,[[500,900],[900,600]]],train:['Чух-чух! Ту-ту!','square',.25,[330,330]],skis:['Поехали!','triangle',.25,[[800,300]]],snail:['Не спеша...','sine',.4,[[250,200]]],
    bike:['Дзынь-дзынь!','sine',.16,[2100,2100]],moto:['Вррум! Би-ип!','sawtooth',.28,[[90,240],390]],scooter:['Бип-бип!','square',.12,[660,660]],
    skate:['Вжух!','triangle',.25,[[300,900]]],car:['Би-бииип!','square',.3,[415,415]],trike:['Динь!','sine',.3,[1568]],
    tractor:['Ту-туу! Тр-тр-тр!','sawtooth',.35,[150,120]],sled:['Динь-динь-динь!','sine',.14,[1760,2093,1760,2093]],surf:['Алоха!','sine',.3,[[500,800],[800,500]]],
    boat:['Ту-ууу!','sawtooth',.8,[130]],ufo:['Пиу-виу-виу!','sine',.22,[[400,1400],[1400,400],[400,1400]]],rocket:['Пуск! Вжжжух!','sawtooth',.9,[[70,900]]],
    broom:['Вииии! Колдую!','triangle',.14,[784,988,1175,1568]],plane:['От винта!','sawtooth',.45,[[180,320],[320,180]]],cloud:['Пуф-пуф!','sine',.3,[523,392]],
  };
  /* Сигнал: t тон [начало, длина, волна, от, до, дрожание], n шум [начало, длина, от, до]. */
  const many = (count,step,make) => Array.from({length:count},(_,i)=>make(i*step,i));
  const SOUNDS = {
    bike:{t:[[0,.35,'sine',2100],[0,.35,'sine',3170],[.18,.45,'sine',2100],[.18,.45,'sine',3170]]},
    moto:{t:many(14,.04,(at,i)=>[at,.035,'sawtooth',70+i*9,60+i*9]).concat([[.6,.25,'square',390]])},
    scooter:{t:[[0,.08,'square',950],[.13,.08,'square',950]]},
    skate:{n:[[0,.45,300,2500],[.48,.08,900,200]]},
    car:{t:[[0,.18,'square',415],[0,.18,'square',523],[.26,.6,'square',415],[.26,.6,'square',523]]},
    trike:{t:[[0,.6,'sine',1568],[0,.3,'sine',4700]]},
    tractor:{t:many(12,.07,at=>[at,.045,'sawtooth',55,40]).concat([[.9,.3,'square',220]])},
    sled:{t:many(8,.11,(at,i)=>[at,.09,'sine',i%2?2093:1760]),n:[[0,.9,7000,8000]]},
    surf:{n:[[0,1.2,200,1400]],t:[[.3,.6,'sine',500,800,7]]},
    boat:{t:[[0,1.3,'sawtooth',110],[0,1.3,'sawtooth',139]]},
    ufo:{t:[[0,1.2,'sine',700,900,14]]},
    rocket:{n:[[0,1.5,80,3000]],t:[[0,1.4,'sawtooth',40,400]]},
    broom:{t:many(7,.07,(at,i)=>[at,.25,'triangle',[784,880,988,1175,1319,1568,2093][i]])},
    plane:{t:[[0,1.2,'sawtooth',85,190,28]],n:[[0,1.2,500,900]]},
    cloud:{n:[[0,.18,900,300],[.28,.22,700,200]],t:[[0,.3,'sine',523,392]]},
    balloon:{n:[[0,.7,1200,500]],t:[[.1,.5,'sine',300,520]]},
    carpet:{t:[[0,.9,'triangle',440,880,6],[.3,.7,'sine',660,990,6]]},
    train:{n:[[0,.14,1500,700],[.22,.14,1500,700]],t:[[.5,.3,'square',330],[.5,.3,'square',392],[.9,.6,'square',330],[.9,.6,'square',392]]},
    skis:{n:[[0,.6,4000,900]],t:[[0,.5,'triangle',900,250]]},
    snail:{t:[[0,.5,'sine',260,180,4],[.6,.7,'sine',220,130,4]]}
  };
  function horn(ride) {
    if (state.settings.uiSounds===false) return;
    try {
      const s = SOUNDS[ride]||SOUNDS.car, a = sound ||= new AudioContext(), v = .06*(Number(state.settings.volume)||0)/100+.01; a.resume();
      const play = (src,into,at,len,level) => { const t = a.currentTime+at, g = a.createGain();
        g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(level,t+.012); g.gain.setValueAtTime(level,t+len*.6); g.gain.linearRampToValueAtTime(0,t+len);
        into.connect(g).connect(a.destination); src.start(t); src.stop(t+len+.02); return t; };
      for (const [at,len,type,from,to=from,shake] of s.t||[]) {
        const o = a.createOscillator(); o.type = type; const t = a.currentTime+at;
        o.frequency.setValueAtTime(from,t); o.frequency.linearRampToValueAtTime(to,t+len);
        if (shake) { const l = a.createOscillator(), d = a.createGain(); l.frequency.value = shake; d.gain.value = from*.12; l.connect(d).connect(o.frequency); l.start(t); l.stop(t+len); }
        play(o,o,at,len,v);
      }
      for (const [at,len,from,to] of s.n||[]) {
        const buf = a.createBuffer(1,Math.ceil(a.sampleRate*(len+.05)),a.sampleRate), d = buf.getChannelData(0);
        for (let i=0;i<d.length;i++) d[i] = Math.random()*2-1;
        const src = a.createBufferSource(), f = a.createBiquadFilter(), t = a.currentTime+at; src.buffer = buf; f.type = 'bandpass';
        f.frequency.setValueAtTime(from,t); f.frequency.exponentialRampToValueAtTime(to,t+len); src.connect(f);
        play(src,f,at,len,v*2.2);
      }
    } catch {}
  }
  const JOY = ['Ура!','Как весело!','Я счастлив!','Мяу-ху!'];
  /* Мышкой по котику: мурчит, сердечки и слова. */
  let rubbed = 0, rubAt = 0, lastRub = 0;
  function rub(e) {
    if (e.buttons) return;
    const now = performance.now(); if (now-lastRub>600) rubbed = 0; lastRub = now;
    rubbed += Math.min(40,Math.hypot(e.movementX||0,e.movementY||0));
    if (rubbed<140 || now-rubAt<1800) return;
    rubbed = 0; rubAt = now; (e.currentTarget===logoCanvas?logo:cat)?.act('purr'); react('stroke',e);
  }
  function honk(near,e) { cat?.act(one(['jump','spin','wow','hat'])); if (!FLY.includes(data.ride)) trip.vy = -430; say((HORNS[data.ride]||HORNS.car)[0]+' '+one(JOY),near); horn(data.ride); const h = near.parentElement; burst(h,h.clientWidth/2,h.clientHeight/2,['♪','✦','♥']); S.bump('pets'); }
  function drive(now) {
    const box = $('.plus-rider'); if (!box) return; trip.raf = window.meowFrames.request(drive);
    const dt = Math.min(.05,(now-trip.prev)/1000||0); trip.prev = now; if (document.hidden) return;
    const calm = state.settings.animations===false, fly = FLY.includes(data.ride), min = 62, max = innerWidth-SIZE-6, floor = ($('#player')?.getBoundingClientRect().top||innerHeight)-SIZE*.87;
    if (trip.y<0) trip.y = fly?floor-160:floor;
    if (!trip.hold) {
      // Наведение на котика его не останавливает, только на кнопки под ним, чтобы по ним можно было попасть.
      const wait = calm||Boolean(box.querySelector('.rider-bar:hover')), speed = wait?0:({rocket:190,plane:165,moto:160,car:150,skate:120,tractor:60,cloud:50}[data.ride]||105);
      trip.head.pace = wait?.15:speed/110; trip.x += trip.dir*speed*dt;
      if (trip.x>max) { trip.x = max; trip.dir = -1; } if (trip.x<min) { trip.x = min; trip.dir = 1; }
      if (fly) { const goal = Math.max(20,floor*.52+Math.sin(now/3400)*floor*.36); trip.y += (goal-trip.y)*Math.min(1,dt*(wait?0:.9)); }
      else { trip.vy += 1500*dt; trip.y += trip.vy*dt; if (trip.y>=floor) { if (trip.vy>560) { cat?.act('wow'); say(one(talk.ground)); } trip.y = floor; trip.vy = 0; } trip.next -= dt; if (!wait&&trip.next<0) { trip.next = 6+Math.random()*9; trip.vy = -380; } }
    }
    trip.x = Math.max(0,Math.min(innerWidth-SIZE,trip.x)); trip.y = Math.max(-20,Math.min(floor,trip.y)); trip.head.yaw = trip.dir>0?1:-1;
    box.style.transform = `translate(${trip.x.toFixed(1)}px,${trip.y.toFixed(1)}px)`;
  }
  function go(id) { if (id&&!S.owns('ride',id)) return; data.ride = id; if (id) S.once('ride',id); S.changed(); syncCat(); if (id) setTimeout(()=>say(one(talk.ride)),500); }
  function snow() { const o = data.outfit; if (catMode('').air) o.air = ''; else o.air = 'snow'; S.changed(); app.toast('Вокруг Мяувика: '+(catMode('').air?S.cat.airs[catMode('').air].toLowerCase():'ничего не падает')); }

  /* Уголок на главной */
  const svg = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
  const pics = {fish:'<path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0Zm15 0 4-4v8Z"/><path d="M8 11h.01"/>',dress:'<path d="m8 3-5 4 2 4 2-1v11h10V10l2 1 2-4-5-4a4 4 0 0 1-8 0Z"/>',help:'<path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.4A8.5 8.5 0 1 1 21 12Z"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1.8-1.1 1.6M12 16.5h.01"/>',game:'<path d="M7 7h10a5 5 0 0 1 4.8 6.4l-.9 3a2.3 2.3 0 0 1-4 .8L15 15H9l-1.9 2.2a2.3 2.3 0 0 1-4-.8l-.9-3A5 5 0 0 1 7 7Z"/><path d="M8 9.5v3M6.5 11h3M15.5 11h.01M18 12h.01"/>',swap:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',home:'<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4Z"/>',ride:'<circle cx="5.500" cy="16.500" r="3.500"/><circle cx="18.500" cy="16.500" r="3.500"/><path d="M5.500 16.500 9 9h6l3.500 7.500M9 9l3.500 7.500L15 9M14 5.500h2.500L15 9M7.500 7H10"/>',snow:'<path d="M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9.500 3.800 12 6l2.500-2.200M9.500 20.200 12 18l2.500 2.200"/>',medal:'<circle cx="12" cy="9" r="5.500"/><path d="m8.500 13.500-1.700 7 5.200-2.800 5.200 2.800-1.700-7"/>',nick:'<path d="M4 19 10 5h1l6 14M6 14.500h9M18 6l1 2.200 2.200 1-2.200 1-1 2.200"/>',brush:'<path d="M14 4 20 10 10 20l-6 0 0-6Z"/><path d="m12 6 6 6"/>'};
  /* В настройках фон замирает: иначе видеокарта заново размывает весь экран каждый кадр. */
  const calm = () => body.classList.toggle('calm-settings',state.view==='settings');
  const viewBox = $('#view'); if (viewBox) new MutationObserver(calm).observe(viewBox,{childList:true});

  /* Промокоды проверяет только сервер: в файлах приложения их нет. */
  async function redeem() {
    const input = $('#promo-code'), code = input?.value.trim(); if (!code) return;
    if(input.disabled)return;
    input.disabled=true;
    try{await S.redeem(code);input.value=''}
    catch(e){app.toast(e.message||'Нет связи с сервером',true)}
    finally{input.disabled=false}
  }
  document.addEventListener('click',e=>{ if (e.target.closest('[data-plus=promo]')) redeem(); });

  /* Поддержка: передаём боту профиль, чтобы в репорте были ник и статистика. */
  async function openSupport() {
    let url = links.support;
    if (links.api) try {
      const r = await fetch(links.api+'/link',{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(5000),
        body:JSON.stringify({app:String(data.id),nick:window.meowNick||state.user?.name,likes:state.likes?.length||0,played:state.history?.length||0})});
      url = (await r.json()).url||url;
    } catch (e) { console.error(e); }
    api.openExternal(url);
  }

  /* Режим игры */
  let low = null;
  function game(on) { state.settings.gameMode = on; app.applyAppearance(); app.scheduleSettingsSave(); app.toast(on?'Режим игры включён: эффекты выключены, музыка играет':'Режим игры выключен, эффекты вернулись'); if (state.view==='home') app.renderHome(); }
  function appearance() {
    const s = state.settings; body.classList.toggle('game-mode',Boolean(s.gameMode));
    $('#rail-game')?.setAttribute('aria-pressed',String(Boolean(s.gameMode)));
    const boost = document.querySelector('input[data-setting="gameMode"]');
    if (boost) boost.checked = Boolean(s.gameMode);
    if (low!==Boolean(s.gameMode)) { const first = low===null; low = Boolean(s.gameMode); if (!first||low) api.memorySaver?.(low); if (low) { S.bump('game'); cat?.destroy(); cat = null; making = null; canvas = null; } if (!first&&state.view==='home'&&state.booted) queueMicrotask(()=>app.renderHome()); }
    S.once('themes',(s.themePreset||'')+':'+s.uiTheme); if (s.themePreset==='newyear') S.once('present','newyear');
    clearTimeout(appearance.t); appearance.t = setTimeout(syncCat,60);
    window.dispatchEvent(new Event('plus:look'));
  }

  /* Настройка плеера: применяется сразу и хранится у каждого пользователя отдельно. */
  const PK = 'meoWWave:player', base = {bg:'theme',a:'#7c5cff',b:'#ff5fa2',angle:110,image:'',dim:45,radius:-1,glow:0,button:'theme',color:'',cover:'theme',line:'theme',pattern:'none',ink:''};
  let look = {...base}; try { Object.assign(look,JSON.parse(localStorage.getItem(PK))||{}); } catch {}
  function dressPlayer() {
    const p = $('#player'), st = p.style, back = {solid:`linear-gradient(${look.a},${look.a})`,gradient:`linear-gradient(${look.angle}deg,${look.a},${look.b})`,flow:`linear-gradient(${look.angle}deg,${look.a},${look.b},${look.a})`,image:look.image?`linear-gradient(rgba(0,0,0,${look.dim/100}),rgba(0,0,0,${look.dim/100})),url("${look.image}")`:''}[look.bg]||'';
    p.dataset.bg = back?look.bg:''; p.dataset.button = look.button; p.dataset.cover = 'theme'; p.dataset.line = look.line; p.dataset.pattern = look.pattern;
    st.setProperty('--my-bg',back||'none'); p.toggleAttribute('data-round',look.radius>=0); st.setProperty('--my-radius',look.radius+'px'); st.setProperty('--my-glow',String(look.glow/100));
    p.toggleAttribute('data-tint',Boolean(look.color)); st.setProperty('--my-color',look.color||'var(--accent)'); st.setProperty('--my-on',look.color&&app.relativeLuminance([1,3,5].map(i=>parseInt(look.color.slice(i,i+2),16)).join(','))>.35?'#101014':'#fff'); p.toggleAttribute('data-ink',Boolean(look.ink)); st.setProperty('--my-ink',look.ink||'inherit');
    window.dispatchEvent(new Event('plus:look'));
  }
  function editor() {
    if ($('.plus-editor')) return;
    const d = document.createElement('dialog'); d.className = 'plus-editor'; d.setAttribute('aria-label','Мой плеер');
    const opts = (key,list) => `<label>${list.shift()}<select data-look="${key}">${list.map(([v,t])=>`<option value="${v}" ${look[key]===v?'selected':''}>${t}</option>`).join('')}</select></label>`, range = (key,t,min,max) => `<label>${t}<input type="range" data-look="${key}" min="${min}" max="${max}" value="${look[key]}"></label>`, color = (key,t) => `<label>${t}<input type="color" data-look="${key}" value="${look[key]||'#ffffff'}"></label>`;
    const draw = () => { d.innerHTML = `<header><h2>Мой плеер</h2><button type="button" data-x="close" aria-label="Закрыть">×</button></header><p>Плеер внизу меняется сразу.</p><div class="plus-presets">${presets.map((p,i)=>`<button type="button" data-x="${i}" style="color:${p[1].ink||'#fff'};--p:${p[1].bg==='theme'?'var(--color-player)':`linear-gradient(${p[1].angle||110}deg,${p[1].a},${p[1].b||p[1].a})`}">${p[0]}</button>`).join('')}</div>
      <div class="plus-fields">${opts('bg',['Фон',['theme','Как в теме'],['solid','Один цвет'],['gradient','Градиент'],['flow','Бегущий градиент'],['image','Своя картинка']])}
      ${look.bg==='theme'||look.bg==='image'?'':color('a','Первый цвет')}${look.bg==='gradient'||look.bg==='flow'?color('b','Второй цвет')+range('angle','Угол',0,360):''}${look.bg==='image'?'<label>Картинка<button type="button" data-x="image">Выбрать файл</button></label>'+range('dim','Затемнение',0,90):''}
      ${opts('pattern',['Узор',['none','Без узора'],['paws','Лапки'],['stars','Звёзды'],['waves','Волны'],['dots','Точки']])}${range('radius','Скругление',0,44)}${range('glow','Свечение',0,100)}
      ${opts('button',['Кнопка «Играть»',['theme','Как в теме'],['round','Круг'],['square','Квадрат'],['drop','Капля'],['flower','Цветок'],['paw','Щит']])}${opts('cover',['Обложка',['theme','Как в теме'],['circle','Круг'],['spin','Крутится как пластинка'],['hex','Шестиугольник'],['big','Без рамки']])}${opts('line',['Полоса трека',['theme','Как в теме'],['thick','Толстая'],['neon','Неон'],['rainbow','Радуга']])}
      ${color('color','Цвет кнопок')}${color('ink','Цвет текста')}</div><footer><button type="button" data-x="layout">Расположение кнопок</button><button type="button" data-x="reset">Сбросить</button><button type="button" class="is-main" data-x="close">Готово</button></footer>`; };
    const keep = () => { try { localStorage.setItem(PK,JSON.stringify(look)); } catch { look.image = ''; app.toast('Картинка слишком большая',true); } dressPlayer(); };
    d.addEventListener('input',e=>{ const k = e.target.dataset.look; if (!k) return; look[k] = e.target.type==='range' ? Number(e.target.value) : e.target.value; keep(); S.bump('custom'); if (k==='bg') draw(); });
    d.addEventListener('click',e=>{ const x = e.target.closest('button')?.dataset.x; if (x===undefined) return;
      if (x==='close') return d.close(); if (x==='reset') { look = {...base}; keep(); return draw(); } if (x==='layout') { d.close(); return window.meowModules.playerLayout.edit(layoutHost()); }
      if (x==='image') { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { try { const m = await createImageBitmap(i.files[0]), k = Math.min(1,1400/m.width), c = document.createElement('canvas'); c.width = m.width*k; c.height = m.height*k; c.getContext('2d').drawImage(m,0,0,c.width,c.height); look.image = c.toDataURL('image/webp',.82); keep(); } catch { app.toast('Не удалось открыть картинку',true); } }; return i.click(); }
      look = {...base,...presets[x][1]}; keep(); S.bump('custom'); draw(); });
    d.addEventListener('keydown',e=>{ e.stopPropagation(); if (e.key==='Escape') d.close(); }); d.addEventListener('close',()=>d.remove()); draw(); body.append(d); d.show();
  }
  const layoutHost = () => ({state,icon:app.icon,toast:app.toast,applyAppearance:app.applyAppearance,scheduleSettingsSave:app.scheduleSettingsSave,$:app.$,$$:app.$$});
  const presets = [['Тема',{bg:'theme',a:'#222',b:'#222'}],['Аврора',{bg:'flow',a:'#0f766e',b:'#6d28d9',color:'#b8fff0',glow:35}],['Конфета',{bg:'flow',a:'#ff5fa2',b:'#8b5cff',color:'#ffffff',radius:36,button:'flower',ink:'#ffffff'}],['Киберпанк',{bg:'gradient',a:'#12002e',b:'#3a0050',color:'#2ef2ff',ink:'#f5eaff',radius:6,glow:70,button:'square',line:'neon'}],['Космос',{bg:'gradient',a:'#070a24',b:'#2a1a6e',color:'#a7b2ff',ink:'#eef0ff',pattern:'stars',cover:'spin'}],['Лапки',{bg:'solid',a:'#ffe1ea',b:'#ffe1ea',color:'#e0558c',ink:'#4a2436',pattern:'paws',radius:34}],['Лес',{bg:'gradient',a:'#0e2b1c',b:'#2f6b3f',color:'#c9f59a',ink:'#f0f9e8',pattern:'waves'}],['Зима',{bg:'gradient',a:'#0b2a4a',b:'#a11f35',color:'#ffffff',ink:'#ffffff',pattern:'stars',glow:25}]];

  /* Подтверждение вместо системного окна, которое WebView2 может не показать. */
  hooks.plusConfirm = (title,text,yes) => new Promise(done=>{
    const d = document.createElement('dialog'); d.className = 'plus-confirm'; d.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><footer><button type="button" value="">Отмена</button><button type="button" class="is-danger" value="1">${esc(yes)}</button></footer>`;
    let ok = false; d.onclick = e => { if (e.target.tagName==='BUTTON') { ok = Boolean(e.target.value); d.close(); } }; d.addEventListener('keydown',e=>e.stopPropagation()); d.addEventListener('close',()=>{ d.remove(); done(ok); }); body.append(d); d.showModal(); d.querySelector('button').focus();
  });
  hooks.plusSkins = () => { const all = app.allThemePresets(); return NEW.filter(id=>all[id]).map(id=>({id,name:all[id].label,on:state.settings.themePreset===id,a:all[id].colors.accent,b:all[id].colors.background,c:all[id].colors.player})); };
  hooks.plusButtons = () => [links.discord&&{label:'Discord мода',url:links.discord},links.download&&{label:'Скачать meoWWave',url:links.download}].filter(Boolean);
  hooks.appFonts = () => S.cat.appFonts;
  // Свой файл шрифта важнее выбранного из списка.
  document.addEventListener('click',e=>{ if (e.target.closest('[data-action=pick-font]')) { state.settings.appFont = ''; app.scheduleSettingsSave(); } },true);
  hooks.plusHome = syncCat; hooks.plusAppearance = appearance;
  const discord = () => app.updateDiscord();
  setInterval(()=>{ if (state.settings.discordActivity) discord(); },20000);
  document.addEventListener('change',e=>{ const k = e.target.dataset?.setting; if (k==='discordActivity') setTimeout(discord,400); if (k==='gameMode') app.toast(state.settings.gameMode?'Режим игры включён':'Режим игры выключен'); });
  document.addEventListener('click',e=>{
    const b = e.target.closest('[data-plus]'); if (!b) return; const k = b.dataset.plus;
    if (k==='support') { if (S.club()) { api.copyText('Мяу Клуб, ID '+data.id); app.toast('Клубная пометка скопирована, вставь её в сообщение'); } openSupport(); }
    else if (k==='club') window.meowRewards.open('club'); else if (k==='wardrobe') window.meowRewards.open('cat','head'); else if (k==='places') window.meowRewards.open('cat','scene'); else if (k==='ride') window.meowRewards.open('cat','ride'); else if (k==='air') window.meowRewards.open('cat','air');
    else if (k==='awards') window.meowRewards.open('badges'); else if (k==='nick') window.meowRewards.open('name','gradient');
    else if (k==='snow') snow(); else if (k==='ride-home') go(''); else if (k==='ride-next') { const all = Object.keys(S.cat.rides); go(all[(all.indexOf(data.ride)+1)%all.length]); }
    else if (k==='feed') { cat?.act('eat'); say(one(talk.feed)); const h = $('.plus-stage'); burst(h,h.clientWidth/2,h.clientHeight/2,['🐟','♥']); S.bump('feed'); setTimeout(()=>voice('purr'),700); }
    else if (k==='game') game(!state.settings.gameMode); else if (k==='player') editor();
    else if (k==='skin') { if (b.dataset.skinId==='newyear'&&state.settings.winterMode==='off') state.settings.winterMode = 'auto'; app.applyThemePreset(b.dataset.skinId); }
  });
  window.addEventListener('plus:snow',e=>S.bump('snow',e.detail/900));
  for (const el of app.audioEls||[app.audio]) for (const n of ['play','pause','ended']) el.addEventListener(n,()=>setTimeout(()=>{ if (canvas) syncCat(); },150));
  S.on(()=>{ syncCat(); });
  window.meowPlus = {go,trip,catMode,prepareSplash,react,look:()=>look,cat:()=>cat};
  dressPlayer(); if (data.ride) setTimeout(syncCat,1500); idle = setTimeout(bored,40000);
})();
