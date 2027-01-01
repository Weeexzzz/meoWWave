const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{
 for(const light of [false,true])for(const uiTheme of ['liquid-glass','md3e']){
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
 },{...require('../src/defaults.json'),coverTheme:light?'light':'dark',startupAnimation:false,onboardingDone:true,uiTheme,winterMode:'off',winterSnow:false});
 await p.goto(require('node:url').pathToFileURL(path.resolve('web/index.html')).href);
 await p.waitForSelector('#view:not(:empty)');
 await p.waitForFunction(()=>window.__volnaApp?.state.booted);
 const tone=light?'light':'dark';
 await p.waitForTimeout(600);
 await p.evaluate(()=>{
   const s=__volnaApp.state;
   window.initialGuest=s.guest;s.guest=true;
   s.likes=[{id:'1001',title:'Clean',artist:'Test'},{id:'1002',title:'Restricted',artist:'Test',explicit:true}];
   s.myWave=s.likes.slice();
   s.library.tracks=s.likes;
   s.loadingLikes=false;
   __volnaApp.renderLikes();
 });
 assert.equal(await p.locator('#liked-results .explicit-mark').count(),1);
 for(const enabled of [true,false]){
   await p.click('[data-view=settings]');
   await p.click('[data-category=filters]');
   await p.locator('[data-setting=hideExplicit]').evaluate(e=>e.click());
   const result=await p.evaluate(()=>{
     const s=__volnaApp.state;
     __volnaApp.renderLikes();
     return [s.settings.hideExplicit,s.likes.length,document.querySelectorAll('#liked-results .track-row').length,s.myWave.some(t=>t.explicit)];
   });
   assert.deepEqual(result,[enabled,2,enabled?1:2,false]);
   await p.click('[data-view=library]');
   await p.waitForTimeout(100);
   assert.equal(await p.locator('#view .track-row .explicit-mark').count(),enabled?0:1);
 }
 await p.evaluate(()=>{const s=__volnaApp.state;s.guest=window.initialGuest;s.likes=[];s.library.tracks=[]});
 const failures=[];
 const measure=async label=>{
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   const info=await p.evaluate(()=>{
     const view=document.querySelector('#view');
     const wide=[...view.querySelectorAll('*')].filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+3&&getComputedStyle(el).overflowX==='visible'&&el instanceof HTMLElement).map(el=>(el.className||el.tagName)+':'+(el.scrollWidth-el.clientWidth));
     return [view.scrollWidth-view.clientWidth,wide.slice(0,6),document.documentElement.dataset.surfaceTone,view.firstElementChild?.className];
   });
   if(info[0]>2||info[1].length)console.log(label,info);
   if(info[0]>2)failures.push(label);
   assert.equal(info[2],tone);
 };
 for(const [width,height] of [[800,560],[1180,760],[1920,1080]]){
   await p.setViewportSize({width,height});
   for(const name of ['home','search','library','likes','rooms','settings']){
     await p.evaluate(n=>document.querySelector('[data-view="'+n+'"]').click(),name);
     await measure(width+'/'+name);
   }
   const grid=await p.locator('.prefs-groups').evaluate(nav=>{
     const groups=[...nav.querySelectorAll('.prefs-group')];
     const rows=[...nav.querySelectorAll('.prefs-card')];
     const aligned=groups.every(group=>{
       const cards=[...group.querySelectorAll('.prefs-card')];
       const anchor=cards[0].querySelector('.prefs-copy').getBoundingClientRect().left;
       return cards.every(card=>{
         const title=card.querySelector('.prefs-copy').getBoundingClientRect();
         const icon=card.querySelector('.prefs-icon').getBoundingClientRect();
         const arrow=card.querySelector('.prefs-chevron').getBoundingClientRect();
         return Math.abs(title.left-anchor)<1&&title.left>=icon.right&&title.right<=arrow.left+1;
       });
     });
     return {aligned,heights:[...new Set(rows.map(r=>r.offsetHeight))],overflow:nav.scrollWidth-nav.clientWidth};
   });
   assert.ok(grid.aligned && grid.overflow<=1 && grid.heights.length===1,JSON.stringify({width,uiTheme,tone,grid}));
   if(width===800){
     const keys=await p.locator('.prefs-card[data-category]').evaluateAll(all=>all.map(x=>x.dataset.category));
     assert.ok(keys.length>12);
     for(const key of keys){
       await p.evaluate(k=>document.querySelector('.prefs-card[data-category="'+k+'"]').click(),key);
       await measure('settings/'+key);
       if(key==='text'){
         const font=p.locator('select[data-setting=appFont]');
         assert.equal(await font.count(),1);
         await p.locator('select[data-setting=appFont]+button').evaluate(el=>el.click());
         const choice=p.locator('.themed-select-menu .themed-select-option').nth(1);
         const old=await p.evaluate(()=>document.documentElement.style.getPropertyValue('--font'));
         await choice.evaluate(el=>el.dispatchEvent(new Event('pointerenter')));
         assert.notEqual(await p.evaluate(()=>document.documentElement.style.getPropertyValue('--font')),old);
         await choice.evaluate(el=>el.dispatchEvent(new Event('pointerleave')));
         assert.equal(await p.evaluate(()=>document.documentElement.style.getPropertyValue('--font')),old);
         await choice.evaluate(el=>el.click());
         assert.equal(await p.evaluate(()=>__volnaApp.state.settings.appFont),await font.inputValue());
       }
       if(key==='privacy')assert.equal(await p.locator('[data-setting=discordActivity]').count(),1);
       await p.evaluate(()=>document.querySelector('[data-view="settings"]').click());
     }
   }
   await p.evaluate(()=>{
     const s=window.__volnaApp.state;
     s.searchQuery='М'.repeat(160);s.loadingSearch=false;s.searchResults=[];
     document.querySelector('[data-view="search"]').click();
   });
   await measure(width+'/long search');
   await p.evaluate(()=>__volnaApp.state.hooks.openAccountModal());
   await p.waitForSelector('.pv-counts');
   assert(await p.evaluate(()=>{
     const host=document.getElementById('pv-playing');
     const note=document.createElement('span');
     note.className='pv-note';note.innerHTML='<span>как сделать приложение лучше?</span>';
     document.querySelector('.pv-right').append(note);
     const top=document.querySelector('.main .titlebar').getBoundingClientRect().bottom;
     const bounds=note.getBoundingClientRect();
     if(bounds.top<top+8||bounds.bottom>=document.querySelector('.pv-right .account-avatar').getBoundingClientRect().top)return false;
     const track={title:'Музыка'.repeat(60),artist:'Артист'.repeat(60)};
     host.refresh(track,true);
     const line=host.querySelector('.pv-now-time');
     line.paint(65,180);
     const ok=host.querySelector('[data-artist-tone]')&&!host.querySelector('button,input')&&line.value===65&&line.max===180&&
       host.scrollWidth<=host.clientWidth+1&&host.querySelector('.pv-now').scrollWidth<=host.clientWidth+1;
     const view=host.closest('.pv');
     const pen=view.querySelector('.pv-name-edit'),badge=view.querySelector('.pv-pill');
     host.refresh({...track,title:'Другой трек'},false);
     return !!ok&&host.querySelector('strong').textContent==='Другой трек'&&badge.nextElementSibling===pen&&
       host.getBoundingClientRect().bottom<=view.getBoundingClientRect().bottom+1;
   }));
   assert(await p.evaluate(()=>{
     const time=document.querySelector('.pv-stat strong');
     time.textContent='5 ч 35 мин';
     return time.offsetHeight<=parseFloat(getComputedStyle(time).lineHeight)+1&&time.scrollWidth<=time.clientWidth+1;
   }));
   await p.evaluate(()=>document.querySelector('.pv-stat:last-child').click());
   assert.equal(await p.getAttribute('#desk-queue','aria-expanded'),'false');
   await p.keyboard.press('Escape');
   await p.evaluate(()=>document.querySelector('[data-view="home"]').click());
   await p.evaluate(()=>document.querySelector('#desk-queue').click());
   await p.waitForSelector('#queue-drawer');
   assert.ok(await p.locator('#queue-drawer').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
   await p.keyboard.press('Escape');
   await p.evaluate(()=>{
     window.mwNotify('★','Награда','Ж'.repeat(250),'badges','long-preview');
     document.querySelector('#mw-bell').click();
   });
   await p.waitForSelector('.mw-alert-feed');
   assert.ok(await p.locator('.mw-alert-feed').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
   await p.keyboard.press('Escape');
   for(const name of ['badges','goals','name','cat','club','code']){
     await p.evaluate(n=>meowRewards.open(n),name);
     await measure(width+'/'+name);
   }
 }
 console.log(uiTheme,tone,'errors:',errors,'overflow:',failures);
 assert.deepEqual(errors,[]);
 assert.deepEqual(failures,[]);
 await p.close();
 }
 }finally{await b.close()}
})()
