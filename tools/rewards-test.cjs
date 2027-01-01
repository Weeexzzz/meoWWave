// Проверка подсчёта достижений и каталога наград.
const assert = require('node:assert/strict');
const {airs,describe,badges,gradients,fonts,wear,furs,achievements,measure} = require('../web/rewards/catalog.js');
const catalog = require('../web/rewards/catalog.js');
assert.equal(achievements.length,127);
assert.equal(Object.keys(badges).length,80);
assert.equal(new Set(achievements.map(a=>a.metric+':'+a.goal)).size,127);
assert.deepEqual(new Set(achievements.map(a=>a.reward)),new Set(achievements.map(a=>a.previousReward)));
const bonuses = achievements.map(a=>a.extra).filter(Boolean);
assert.equal(new Set(bonuses).size,17);
for (const bonus of bonuses) {
  const [type,id] = bonus.split(':');
  assert.ok(catalog[type+'s'][id],bonus);
}
const stats = {};
for (let i=1;i<=7;i++) stats['2026-03-'+String(i).padStart(2,'0')] = {seconds:3600,tracks:4,songs:{'track:1':{title:'a',artist:'A',count:4},['track:'+(i+1)]:{title:'b',artist:'B'+i,count:1}}};
stats['2026-03-20'] = {seconds:1800,tracks:1};
const m = measure(stats,{likes:3,night:true});
assert.deepEqual({...m},{tracks:29,hours:7.5,streak:7,days:8,artists:8,repeat:28,dayTracks:4,dayHours:1,likes:3,night:1,newyear:0});
assert.equal(measure({'2026-02-28':{tracks:1},'2026-03-01':{tracks:1}}).streak,2);
assert.equal(measure({}).repeat,0);
const lists = {badge:badges,gradient:gradients,font:fonts,wear,fur:furs};
assert.equal(new Set(achievements.map(a=>a.id)).size,achievements.length);
assert.equal(new Set(achievements.map(a=>a.reward)).size,achievements.length);
for (const a of achievements) assert(a.text && !a.text.includes("undefined") && lists[a.kind][a.item] && !lists[a.kind][a.item].owner && !lists[a.kind][a.item].club,a.id+' '+a.reward);
for (const [id,b] of Object.entries(badges)) assert(b.name && b.text && b.model && (b.owner || b.club || b.free || achievements.some(a=>a.badge===id)),id);
for (const [id,g] of Object.entries(gradients)) {
  assert(g.free || g.club || achievements.some(a=>a.gradient===id),id);
  assert(g.colors.length && g.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)),id);
}
console.log(achievements.length,'achievements,',Object.keys(badges).length,'badges OK');

// Готовые картинки есть у каждого значка, вещи, меха, места и транспорта.
{
  const fs = require('node:fs'), path = require('node:path'), web = path.join(__dirname,'../web'), {rides,scenes} = require('../web/rewards/catalog.js');
  for (const [id,b] of Object.entries(badges)) assert(fs.existsSync(path.join(web,'rewards/thumbs',b.model+'-'+b.color.slice(1)+'.webp')),id);
  for (const [kind,list] of Object.entries({wear,fur:furs,ride:rides,scene:scenes,air:airs})) for (const id in list) {
    assert(!describe(kind,id).includes('undefined'),kind+id);
    if (id && id!=='auto') assert(fs.existsSync(path.join(web,'plus/pics',kind+'-'+id+'.webp')),kind+id);
  }
  assert(!Object.values(badges).some(b=>b.model==='crown'));
}
