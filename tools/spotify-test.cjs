// No real OAuth or media requests. Exercise the consent path in both UI themes.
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
    const {channel,payload}=args||{};
    if(channel==='volna:account'){
      if(!window.meowStore)await new Promise(r=>window.addEventListener('DOMContentLoaded',r,{once:true}));
      return {ok:true,id:'qa',login:'tester',linked:true,role:'user',badges:[],items:[]};
    }
    if(cmd==='spotify_login'){calls.push(args);return {ok:true}}
    if(channel==='volna:get-bootstrap')return {settings,guest:true};
    if(channel==='volna:set-settings')Object.assign(settings,payload);
    if(channel==='volna:get-settings')return settings;
    if(channel==='volna:spotify-search')return {ok:true,value:{tracks:[{source:'spotify',id:'sp_1234567890123456789012',title:'Result',artist:'Test',duration:60000}]}};
    if(channel==='volna:spotify-logout')window.loggedOut=true;
    return {ok:true,value:[],tracks:[],items:[],playlists:[]};
   },convertFileSrc:s=>s},event:{listen:async()=>()=>{}},webview:{getCurrentWebview:()=>({setZoom:async()=>{}})},window:{getCurrentWindow:()=>({})}};
 },{...require('../src/defaults.json'),startupAnimation:false,onboardingDone:true,uiTheme,winterMode:'off',winterSnow:false});
 await p.goto(require('node:url').pathToFileURL(path.resolve('web/index.html')).href);
 await p.waitForTimeout(800);
 const integration=async()=>{
   await p.evaluate(()=>__volnaApp.state.hooks.openAccountModal());
   await p.click('.profile-edit');
   await p.click('[data-spotify-integration] summary');
 };
 await integration();
 assert.equal(await p.isChecked('[data-sp-switch]'),false);
 await p.click('[data-sp-switch]');
 await p.click('[data-sp-account]');
 assert.equal(await p.isDisabled('#sp-warning button:last-child'),true);
 await p.click('#sp-warning input');
 await p.click('#sp-warning button:first-child');
 await p.waitForSelector('#sp-warning',{state:'detached'});
 assert.deepEqual(await p.evaluate(()=>calls),[]);
 await p.click('[data-sp-account]');
 assert.equal(await p.isChecked('#sp-warning input'),false);
 await p.click('#sp-warning input');
 await p.click('#sp-warning button:last-child');
 assert.deepEqual(await p.evaluate(()=>calls),[{consentAccepted:true,consentVersion:'spotify-librespot-v1'}]);
 await p.keyboard.press('Escape');
 await p.evaluate(()=>__volnaApp.performSearch('test'));
 assert.equal(await p.evaluate(()=>__volnaApp.state.searchResults[0]?.source),'spotify');
 assert.ok(await p.isVisible('#spotify-source'));
 await p.evaluate(()=>{__volnaApp.state.current=__volnaApp.state.searchResults[0];__volnaApp.switchView('settings')});
 await integration();
 await p.click('[data-sp-account]');
 assert.ok(await p.evaluate(()=>window.loggedOut&&!__volnaApp.state.spotifyReady&&!__volnaApp.state.current));
 assert.deepEqual(errors,[]);
 console.log(uiTheme,'Spotify consent, search and logout OK');
 await p.close();
 }
 }finally{await b.close()}
})()