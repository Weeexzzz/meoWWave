'use strict';
// Общие данные: награды, Мяу Клуб, промокоды, счётчики достижений.
window.meowStore = (() => {
  const app = window.__volnaApp, cat = window.meowRewardsCatalog, KEY = 'meoWWave:rewards';
  const {badges,gradients,fonts,wear,furs,effects,achievements,measure} = cat;
  const read = (k,d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const data = Object.assign({done:{},badge:'',gradient:'',effect:'flow',font:'',id:'',flags:{},count:{},seen:{},outfit:{fur:'pearl'}},read(KEY,{}));
  // Удаляем остатки старой локальной активации при обновлении.
  delete data.codes;
  if (String(data.badge).startsWith('custom:')) data.badge = '';
  try { indexedDB.deleteDatabase('meow-creator'); } catch {}
  // Переносим только обычные призы. До смены каталога все сцены, транспорт и частицы были свободны.
  if (!Array.isArray(data.legacyRewards)) {
    data.legacyRewards = achievements.filter(a=>data.done[a.id]).map(a=>a.previousReward);
    if (data.id) data.legacyRewards.push(...achievements.map(a=>a.extra).filter(Boolean));
  }
  const extras = {ride:cat.rides,air:cat.airs,scene:cat.scenes};
  if (!data.id) data.id = [...crypto.getRandomValues(new Uint8Array(4))].map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  const save = () => { try { localStorage.setItem(KEY,JSON.stringify(data));window.mwAccount?.changed(); } catch { app.toast('Не хватило места, чтобы сохранить картинку. Выбери файл поменьше',true); } };
  save();
  const subs = new Set(), changed = () => { save(); for (const f of subs) f(); };
  async function redeem(raw) {
    const code = String(raw).replace(/[\s-]/g,'').toUpperCase();
    if (!/^MEOW[A-HJ-NP-Z2-9]{12}$/.test(code)) throw new Error('Код недействителен или уже использован.');
    const account = window.mwAccount, owner = account?.user?.id;
    if (!owner) throw new Error('Войдите в аккаунт meoWWave');
    const {reward} = await account.redeem(code);
    if (account.user?.id !== owner || !reward) throw new Error('Не удалось подтвердить награду');
    if (reward.kind === 'badge' && owns('badge',reward.value)) { data.badge = reward.value; changed(); }
    app.toast('Награда получена');
    return {...reward,club:reward.kind==='club'};
  }

  const server = () => window.mwAccount?.user;
  // Role access is transient. Never persist it as earned progress.
  const fullAccess = () => ['admin','creator','tester'].includes(server()?.role);
  const completed = id => Boolean(data.done[id]) || fullAccess();
  const club = () => fullAccess() || server()?.club===true;
  const clubEnds = () => fullAccess()?Infinity:club()?(server().clubUntil||Infinity):0;
  const lists = {badge:badges,gradient:gradients,font:fonts,wear,fur:furs,effect:effects};
  function owns(kind,id) {
    if (!id || (kind==='font'&&id==='plain')) return true;
    const user=server();
    if(user){
      if(kind==='badge'&&id==='own')return club()&&Boolean(data.ownBadge);
      if(fullAccess() && (Object.hasOwn(lists[kind]||{},id)||Object.hasOwn(extras[kind]||{},id)))return true;
      if(kind==='badge'&&user.badges.includes(id)||user.items.includes(kind+':'+id))return true;
      if(lists[kind]?.[id]?.owner)return false;
      if(lists[kind]?.[id]?.club)return user.club;
    }
    if (!user && (lists[kind]?.[id]?.owner || lists[kind]?.[id]?.club)) return false;
    const key = kind+':'+id;
    if (extras[kind]) {
      const gate = achievements.find(a=>a.extra===key);
      return Boolean(extras[kind][id]) && (!gate || data.done[gate.id] || data.legacyRewards.includes(key));
    }
    const x = lists[kind]?.[id]; if (!x) return false;
    return Boolean(x.free) || (Boolean(x.club)&&club()) || (!x.club&&!x.owner&&data.legacyRewards.includes(key)) || achievements.some(a=>a.kind===kind&&a.item===id&&data.done[a.id]);
  }
  const badge = id => id==='own' ? {id,name:data.ownName||'Мой значок',text:'Собственный значок участника Мяу Клуба.',image:data.ownBadge} : badges[id] ? {id,...badges[id]} : undefined;
  const allBadges = () => Object.keys(badges).map(badge);
  const nick = () => ({gradient:owns('gradient',data.gradient)?gradients[data.gradient]:null,font:data.font&&owns('font',data.font)?data.font:'',effect:owns('effect',data.effect)?data.effect:'flow',badge:data.badge&&owns('badge',data.badge)?badge(data.badge):null,club:club()});
  const progress = () => measure(app.readStats(),{...data.flags,...data.count,likes:app.state.likes?.length||0});
  function bonusName(extra) {
    if (!extra) return '';
    const [kind,id] = extra.split(':');
    return ' + '+({ride:'транспорт',air:'частицы',scene:'место'}[kind])+' «'+extras[kind][id]+'»';
  }
  const rewardName = a => ({badge:'значок',gradient:'цвет ника',font:'шрифт ника',wear:'вещь для Мяувика',fur:'мех для Мяувика',title:'титул'}[a.kind])+' «'+(lists[a.kind]?.[a.item]?.name||a.item)+'»'+bonusName(a.extra);
  function bump(name,by=1) { data.count[name] = Math.round(((data.count[name]||0)+by)*100)/100; clearTimeout(bump.t); bump.t = setTimeout(check,250); }
  function once(name,value) { if (!Array.isArray(data.seen[name])) data.seen[name] = []; const s = data.seen[name]; if (s.includes(value)) return; s.push(value); data.count[name] = s.length; clearTimeout(bump.t); bump.t = setTimeout(check,250); }
  function check() {
    if (window.mwAccount?.isHydrated === false) return;
    if (!app.audio.paused && app.state.current) {
      const d = new Date(), h = d.getHours(), m = d.getMonth()+1, day = d.getDate(), key = [d.getFullYear(),m,day].join('-');
      const mark = name => { const k='day:'+name; if (data.seen[k]===key) return; data.seen[k]=key; data.count[name]=(data.count[name]||0)+1; };
      if (h<5) mark('night'); if (h===5) mark('alarm'); if (h>=5&&h<9) mark('morning'); if ([0,6].includes(d.getDay())) mark('weekend');
      if (m===12) mark('december'); if (m===12&&day===31) mark('eve'); if (m===2&&day===14) mark('valentine'); if (m===3&&day===1) mark('spring'); if (m===10&&day===31) mark('halloween');
      if (m===1&&day===1&&h===0) data.flags.newyear = true;
      if (app.state.settings.shuffle) data.count.shuffle = 1;
    }
    const value = progress(), fresh = achievements.filter(a=>!data.done[a.id] && value[a.metric]>=a.goal);
    if (!fresh.length) return save();
    // Record actual milestones independently of temporary role access.
    const announce = fresh.filter(a=>!completed(a.id));
    for (const a of fresh) data.done[a.id] = Date.now();
    for (const a of announce) {
      if (a.badge && !data.badge) data.badge = a.badge;
      if (a.gradient && !data.gradient) data.gradient = a.gradient;
    }
    if (announce.length) app.state.hooks?.rewardEarned?.({fresh:announce});
    changed();
  }
  return {data,cat,save,changed,on:f=>subs.add(f),redeem,fullAccess,completed,club,clubEnds,owns,badge,allBadges,nick,progress,rewardName,bump,once,check};
})();
