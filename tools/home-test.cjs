const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files','--enable-unsafe-swiftshader']});
 try{
 for(const uiTheme of ['liquid-glass','md3e']){
 const p=await b.newPage({viewport:{width:1080,height:720}});
 p.setDefaultTimeout(7500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route(/^https?:/,r=>r.abort());
 await p.addInitScript(settings=>{
   window.calls=[];
   window.__TAURI__={core:{invoke:async(cmd,args)=>{
    const {channel,payload}=args;
    if(channel==='volna:account')return {ok:true,id:'qa',login:'tester',linked:true,role:'user',badges:[],items:[]};
    if(cmd==='spotify_login'){calls.push(args);return {ok:true}}
    if(channel==='volna:get-bootstrap')return {settings,version:'3.0.0',authed:true,guest:false,user:{uid:123,name:'Test'}};
    if(channel==='volna:get-playlist')return {ok:true,value:{playlist:{title:'Премьера',kind:9,uid:15,cover:'https://example.invalid/art.jpg'},tracks:[{id:'42',title:'Песня',artist:'Артист'}]}};
    if(channel==='volna:get-premiere')return {ok:true,value:{playlist:'15:9',tracks:[{id:'42',title:'Песня',artist:'Артист'}]}};
    if(channel==='volna:get-new-releases')return {ok:true,value:[{id:'43',title:'Новинка',artist:'Артист',type:'single'}]};
    if(channel==='volna:set-settings')Object.assign(settings,payload);
    if(channel==='volna:get-settings')return settings;
    if(channel==='volna:spotify-search')return {ok:true,value:{tracks:[{source:'spotify',id:'sp_1234567890123456789012',title:'Result',artist:'Test',duration:60000}]}};
    if(channel==='volna:spotify-logout')window.loggedOut=true;
    return {ok:true,value:[],tracks:[],items:[],playlists:[]};
   },convertFileSrc:s=>s},event:{listen:async()=>()=>{}},webview:{getCurrentWebview:()=>({setZoom:async()=>{}})},window:{getCurrentWindow:()=>({})}};
 },{...require('../src/defaults.json'),startupAnimation:false,onboardingDone:true,uiTheme,winterMode:'on',winterSnow:true});
 await p.goto(require('node:url').pathToFileURL(path.resolve('web/index.html')).href);

 await p.waitForTimeout(1050);
 try{
   await p.waitForSelector('.premiere-row');
   await p.waitForSelector('.discover.releases article');
   await p.click('.discover.premiere [data-do=open]');
   await p.waitForSelector('.catalog-cover > .premiere-logo svg',{timeout:5000});
   await p.click('.nav-item[data-view="settings"]');
   async function checkIce(){
     await p.waitForFunction(()=>{
       const canvas=document.querySelector('#winter-snow');
       const y=document.querySelector('#player').getBoundingClientRect().top;
       const pixels=canvas.getContext('2d').getImageData(0,Math.ceil(y*canvas.height/innerHeight)+2,canvas.width,12).data;
       for(let i=0;i<pixels.length;i+=4){
         if(pixels[i]===146&&pixels[i+1]===198&&pixels[i+2]===232&&pixels[i+3]===255)return true;
       }
       return false;
     });
   }
   await checkIce();
   const expected={
     'Музыка':['sound','player','lyrics','filters','library'],
     'Оформление':['appearance','interface','text','winter'],
     'Общение':['profile','privacy','rooms','keys'],
     'Приложение':['desktop','performance','system','support']
   };
   await p.waitForSelector('body > #winter-snow');
   const groups=await p.locator('.prefs-group').evaluateAll(nodes=>Object.fromEntries(nodes.map(el=>[
     el.querySelector('h2').textContent,[...el.querySelectorAll('.prefs-card')].map(b=>b.dataset.category)
   ])));
   assert.deepEqual(groups,expected);
   assert.equal(await p.locator('.prefs-card .prefs-chevron svg').count(),17);
   assert.equal(await p.locator('[data-category="system"] .prefs-badge').textContent(),'3.0.0');
   assert.equal(await p.locator('[data-category="appearance"] .prefs-badge').textContent(),uiTheme==='md3e'?'MD3E':'Liquid Glass');
   assert(await p.evaluate(()=>{
     const snow=document.querySelector('#winter-snow');
     if(getComputedStyle(snow).pointerEvents!=='none')return false;
     snow.style.setProperty('pointer-events','auto','important');
     const el=document.querySelector('.prefs-card strong'), r=el.getBoundingClientRect();
     const hits=document.elementsFromPoint(r.left+4,r.top+4);
     snow.style.removeProperty('pointer-events');
     return hits.includes(el)&&hits.indexOf(snow)===0;
   }));
   for(const width of [1920,1366,1080,790,590]){
     await p.setViewportSize({width,height:720});
     await p.waitForTimeout(120);
     const layout=await p.evaluate(()=>{
       const hub=document.querySelector('.prefs-hub');
       const groups=[...hub.querySelectorAll('section')].map(el=>el.getBoundingClientRect());
       const overflow=hub.scrollHeight>hub.clientHeight+1||[...hub.querySelectorAll('.prefs-card,.prefs-copy')].some(el=>el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1);
       return {width:hub.clientWidth,columns:new Set(groups.map(r=>Math.round(r.left))).size,
         gap:groups[2].top-Math.max(groups[0].bottom,groups[1].bottom),overflow};
     });
     assert.equal(layout.columns,layout.width<640?1:2);
     if(width>=1366)assert(layout.width>=Math.min(1280,width-320)&&layout.width<=1280);
     if(layout.columns===2)assert.equal(Math.round(layout.gap),16);
     assert(!layout.overflow);
     assert(await p.locator('.prefs-card + .prefs-card').evaluateAll(rows=>rows.length>0&&rows.every(row=>{
       const line=getComputedStyle(row,'::before');
       return line.left==='0px'&&line.right==='0px'&&Math.abs(parseFloat(line.width)-row.clientWidth)<1;
     })),uiTheme+' divider at '+width);
   }
   await p.setViewportSize({width:1080,height:720});
   const keys=await p.locator('.prefs-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.category));
   assert.equal(new Set(keys).size,17);
   await p.setViewportSize({width:800,height:560});
   const seen=new Map();
   for(const key of keys){
     await p.click('.prefs-card[data-category="'+key+'"]');
     await p.waitForSelector('.prefs-detail');
     assert(await p.locator('#view').evaluate(v=>v.scrollWidth<=v.clientWidth+1),uiTheme+' '+key);
     assert.equal(await p.locator('.prefs-detail [data-room-chime]').count(),Number(key==='rooms'));
     assert.equal(await p.locator('.prefs-detail [data-room-privacy]').count(),Number(key==='privacy'));
     assert.equal(await p.locator('.prefs-detail :is([data-share],[data-revoke],[data-scope],[data-setting=themePreset],[data-setting=censorWords],[data-setting=censorReplacements],.winter-tree,.winter-stack)').count(),0);
     if(key==='winter'){
       const groups=p.locator('.season-group');
       assert.equal(await groups.count(),3);
       assert.ok(await groups.evaluateAll(nodes=>nodes.every(g=>g.open&&g.clientWidth>200&&g.querySelector('.setting-row').offsetHeight>0)));
       const last=p.locator('[data-setting=winterSnowSpeed]');
       await last.scrollIntoViewIfNeeded();
       assert.ok(await last.evaluate(el=>{
         const r=el.getBoundingClientRect(),grid=el.closest('.settings-grid');
         return r.bottom<=grid.getBoundingClientRect().bottom+1 && grid.scrollHeight>grid.clientHeight;
       }));
     }
     if(key==='rooms'){
       await p.click('[data-open-rooms]');
       await p.waitForSelector('#view > #rooms');
       await p.waitForSelector('body > #winter-snow');
       await checkIce();
       await p.click('.nav-item[data-view=settings]');
       await p.click('.prefs-card[data-category=rooms]');
       await p.waitForSelector('#rooms',{state:'hidden'});
     }
     if(key==='keys')assert.deepEqual(await p.locator('.prefs-detail .panel-title').allTextContents(),['Горячие клавиши','Уведомления']);
     const settings=await p.locator('.prefs-detail [data-setting]').evaluateAll(nodes=>nodes.map(n=>n.dataset.setting));
     for(const name of settings){
       if(seen.has(name)) throw Error('duplicate '+name+' '+seen.get(name)+' '+key);
       seen.set(name,key);
     }
     if(key==='interface')await p.click('[data-setting="homePremiere"]');
     await p.click('.prefs-back');
   }
   await p.click('.nav-item[data-view="home"]');
   await p.waitForSelector('.discover.releases article');
   await p.waitForSelector('body > #winter-snow');
   assert.equal(await p.locator('.discover.premiere').count(),0);
   await checkIce();
   const swipe=await p.evaluate(async()=>{
     const c=document.querySelector('#winter-snow'),ctx=c.getContext('2d');
     const box=document.querySelector('#player').getBoundingClientRect();
     const y=Math.ceil(box.top*c.height/innerHeight);
     const coverage=()=>ctx.getImageData(0,y-4,c.width,4).data.filter((v,i)=>i%4===3&&v>150).length;
     const before=coverage(),start=performance.now();
     let frames=0;
     const clear=ctx.clearRect;
     ctx.clearRect=function(...args){frames++;return clear.apply(this,args)};
     try{
       for(let j=0;j<4;j++){
         for(let i=0;i<240;i++)window.dispatchEvent(new PointerEvent('pointermove',{
           clientX:box.left+box.width*(j%2?239-i:i)/239,clientY:box.top-2,pointerType:'mouse'
         }));
         await new Promise(resolve=>setTimeout(resolve,80));
       }
       return {before,after:coverage(),frames,elapsed:performance.now()-start};
     }finally{ctx.clearRect=clear}
   });
   console.log(uiTheme,swipe);
   assert(swipe.before>0&&swipe.after<swipe.before*.5);
   assert(swipe.frames>0&&swipe.frames<=Math.ceil(swipe.elapsed*.03)+2);
   assert.deepEqual(errors,[]);
   console.log(uiTheme,keys.length,seen.size);
 }catch(e){console.error(errors,await p.locator('#view').innerText().then(s=>s.slice(0,320)));throw e}
 await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
