const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{
 for(const uiTheme of ['liquid-glass','md3e']){
 const p=await b.newPage({viewport:{width:1144,height:740}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',e=>{if(e.text().includes('Shader Error'))errors.push(e.text())});
 await p.route(/^https?:/,r=>r.abort());
 await p.addInitScript(settings=>{
   window.__TAURI__={core:{invoke:async(_,{channel,state})=>{
    if(channel==='volna:account')return {ok:true,id:'qa',login:'tester',linked:true,role:'creator',club:true,badges:['creator','kotik','club'],items:[]};
    if(channel==='volna:get-bootstrap')return {settings,guest:true};
    if(channel==='volna:get-settings')return settings;
    return {ok:true,value:[],tracks:[],items:[],playlists:[]};
   },convertFileSrc:s=>s},event:{listen:async()=>()=>{}},webview:{getCurrentWebview:()=>({setZoom:async()=>{}})},window:{getCurrentWindow:()=>({})}};
 },{...require('../src/defaults.json'),startupAnimation:false,onboardingDone:true,uiTheme,winterMode:'off',winterSnow:false});
 const completed=require('../web/rewards/catalog.js').achievements.slice(0,53).map(a=>a.id);
 if(uiTheme==='md3e') await p.addInitScript(ids=>{
   localStorage.setItem('meoWWave:rewards',JSON.stringify({id:'12345678',codes:['old.signature'],done:Object.fromEntries(ids.map(id=>[id,1])),outfit:{fur:'pearl',scene:'full'}}));
 },completed);
 await p.goto(require('node:url').pathToFileURL(path.resolve('web/index.html')).href);
 await p.waitForSelector('#view:not(:empty)');
 await p.waitForFunction(()=>window.__volnaApp?.state.booted);
 if(uiTheme==='md3e') {
   assert.deepEqual(await p.evaluate(()=>[Object.keys(meowStore.data.done).length,meowStore.data.outfit.scene,meowStore.owns('scene','full'),
     meowStore.cat.achievements.filter(a=>meowStore.data.done[a.id]).every(a=>meowStore.owns(...a.previousReward.split(':')))]),[53,'full',true,true]);
 } else {
   assert.equal(await p.evaluate(()=>meowStore.owns('scene','full')),true);
   assert.equal(await p.evaluate(()=>{mwAccount.user.role='user';return meowStore.owns('scene','full')}),false);
   await p.evaluate(()=>{mwAccount.user.role='creator'});
 }
 await p.evaluate(()=>meowRewards.open('code'));
 await p.waitForSelector('[data-form=code]');
 assert.equal(await p.locator('[data-tab=creator],[data-form=give],[data-key]').count(),0);
 assert.deepEqual(await p.evaluate(async()=>{
   const saved=mwAccount.redeem, calls=[];
   try {
     mwAccount.redeem=async code=>{calls.push(code);return {reward:{kind:'item',value:'fur:pearl'}}};
     const rejected=await meowStore.redeem('old.signature').then(()=>false,()=>true);
     await meowStore.redeem(' meow-abcd-efgh-2345 ');
     return [rejected,calls,['issue','loadKey','dropKey'].some(key=>key in meowStore),
       'codes' in JSON.parse(localStorage.getItem('meoWWave:rewards'))];
   } finally { mwAccount.redeem=saved; }
 }),[true,['MEOWABCDEFGH2345'],false,false]);
 await p.evaluate(()=>{meowRewards.open('badges')});
 await p.waitForSelector('.rw-view canvas');
 await p.waitForTimeout(500);
 if(process.env.MW_PREVIEW)await p.screenshot({path:process.env.TEMP+'/mw-badges.png'});
 await p.click('.side-logo');
 await p.waitForSelector('#view .rw-cat canvas');

 await p.click('#go-back');
 await p.waitForSelector('#view .rw-view canvas');
 await p.click('#go-forward');
 await p.click('[data-slot=air]');
 assert.equal(await p.locator('.rw-overlay,.rw-dialog,.rw-close').count(),0);
 await p.waitForSelector('.rw-cat canvas');
 await p.waitForTimeout(600);
 if(process.env.MW_PREVIEW)await p.screenshot({path:process.env.TEMP+'/mw-cat.png'});
 assert.equal(await p.locator('.rw-screen nav:visible').count(),0);
 for(const [width,height] of [[900,600],[1440,900],[1144,740]]){
   await p.setViewportSize({width,height});
   await p.waitForTimeout(100);
   const layout=await p.evaluate(()=>{
     const grid=document.querySelector('.rw-wear'),show=document.querySelector('.rw-show'),view=document.querySelector('#view');
     const y=show.getBoundingClientRect().top;
     grid.scrollTop=500;
     return [view.clientHeight,view.scrollHeight,grid.clientHeight,grid.scrollHeight,grid.scrollTop,show.getBoundingClientRect().top-y,show.clientHeight,show.scrollHeight];
   });
   console.log(width,layout);
   assert.ok(layout[1]<=layout[0]+1 && layout[2]>0 && layout[5]===0 && layout[7]<=layout[6]+1);
   if(width===900)assert.ok(layout[4]>0);
 }
 const v=await p.evaluate(async()=>{
 const app=window.__volnaApp;
 let count=0;
 const start=OscillatorNode.prototype.start;
 OscillatorNode.prototype.start=function(...args){count++;return start.apply(this,args)};
 const s=meowStore;
 app.state.settings.uiSounds=true;
 s.data.count.ride=1;
 s.check();
 if(count)throw Error('Role unlock repeated');
 mwAccount.user.role='user';
 s.data.count.feed=1;
 s.check();s.check();

 const goals=()=>JSON.parse(localStorage.getItem('meoWWave:notified:'+mwAccount.user.id)).list.filter(x=>x.page==='goals').length;
 const first=goals(),tones=count;
 await new Promise(resolve=>setTimeout(resolve,550));
 app.state.settings.uiSounds=false;
 mwAccount.user.role='user';
 s.data.count.feed=20;
 s.check();
 mwAccount.user.role="creator";
 const muted=count;
 const event=()=>mwNotify('👋','Заявка в друзья','Тест','requests','friend:test');
 app.state.settings.uiSounds=true;
 const added=event(),duplicate=event();
 OscillatorNode.prototype.start=start;
 return {tones,first,popups:document.querySelectorAll('.rw-unlock,.mw-alert-toast,.friend-toast').length,muted,count,goals:goals(),added,duplicate};
 });
 console.log(uiTheme,v,errors);
 await p.waitForTimeout(350);
 if(process.env.MW_PREVIEW)await p.screenshot({path:process.env.TEMP+'/mw-notice.png'});
 assert.equal(v.tones,3);assert.equal(v.popups,0);assert.equal(v.muted,3);assert.equal(v.count,6);
 assert.ok(v.first>0&&v.goals>v.first&&v.added&&!v.duplicate);assert.deepEqual(errors,[]);
 await p.evaluate(()=>meowRewards.open('cat'));
 for(const [slot,id] of Object.entries({head:'halo',face:'diamond',neck:'sailor',back:'wings'})){
   await p.click('[data-slot='+slot+']');
   assert.equal(await p.locator('.rw-wear [data-cloth]').count(),16);
   assert.equal(await p.locator('[data-cloth=auto]').count(),0);
   const item=p.locator('[data-cloth="'+id+'"]');
   await item.click();
   assert.equal(await p.evaluate(k=>meowPlus.catMode('').wear[k],slot),id);
   assert.equal(await p.locator('[data-palette]').count(),0);
   await p.click('[data-cloth=""]');
   assert.equal(await p.evaluate(k=>meowPlus.catMode('').wear[k],slot),undefined);
 }
 for(const slot of ['air','scene','ride','fur']){
   await p.click('[data-slot='+slot+']');
   const none=p.locator('.rw-wear [data-cloth]').filter({hasText:'Ничего'});
   assert.equal(await none.count(),slot==='fur'?0:1);
   if(slot==='fur')continue;
   if(slot==='ride')await p.evaluate(()=>meowPlus.go('bike'));
   await none.click();
   assert.equal(await none.getAttribute('aria-pressed'),'true');
   assert.equal(await p.evaluate(k=>meowPlus.catMode()[k],slot),'');
 }
 assert.deepEqual(errors,[]);
 await p.close()
 }
 }finally{await b.close()}
})()