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
   window.calls=[];window.listeners={};
   window.__TAURI__={core:{invoke:async(cmd,args)=>{
    if(cmd.startsWith('mini_')){ calls.push([cmd,args]);return }
    const {channel,payload}=args;
    if(cmd==='spotify_login'){calls.push(args);return {ok:true}}
    if(channel==='volna:account'){
      // Native IPC resolves after the page scripts initialize the account store.
      if(!window.meowStore)await new Promise(r=>window.addEventListener('DOMContentLoaded',r,{once:true}));
      return {ok:true,id:'qa',login:'tester',linked:true,role:'user',badges:[],items:[]};
    }
    if(channel==='volna:get-bootstrap')return {settings,guest:true};
    if(channel==='volna:set-settings')Object.assign(settings,payload);
    if(channel==='volna:get-settings')return settings;
    if(channel==='volna:spotify-search')return {ok:true,value:{tracks:[{source:'spotify',id:'sp_1234567890123456789012',title:'Result',artist:'Test',duration:60000}]}};
    if(channel==='volna:spotify-logout')window.loggedOut=true;
    return {ok:true,value:[],tracks:[],items:[],playlists:[]};
   },convertFileSrc:s=>s},event:{listen:async(name,cb)=>{listeners[name]=cb;return ()=>{}}},webview:{getCurrentWebview:()=>({setZoom:async()=>{}})},window:{getCurrentWindow:()=>({})}};
 },{...require('../src/defaults.json'),startupAnimation:false,onboardingDone:true,uiTheme,winterMode:'off',winterSnow:false});
 await p.goto(require('node:url').pathToFileURL(path.resolve('web/index.html')).href);

 await p.waitForTimeout(900);
 await p.evaluate(()=>document.querySelector('#mini-toggle').click());
 await p.waitForFunction(()=>calls.some(c=>c[0]==='mini_state'));
 const test=await p.evaluate(async()=>{
   const emit=(key,payload)=>listeners['mini:'+key]({payload});
   document.documentElement.style.setProperty('--accent','#123456');
   document.body.classList.add('winter-flakes');
   await new Promise(resolve=>setTimeout(resolve,70));
   const last=calls.filter(c=>c[0]==='mini_state').at(-1)[1].state;
   emit('command',{name:'option',value:{key:'gameMode',on:true}});
   const boost=calls.filter(c=>c[0]==='mini_state').at(-1)[1].state.options.gameMode;
   emit('command',{name:'option',value:{key:'gameMode',on:false}});
   const clicked=[];
   document.querySelector('#player').addEventListener('click',e=>{
     if(e.target.id==='mini-toggle')return;
     e.stopImmediatePropagation();
     clicked.push(e.target.id||e.target.dataset.playerAction||e.target.className);
   },true);
   for(const name of ['toggle','prev','next','shuffle','repeat','like','dislike','mute'])emit('command',{name});
   emit('command',{name:'resize'});
   emit('resized',{w:411,h:200});
   emit('resized',{w:450,h:232});
   emit('command',{name:'visualizer',value:'inward'});
   for(const value of ['left','bottom-right','top'])emit('command',{name:'place',value});
   const moves=calls.filter(c=>c[0]==='mini_open').slice(-3).map(c=>c[1].width);
   emit('command',{name:'format',value:'wide'});
   for(const value of ['top-left','right','bottom-right'])emit('command',{name:'place',value});
   const anchors=calls.filter(c=>c[0]==='mini_open').slice(-3).map(([,v])=>v.place);
   emit('command',{name:'place',value:'free',x:115,y:323});
   for(const value of [true,false])emit('command',{name:'panel',value});
   const restored=calls.filter(c=>c[0]==='mini_open').slice(-2).map(([,v])=>[v.width,v.height,v.x,v.y]);
   emit('command',{name:'resize'});
   emit('resized',{w:720,h:50});
   for(const value of ['square','wide','square'])emit('command',{name:'format',value});
   const formats=calls.filter(c=>c[0]==='mini_open').slice(-4).map(([,v])=>[v.width,v.height]);
   emit('closed',{});
   document.querySelector('#mini-toggle').click();
   await new Promise(resolve=>setTimeout(resolve,90));
   return {restored,anchors,formats,boost,moves,visualizer:calls.filter(c=>c[0]==='mini_state').at(-1)[1].state.visualizer,last,clicked,size:calls.filter(c=>c[0]==='mini_open').at(-1)[1]};
 });
 assert.deepEqual(test.restored,[[280,280,115,323],[640,50,115,323]]);
 assert.deepEqual(test.anchors,['top-left','right','bottom-right']);
 assert.deepEqual(test.formats,[[640,50],[420,420],[720,50],[420,420]]);
 assert.equal(test.boost,true);
 assert.deepEqual(test.moves,[420,420,420]);assert.equal(test.visualizer,'inward');
 assert.equal(test.last.uiTheme,uiTheme);
 assert.equal(test.last.tokens['--accent'],'#123456');
 assert(test.last.snow);
 assert.deepEqual(test.clicked,['play-button','prev-button','next-button','shuffle-button','repeat-button','like','dislike-button','mute-control']);
 assert.deepEqual([test.size.width,test.size.height],[420,420]);
 assert.deepEqual(errors,[]);
 console.log(uiTheme,'mini commands, theme sync while paused, size restore OK');
 await p.evaluate(()=>{
   document.querySelector('#fullscreen-player').classList.add('is-open');
   document.body.classList.add('show-spectrum','fs-ring-mode','is-playing');
   document.body.dataset.coverMotion='playing';
 });
 await p.waitForFunction(()=>getComputedStyle(document.querySelector('#fullscreen-player .fs-trackinfo')).opacity==='1',null,{timeout:5000});
 const art=await p.locator('#fs-artwork').boundingBox();
 await p.mouse.move(art.x+art.width/2,art.y+art.height/2);
 assert(await p.evaluate(()=>{
   const style=s=>getComputedStyle(document.querySelector('#fullscreen-player '+s));
   const z=s=>Number(style(s).zIndex);
   return z('#fs-ring')<z('#fs-cover') && z('#fs-artwork')<z('.fs-trackinfo') &&
     z('#fs-artwork')<z('.fs-controls') && style('.fs-trackinfo').opacity==='1';
 }),uiTheme+' fullscreen layers');
 await p.close();
 }
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
