'use strict';
// Страница наград: значки, достижения, ник, гардероб Мяувика, Мяу Клуб, промокоды.
(() => {
  const app = window.__volnaApp, S = window.meowStore, {data,cat} = S, {badges,gradients,fonts,wear,furs,effects,achievements} = cat;
  const esc = app.escapeHtml, $ = s => document.querySelector(s);
  let screenRoot = null, viewer = null, tab = 'badges', selected = '', group = 'Все', slot = 'head', nameTab = 'gradient', garage = '', filter = 'all', jobs = {};
  const models = () => jobs.m ||= import('./scene.mjs'), kitty = () => jobs.c ||= import('../plus/cat.mjs');
  const ribbon = g => { const c = g.colors.length>1 ? g.colors : [g.colors[0],'color-mix(in srgb,'+g.colors[0]+' 45%,#fff)']; return 'linear-gradient(90deg,'+[...c,c[0]].join(',')+')'; };
  // Catalogue thumbnails are bundled WebP assets. Only custom models need Three.js.
  const thumbs=new Map(Object.values(badges).map(b=>[b.model+b.color,'rewards/thumbs/'+b.model+'-'+b.color.slice(1).toLowerCase()+'.webp']));
  const thumb=b=>b.image || thumbs.get(b.model+b.color);
  const picture=async b=>thumb(b)||(await models()).thumbnail(b.model,b.color);
  const warmed=new Set();
  function warm(look){
    if(look.font&&look.font!=='plain'&&Object.hasOwn(fonts,look.font)){
      document.fonts.load('24px "mw-'+look.font+'"','АяAa').catch(()=>{});
    }
    for(const b of look.badges||[]){
      const src=b&&thumb(b);
      if(!src||src.startsWith('data:')||warmed.has(src))continue;
      warmed.add(src);
      const img=new Image();img.src=src;img.decode().catch(()=>warmed.delete(src));
    }
  }
  function featured(look){
    const chosen=app.state.hooks.localProfile?.().featured;
    if(Array.isArray(chosen))return chosen.slice(0,5).filter(id=>S.owns('badge',id)).map(S.badge).filter(Boolean);
    const items=look.badge?[look.badge]:[];
    for(const b of S.allBadges()){
      if(items.length===5)break;
      if(b.id!==look.badge?.id&&S.owns('badge',b.id))items.push(b);
    }
    return items;
  }
  const how = (kind,id,x) => x.club ? 'Входит в Мяу Клуб' : x.owner ? 'Выдаёт создатель' : (achievements.find(a=>a.extra===kind+":"+id||(a.kind===kind&&a.item===id))?.text || '');
  const name = () => window.meowNick || app.state.user?.name || 'Твой ник';

  /* Ник рядом с аватаром, в профиле и в примерах. */
  function dress(el,look) {
    const animated = look.effect && look.effect!=='still';
    el.classList.toggle('rw-gradient',Boolean(look.gradient || animated));
    if (look.gradient || animated) el.style.setProperty('--rw-gradient',ribbon(look.gradient || {colors:['currentColor','var(--desk-accent, var(--accent))']}));
    else el.style.removeProperty('--rw-gradient');
    el.dataset.fx = look.effect || ''; el.style.fontFamily = look.font==='plain' ? 'var(--font-plain)' : look.font ? '"mw-'+look.font+'",var(--font)' : '';
    el.style.setProperty('--rw-tone',look.gradient?.colors[0] || 'var(--accent)');
  }
  async function decorate() {
    const look = S.nick(); let pic = '';
    if(look.badge)pic=thumb(look.badge);
    if(look.badge&&!pic){try{pic=await picture(look.badge)}catch{}}
    for (const el of document.querySelectorAll('#side-user-name,.profile-dialog .account-name')) {
      dress(el,look);
      if(el.closest('.profile-identity'))continue;
      const anchor = el.closest('button') || el, next = anchor.nextElementSibling;
      let mark = next?.classList.contains('rw-mark') ? next : null;
      if (!pic) { mark?.remove(); continue; }
      if (!mark) { mark = document.createElement('button'); mark.type = 'button'; mark.className = 'rw-mark'; const img = document.createElement('img'); img.alt = ''; mark.append(img); anchor.after(mark); }
      if (mark.firstElementChild.src!==pic) mark.firstElementChild.src = pic;
      mark.title = look.badge.name; mark.setAttribute('aria-label','О значке: '+look.badge.name);
      mark.onclick = e => { e.stopPropagation(); showBadge(look.badge,mark); };
    }
    const card = $('.profile-dialog .profile-identity');
    if (card) {
      card.querySelector('.account-avatar').classList.toggle('is-club',!!look.club);
      const banner=card.querySelector('.profile-banner');
      if(!banner.style.getPropertyValue('--profile-art')){
        banner.style.setProperty('--club-art',data.banner && S.club() ? 'url("'+data.banner+'")' : 'none');
      }
      const row=card.querySelector('.profile-medals');
      const visible=featured(look);
      const key=JSON.stringify(visible.map(b=>[b.id,b.color,b.model,b.name]));
      if(row.dataset.items!==key){
        row.dataset.items=key;
        row.replaceChildren();
        for(const badge of visible){
          const button=document.createElement('button');
          button.type='button';button.title=badge.name;button.setAttribute('aria-label','Награды · '+badge.name);
          button.onclick=()=>showBadge(badge,button);
          const img=new Image();img.alt='';
          const src=thumb(badge);
          if(src)img.src=src;
          else picture(badge).then(url=>img.src=url).catch(()=>button.remove());
          button.append(img);row.append(button);
        }
      }
    }
  }
  /** Модель значка: крутится мышью. Свой значок показывается картинкой. */
  async function view(host,b) {
    if (b.image) { const i = new Image(); i.src = b.image; i.alt = b.name; host.replaceChildren(i); return null; }
    const c = document.createElement('canvas'); c.width = c.height = 280; host.replaceChildren(c);
    try {
      return await (await models()).showAward(c,b.model,b.color,app.state.settings.animations===false);
    } catch (e) { console.error(e); host.textContent = '3D недоступно на этом устройстве'; return null; }
  }
  async function showBadge(b,trigger) {
    const d = document.createElement('dialog'); d.className = 'rw-mark-card'; d.setAttribute('aria-label',b.name);
    d.innerHTML = '<div class="rw-view"></div><h2></h2><p></p><button type="button" class="rw-main">Закрыть</button>';
    d.querySelector('h2').textContent = b.name; d.querySelector('p').textContent = b.text;
    let v = null; d.querySelector('button').onclick = () => d.close();
    d.onclick = e => { if (e.target===d) d.close(); };
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('close',()=>{ v?.destroy(); v = 'closed'; d.remove(); trigger.focus(); },{once:true});
    document.body.append(d); d.showModal(); d.querySelector('button').focus();
    const made = await view(d.querySelector('.rw-view'),b); if (v==='closed') made?.destroy(); else v = made;
  }

  const ico = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
  // Раздел: [id, название, иконка, пояснение]
  const sections = {
    badges:['Значки','<circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.5-1.700 7 5.200-2.800 5.200 2.800-1.700-7"/>','Выбери значок и надень его рядом с ником. Модель крутится мышкой.'],
    goals:['Достижения','<path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4c0 3 1 4.500 3.500 5M17 6h3c0 3-1 4.500-3.500 5M12 14v4M8.500 20h7"/>','Слушай музыку и играй с котиком. Трек засчитывается после 30 секунд, а короткий после половины.'],
    name:['Ник и шрифты','<path d="M4 19 10 5h1l6 14M6 14.500h9M18 6l1 2.200 2.200 1-2.200 1-1 2.200"/>','Цвет, движение и шрифт ника. Шрифт приложения выбирается отдельно.'],
    cat:['Мяувик','<path d="M5 9V4l4 3h6l4-3v5c1 2 1.500 3.500 1.500 5A7 7 0 0 1 12 20a7 7 0 0 1-8.500-6c0-1.500.5-3 1.500-5ZM9 13h.01M15 13h.01M11 16h2"/>','Одежда, транспорт, места и снег вокруг котика.'],
    club:['Мяу Клуб','<path d="m6 4h12l4 6-10 11L2 10ZM2 10h20M9 4l-1 6 4 11 4-11-1-6"/>','Привилегия для тех, кто хочет выделяться.'],
    code:['Ввести код','<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4ZM14 7v10"/>','Активируйте одноразовый промокод на награду или Мяу Клуб.'],
  };
  const lock = '<svg class="rw-lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>';
  const pill = x => x.club ? '<b class="rw-club">Клуб</b>' : '';
  const chips = (list,now,key) => '<div class="rw-chips'+(key==='group'?' rw-filters':'')+'">'+list.map(([id,t])=>`<button type="button" data-${key}="${esc(id)}" aria-pressed="${id===now}">${esc(t)}</button>`).join('')+'</div>';
  /* Сколько осталось до значка */
  function gauge(id) { const a = achievements.find(a=>a.kind==='badge'&&a.item===id); if (!a) return ''; const n = Math.min(a.goal,Math.floor(S.progress()[a.metric]||0)); return `<progress max="${a.goal}" value="${n}"></progress><small>${n} из ${a.goal}</small>`; }
  /* Картинка награды в списке достижений */
  function prize(a) {
    if (a.kind==='badge') { const b = badges[a.item]; return `<img alt="" data-model="${esc(b.model)}" data-color="${esc(b.color)}">`; }
    if (a.kind==='gradient') return `<i style="background:${ribbon(gradients[a.item])}"></i>`;
    if (a.kind==='wear'||a.kind==='fur') return `<img alt="" src="plus/pics/${a.kind}-${a.item}.webp">`;
    if (a.kind==='font') return `<b style="font-family:'mw-${a.item}'">Аб</b>`;
    return '';
  }
  // One notification and one chime for a batch of simultaneous unlocks.
  app.state.hooks.rewardEarned=batch=>{
    for(const a of batch.fresh||[])window.mwNotify?.('🏆',a.name,S.rewardName(a),'goals','achievement:'+a.id);
    if(batch.gift)window.mwNotify?.('🎁','Награда получена',batch.gift.club?'Мяу Клуб':S.badge(batch.gift.id)?.name,batch.gift.club?'club':'badges');
  };

  const pages = {
    badges() {
      let list = S.allBadges().map(b=>({...b,has:S.owns('badge',b.id)}));
      if (S.club()&&data.ownBadge) list.unshift({...S.badge('own'),has:true});
      const mine = list.filter(b=>b.has).length, total = list.length;
      list = list.filter(b=>filter==='all'||(filter==='mine'?b.has:!b.has)).sort((a,b)=>b.has-a.has);
      if (!list.some(b=>b.id===selected)) selected = list.some(b=>b.id===data.badge) ? data.badge : list[0]?.id;
      const b = list.find(x=>x.id===selected); if (!b) return chips([['all','Все'],['mine','Мои'],['rest','Ещё не получены']],filter,'filter')+'<p>Здесь пока пусто.</p>';
      return `<div class="rw-badges"><section class="rw-show"><div class="rw-view"></div><h3>${esc(b.name)}</h3><p>${esc(b.text)}</p>
        <small class="rw-how ${b.has?'has':''}">${b.has?'Получен':lock+'Не получен'}</small>${b.has?'':gauge(b.id)}${b.has?`<button type="button" class="rw-main" data-wear>${data.badge===b.id?'Снять':'Надеть у ника'}</button>`:''}</section>
        <section>${chips([['all','Все '+total],['mine','Мои '+mine],['rest','Ещё не получены '+(total-mine)]],filter,'filter')}<div class="rw-grid">${list.map(x=>`<button type="button" class="rw-item ${x.has?'':'locked'} ${x.id===selected?'active':''}" data-badge="${esc(x.id)}" title="${esc(x.text)}">
        <img alt="" ${x.image?`src="${esc(x.image)}"`:`data-model="${esc(x.model)}" data-color="${esc(x.color)}"`}><span>${esc(x.name)}</span>${x.id===data.badge&&x.has?'<i>Надет</i>':''}</button>`).join('')}</div></section></div>`;
    },
    goals() {
      const value = S.progress(), done = achievements.filter(a=>S.completed(a.id)).length;
      const groups = ['Все','Музыка','Привычка','Открытия','Марафоны','Время','Праздники','Мяувик','Зима','Оформление','Приложение'];
      const list = achievements.filter(a=>group==='Все'||a.group===group).map(a=>({...a,got:data.done[a.id]||S.fullAccess(),now:S.fullAccess()?a.goal:Math.min(a.goal,Math.floor(value[a.metric]||0))}))
        .sort((a,b)=>Boolean(a.got)-Boolean(b.got) || a.tier-b.tier || b.now/b.goal-a.now/a.goal);
      return `<div class="rw-total"><strong>${done} из ${achievements.length}</strong><progress max="${achievements.length}" value="${done}"></progress></div>`+chips(groups.map(g=>[g,g]),group,'group')+
        '<div class="rw-goals">'+list.map(a=>{
          const label=esc(S.rewardName(a));
          const reward=a.got&&a.kind==='badge'
            ? `<button type="button" class="rw-earned" data-show="${a.item}" title="Показать значок">${label}</button>`
            : `<small class="rw-earned">${label}</small>`;
          return `<article class="${a.got?'done':''}"><span class="rw-prize">${prize(a)}</span><div>
            <div class="rw-goal-line"><strong>${esc(a.name)}</strong><progress aria-label="${esc(a.name)}" max="${a.goal}" value="${a.got?a.goal:a.now}"></progress><b>${a.got?'Получено':a.now+' / '+a.goal}</b></div>
            <p>${esc(a.text)}</p>${reward}</div></article>`;
        }).join('')+'</div>';
    },
    name() {
      const row = (kind,list,now,style) => Object.entries(list).map(([id,x])=>{ const has = S.owns(kind,id); return `<button type="button" class="rw-color" data-pick="${kind}" data-id="${id}" aria-pressed="${now===id}" ${has?'':'data-locked'}>
        <strong ${style(id,x)}>${esc(name())}</strong><small>${has?esc(x.name):lock+esc(x.name)+'. '+esc(how(kind,id,x))}</small>${pill(x)}</button>`; }).join('');
      const g = gradients[data.gradient] || gradients.jade;
      const plain = (id,t,sub,css='') => `<button type="button" class="rw-color" data-pick="font" data-id="${id}" aria-pressed="${data.font===id}"><strong ${css}>${esc(name())}</strong><small>${sub}</small></button>`;
      const lists = {
        gradient:()=>`<button type="button" class="rw-color" data-pick="gradient" data-id="" aria-pressed="${!data.gradient}"><strong>${esc(name())}</strong><small>Обычный</small></button>`+row('gradient',gradients,data.gradient,(i,x)=>`class="rw-gradient" style="--rw-gradient:${ribbon(x)}"`),
        font:()=>{
          const pick = (o,paid) => Object.fromEntries(Object.entries(o).filter(([,x])=>Boolean(x.club)===paid));
          const fx = i=>`class="rw-gradient" data-fx="${i}" style="--rw-gradient:${ribbon(g)};--rw-tone:${g.colors[0]}"`, face = i=>`style="font-family:'mw-${i}'"`;
          return '<h4 class="rw-sub">Статичные</h4>'+plain('','','Как в приложении')+plain('plain','','Обычный','style="font-family:var(--font-plain)"')+row('font',pick(fonts,false),data.font,face)
            +'<h4 class="rw-sub">Анимированные</h4>'+row('effect',pick(effects,false),data.effect,fx)
            +'<h4 class="rw-sub rw-paid">С подпиской Мяу Клуб</h4>'+row('font',pick(fonts,true),data.font,face)+row('effect',pick(effects,true),data.effect,fx);
        },
      };
      return `
        ${chips([['gradient','Цвет ника'],['font','Шрифты']],nameTab,'nametab')}<div class="rw-goals">${lists[nameTab]()}</div>`;
    },
    cat() {
      const o = cat.outfit(data.outfit), slots = {ride:'Транспорт',scene:'Место',air:'Снег и частицы',head:'На голову',face:'На мордочку',neck:'На шею',back:'За спину',fur:'Мех'};
      const free = list => Object.entries(list).map(([id,n])=>[id,{name:n,free:S.owns(slot,id)}]);
      const items = slot==='scene' ? free(cat.scenes) : slot==='ride' ? free(cat.rides) : slot==='air' ? free(cat.airs) : slot==='fur' ? Object.entries(furs) : Object.entries(wear).filter(([,x])=>x.slot===slot);
      const empty = slot==='scene' ? 'plain' : '';
      if(slot!=='fur'){
        const index=items.findIndex(([id])=>id===empty);
        if(index!==-1)items.splice(index,1);
        items.unshift([empty,{name:'Ничего',free:true}]);
      }
      const kindOf = {ride:'ride',scene:'scene',fur:'fur',air:'air'}[slot]??'wear', face = id => kindOf&&id!==empty&&id!=='auto' ? `<img alt="" loading="lazy" src="plus/pics/${kindOf}-${id}.webp">` : kindOf ? ico(id===empty?'<circle cx="12" cy="12" r="8"/><path d="m6.500 6.500 11 11"/>':'<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/><circle cx="12" cy="12" r="3"/>') : '';
      const now = slot==='scene' ? o.scene||'plain' : slot==='ride' ? garage : slot==='air' ? o.air||'' : slot==='fur' ? o.fur||'pearl' : o[slot]||'';
      return `<div class="rw-badges"><section class="rw-show"><div class="rw-cat"></div><h3>${esc(items.find(([id])=>id===now)?.[1].name||"Мяувик")}</h3><p>${esc(cat.describe(slot,now))}</p>${slot==='ride'&&garage?`<div class="club-buttons"><button type="button" class="rw-main" data-go="${data.ride===garage?'':garage}">${data.ride===garage?'Позвать домой':'Поехали'}</button></div>`:''}</section>
        <section>${chips(Object.entries(slots),slot,'slot')}<div class="rw-grid rw-wear">${items.map(([id,x])=>{const kind=kindOf,has=x.free||S.owns(kind,id);return `<button type="button" class="rw-item ${has?'':'locked'}" data-cloth="${id}" title="${esc(cat.describe(slot,id))}" aria-pressed="${id===now}" ${has?'':'data-locked'}>${face(id)}<span>${esc(x.name)}</span><small>${has?(id===now?(id===empty?'Выбрано':slot==='ride'?(data.ride===id?'Катается':'Выбран'):['scene','air'].includes(slot)?'Выбрано':'Снять'):slot==='ride'&&id&&data.ride===id?'Катается':''):lock+esc(how(kind,id,x))}</small>${pill(x)}</button>`}).join('')}</div></section></div>`;
    },
    club() {
      const on = S.club(), end = S.clubEnds(), perks = [
        ['Свой значок из файла','PNG, JPG или GIF рядом с ником','<path d="M4 5h16v14H4ZM4 16l5-5 4 4 3-3 4 4M15.500 9h.01"/>','own'],['Баннер в профиле','Картинка или гифка на всю карточку','<path d="M3 6h18v12H3ZM3 13c5-6 9 5 18-3"/>','own'],
        ['Особые ники','6 цветов, 5 эффектов и клубные шрифты','<path d="M4 19 10 5h1l6 14M6 14.500h9M18 6l1 2.200 2.200 1-2.200 1-1 2.200"/>','name'],['Клубные 3D-значки','Кристалл, тарелка, радуга, кольцо и бесконечность','<path d="m6 4h12l4 6-10 11L2 10ZM2 10h20"/>','badges'],
        ['Гардероб Мяувика','Крылья, ранец, шлем космонавта, золотой и неоновый мех','<path d="m8 3-5 4 2 4 2-1v11h10V10l2 1 2-4-5-4a4 4 0 0 1-8 0Z"/>','cat'],['Приоритет в поддержке','Обращение помечается как клубное вместе с твоим ID','<path d="M21 12a8.500 8.500 0 0 1-12.600 7.400L3 21l1.600-5.400A8.500 8.500 0 1 1 21 12ZM8.500 12l2.500 2.500 4.500-5"/>','help']];
      const yes = '<b aria-label="есть">✓</b>', no = '<s aria-label="нет">✕</s>';
      const count = o => { const v = Object.values(o); return [v.filter(x=>x.free).length, v.filter(x=>x.free||x.club).length]; };
      const show = ['crystal-a67bff','ufo-b7c4da','rainbow-ff8f8f','ring-ffd257','infinity-48d8ff'];
      return `<section class="club-hero ${on?'is-on':''}"><div class="club-sky" aria-hidden="true">${Array.from({length:22},(_,i)=>`<i style="left:${(i*37+11)%100}%;top:${(i*53+7)%100}%;--d:${(i%7)*.45}s;--z:${1+i%3}"></i>`).join('')}</div><div class="club-text"><em>${on?'Ты в клубе':'Привилегия'}</em><h3>Мяу Клуб</h3><p>${on?(end===Infinity?'Действует бессрочно.':'Действует до '+new Date(end).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})):'Сделай плеер таким, какого нет ни у кого.'}</p>
        <div class="club-card"><img alt="" src="${data.ownBadge&&on?esc(data.ownBadge):'rewards/thumbs/crystal-a67bff.webp'}"><strong class="rw-gradient" data-fx="glow" style="--rw-gradient:${ribbon(gradients.holo)};--rw-tone:#b69bff">${esc(name())}</strong><small>${on?'Участник клуба':'Так может выглядеть твой ник'}</small></div>
        <div class="club-buttons">${on?'':`<button type="button" class="rw-main" data-buy>Вступить в клуб</button>${data.trialUntil?'':'<button type="button" class="rw-ghost" data-trial>7 дней бесплатно</button>'}`}<button type="button" class="rw-ghost" data-tab="code">У меня есть код</button></div></div><div class="rw-cat"></div></section>
        <div class="club-shelf"><span>Клубные значки</span>${show.map(x=>`<img alt="" src="rewards/thumbs/${x}.webp">`).join('')}</div>
        <div class="club-compare"><div class="cmp-row cmp-head"><span>Что получаешь</span><span>Бесплатно</span><span>Мяу Клуб</span></div>${[
          ['Цвета ника',...count(gradients),'name'],['Анимации ника',...count(effects),'name'],['Шрифты ника',...count(fonts),'name'],
          ['Свой значок из файла',no,yes,'own'],['Баннер в профиле',no,yes,'own'],['Клубные 3D-значки',no,yes,'badges'],
          ['Клубный гардероб Мяувика',no,yes,'cat'],['Приоритет в поддержке',no,yes,'help']
        ].map(([t,f,c,to])=>`<button type="button" class="cmp-row" data-perk="${to}"><span>${t}</span><span>${f}</span><span>${c}</span></button>`).join('')}</div>
        <div class="club-own ${on?'':'is-off'}" ${on?'':'inert'}><article><div class="own-badge">${data.ownBadge?`<img alt="" src="${esc(data.ownBadge)}">`:'?'}</div><div><strong>Свой значок</strong><small>Квадратная картинка, гифка до 700 КБ</small>
          <div class="club-buttons"><button type="button" class="rw-ghost" data-file="ownBadge">Выбрать файл</button>${data.ownBadge?'<button type="button" class="rw-ghost" data-clear="ownBadge">Убрать</button>':''}</div></div></article>
        <article><div class="own-banner" ${data.banner?`style="background-image:url('${esc(data.banner)}')"`:''}></div><div><strong>Баннер профиля</strong><small>Широкая картинка, гифка до 1,5 МБ</small>
          <div class="club-buttons"><button type="button" class="rw-ghost" data-file="banner">Выбрать файл</button>${data.banner?'<button type="button" class="rw-ghost" data-clear="banner">Убрать</button>':''}</div></div></article></div>`;
    },
    code() {
      return '<div class="rw-code"><form data-form="code"><input name="code" required autocomplete="off" placeholder="MEOW-XXXX-XXXX-XXXX" aria-label="Промокод"><button class="rw-main">Получить</button></form><output role="status"></output></div>';
    },
  };
  const titles = () => Object.entries(sections);
  const catLook = () => slot==='ride'&&tab==='cat' ? window.meowPlus.catMode(garage) : window.meowPlus.catMode('');
  let turn = 0;
  async function paint(keep) {
    if (!screenRoot) return;
    const my = ++turn, box = screenRoot.querySelector('.rw-body'), top = keep ? box.scrollTop : 0, gridTop = keep ? box.querySelector('.rw-grid')?.scrollTop : 0;
    app.state.rewardTab=tab;
    const wardrobe = tab==='cat';
    screenRoot.querySelector('h1').textContent=wardrobe?'Мяувик':'Награды';
    if(wardrobe){
      const label=document.createElement('label');
      label.className='rw-companion';
      label.innerHTML='Показывать котика <input type="checkbox" class="switch" data-setting="companion">';
      label.firstElementChild.checked=app.state.settings.companion!==false;
      screenRoot.querySelector('h1').append(label);
    }
    const nav = screenRoot.querySelector('nav');
    nav.hidden=wardrobe;
    nav.innerHTML = wardrobe ? '' : titles().map(([id,[t,d]])=>`<button type="button" role="tab" data-tab="${id}" aria-selected="${id===tab}">${ico(d)}<span>${t}</span></button>`).join('');
    screenRoot.querySelector('.rw-head h2').textContent = sections[tab][0]; screenRoot.querySelector('.rw-head p').textContent = sections[tab][2];
    const old = keep&&tab===screenRoot.dataset.tab&&(tab==='cat') ? screenRoot.querySelector('.rw-cat') : null;
    if (!old) { viewer?.destroy(); viewer = null; }
    screenRoot.dataset.tab = tab; box.innerHTML = pages[tab](); box.scrollTop = top; const grid = box.querySelector('.rw-grid'); if (grid) grid.scrollTop = gridTop||0;
    for (const row of [nav,box.querySelector('.rw-filters,.rw-chips')]) {
      const current=row?.querySelector('[aria-selected=true],[aria-pressed=true]');
      if (!current || row.scrollWidth<=row.clientWidth) continue;
      const dx=current.getBoundingClientRect().left-row.getBoundingClientRect().left;
      if (dx<4) row.scrollLeft+=dx-4;
      else if (dx+current.offsetWidth>row.clientWidth-4) row.scrollLeft+=dx+current.offsetWidth-row.clientWidth+4;
    }
    if(tab==='cat'){
      const form=document.createElement('form');
      form.className='rw-pet-name';
      form.innerHTML='<label>Имя Мяувика<input name="petName" class="text-input" maxlength="24" placeholder="Мяувик"></label><button class="rw-main" type="submit">Сохранить</button>';
      const input=form.elements.petName;
      input.value=app.state.hooks.localProfile().petName||'';
      form.onsubmit=e=>{
        e.preventDefault();
        app.state.hooks.saveProfileFields({petName:input.value.trim()});
        app.toast('Имя сохранено');
      };
      box.querySelector('.rw-show').append(form);
    }
    const host = box.querySelector('.rw-cat');
    if (host) {
      if (old&&viewer) { host.replaceWith(old); viewer.set(catLook()); return; }
      try { const c = document.createElement('canvas'); host.append(c);
        const mode = tab==='club' ? {glass:false,winter:false,air:'dust',fur:'gold',wear:{head:'halo',face:'shades',neck:'chain',back:'wings'}} : catLook();
        const v = await (await kitty()).createCat(c,{free:true,auto:tab==='club',yaw:-.25,mode,react:tab==='cat'?window.meowPlus.react:null}); if (my!==turn) v.destroy(); else viewer = v;
      } catch (e) { console.error(e); host.textContent = '3D недоступно на этом устройстве'; }
      return;
    }
    if (tab==='goals') { const lib = await models(); if (my!==turn) return; for (const img of box.querySelectorAll('img[data-model]')) img.src = lib.thumbnail(img.dataset.model,img.dataset.color); }
    if (tab==='badges') {
      const b = selected==='own' ? S.badge('own') : S.badge(selected), show = box.querySelector('.rw-view');
      if (show&&b) view(show,b).then(v=>{ if (my!==turn) v?.destroy(); else viewer = v; });
      try { const lib = await models(); for (const img of box.querySelectorAll('img[data-model]')) { if (my!==turn) return; img.src = lib.thumbnail(img.dataset.model,img.dataset.color); if (!lib.cached?.()) await new Promise(r=>setTimeout(r)); } } catch (e) { console.error(e); }
    }
  }
  /* Картинка с компьютера: обычные уменьшаются, гифки сохраняются как есть. */
  function chooseFile(key) {
    const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/png,image/jpeg,image/webp,image/gif';
    input.onchange = async () => {
      const file = input.files[0]; if (!file) return;
      const badge = key==='ownBadge', max = badge ? 700e3 : 1.5e6;
      try {
        const url = await new Promise((ok,no)=>{ const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
        const img = new Image(); img.src = url; await img.decode();
        let out = url;
        if (file.type==='image/gif') { if (file.size>max) throw new Error('Гифка больше '+(badge?'700 КБ':'1,5 МБ')+'. Выбери поменьше.'); }
        else { const [w,h] = badge ? [192,192] : [1200,400], c = document.createElement('canvas'); c.width = w; c.height = h; const k = Math[badge?'min':'max'](w/img.width,h/img.height), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img,(w-img.width*k)/2,(h-img.height*k)/2,img.width*k,img.height*k); out = c.toDataURL('image/webp',.88); }
        data[key] = out; if (badge) data.badge = 'own'; S.changed(); paint(true); app.toast(badge?'Твой значок уже у ника':'Баннер стоит в профиле');
      } catch (e) { app.toast(e.message||'Не удалось открыть картинку',true); }
    };
    input.click();
  }
  function close() {
    turn++;
    viewer?.destroy();viewer=null;
    screenRoot?.remove();screenRoot=null;
  }
  function open(name,part) {
    if(typeof name==='string'&&Object.hasOwn(sections,name))tab=name;
    if(part){if(tab==='cat')slot=part;if(tab==='name')nameTab=['effect','font'].includes(part)?'font':'gradient'}
    $('#overlay-host .profile-close')?.click();
    app.state.rewardTab=tab;
    if(app.state.view==='rewards'){
      app.setActiveNav('rewards');
      app.renderCurrentView();
    }else app.switchView('rewards');
  }
  app.state.hooks.exitRewardsPage=close;
  app.state.hooks.renderRewardsPage=viewRoot=>{
    tab = Object.hasOwn(sections,app.state.rewardTab) ? app.state.rewardTab : 'badges';
    if(screenRoot?.isConnected)return paint();
    garage=data.ride||'';
    screenRoot=document.createElement('section');
    screenRoot.className='rw-screen';
    screenRoot.innerHTML='<h1 class="page-title">Награды</h1><nav role="tablist" aria-label="Награды"></nav><section class="rw-page"><header class="rw-head"><div><h2></h2><p></p></div></header><div class="rw-body"></div></section>';
    screenRoot.addEventListener('click',onClick);
    screenRoot.addEventListener('submit',onSubmit);
    viewRoot.replaceChildren(screenRoot);
    S.check();paint();
  };
  async function onClick(e) {
    const hit = e.target.closest('button'), d = hit?.dataset; if (!d) return;
    if ('locked' in d) return app.toast(hit.querySelector('small').textContent.trim());
    if(d.tab)return open(d.tab);
    if (d.filter) { filter = d.filter; return paint(); } if (d.group) { group = d.group; return paint(); } if (d.slot) { slot = d.slot; screenRoot.querySelector('.rw-wear').scrollTop=0; return paint(true); } if (d.nametab) { nameTab = d.nametab; return paint(); }
    if (d.show) { selected = d.show; filter = 'all'; return open('badges'); }
    if (d.perk) { if (d.perk==='own') return S.club() ? screenRoot.querySelector('.club-own').scrollIntoView({behavior:'smooth',block:'end'}) : app.toast('Откроется вместе с Мяу Клубом'); if (d.perk==='help') return S.club() ? app.toast('Нажми «Поддержка» в настройках: пометка и ID скопируются сами') : app.toast('Откроется вместе с Мяу Клубом'); tab = d.perk; if (tab==='name') nameTab = 'gradient'; if (tab==='cat') slot = 'back'; return open(tab); }
    if ('go' in d) { garage=d.go; window.meowPlus.go(d.go); if (d.go) { app.toast('Мяувик выехал: '+cat.rides[d.go]); return app.switchView("home"); } return paint(true); }
    if (d.badge) { selected = d.badge; await paint(true); }
    else if ('wear' in d) { data.badge = data.badge===selected ? '' : selected; S.changed(); paint(true); }
    else if (d.pick) { data[d.pick] = d.id; S.changed(); paint(true); }
    else if ('cloth' in d&&slot==='ride') { garage = d.cloth; if(!garage&&data.ride)window.meowPlus.go(''); return paint(true); }
    else if ('cloth' in d) { const o = data.outfit = cat.outfit(data.outfit), was = JSON.stringify(o); o[slot] = wear[d.cloth]?.slot===slot && o[slot]===d.cloth ? '' : d.cloth; if (JSON.stringify(o)!==was) { if (!['scene','air'].includes(slot)) S.bump('outfits'); if (/beach|sea|meadow/.test(o.scene||'')&&slot==='scene') S.once('summer',o.scene); } S.changed(); paint(true); }
    else if ('trial' in d) { if (!data.trialUntil) data.trialUntil = Date.now()+7*86400000; S.changed(); paint(); app.state.hooks.rewardEarned({gift:{club:true}}); }
    else if ('buy' in d) { app.api.copyText('Хочу в Мяу Клуб. Мой ID: '+data.id); app.toast('Сообщение с твоим ID скопировано, вставь его боту'); app.api.openExternal(window.meowLinks.support); }
    else if (d.file) chooseFile(d.file);
    else if (d.clear) { data[d.clear] = ''; if (d.clear==='ownBadge'&&data.badge==='own') data.badge = ''; S.changed(); paint(true); }
  }
  async function onSubmit(e) {
    if(e.target.matches('.rw-pet-name'))return;
    e.preventDefault(); const f = new FormData(e.target), out = e.target.parentNode.querySelector('output');
    try {
      if (e.target.dataset.form==='code') {
        const button=e.target.querySelector('button');
        if(button.disabled)return;
        button.disabled=true;
        try{
          const g=await S.redeem(String(f.get('code')).trim());
          if(g.club)tab='club';
          else if(g.kind==='role'||g.kind==='item'){e.target.reset();out.textContent='Получено · '+g.value;return}
          else{tab='badges';selected=data.badge;filter='all'}
          return paint();
        }finally{button.disabled=false}
      }
    } catch (x) { out.textContent = x.message; }
  }
  let queued = 0; const later = () => { clearTimeout(queued); queued = setTimeout(decorate,60); };
  new MutationObserver(later).observe($('#overlay-host'),{childList:true});
  window.addEventListener('mw-account-updated',()=>{
    const look=S.nick();
    warm({font:look.font,badges:featured(look)});
  });
  S.on(later);
  setTimeout(()=>{ S.check(); },4000); setInterval(()=>{if(!app.audio.paused)S.check()},15000);
  window.meowRewards = {open,showBadge,prize,picture,thumb,warm,check:S.check,decorate,dress};
})();
