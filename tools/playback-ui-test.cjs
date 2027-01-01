const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
// Eight seconds of silent FLAC, 44.1 kHz mono. No network or media files required.
function silentFlac(){
 const crc=(bytes,poly,bit)=>{
   let v=0;
   for(const byte of bytes){
     v^=byte*(bit>>7);
     for(let i=0;i<8;i++)v=((v<<1) ^ ((v&bit)?poly:0)) & (bit*2-1);
   }
   return v;
 };
 const info=Buffer.alloc(42);
 info.write('fLaC');info[4]=128;info[7]=34;
 info.writeUInt16BE(4096,8);info.writeUInt16BE(4096,10);
 info.writeBigUInt64BE((44100n<<44n)|(15n<<36n)|360448n,18);
 const frames=Array.from({length:88},(_,i)=>{
   const frame=[255,248,201,8,i];
   frame.push(crc(frame,7,128),0,0,0);
   const sum=crc(frame,0x8005,32768);
   return Buffer.from([...frame,sum>>8,sum&255]);
 });
 return Buffer.concat([info,...frames]);
}
(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{
 for(const light of [false])for(const uiTheme of ['md3e','liquid-glass']){
 const p=await b.newPage({viewport:{width:1144,height:740}});
 const errors=[];p.on('console',e=>console.log(e.text().slice(0,200)));
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',e=>{if(e.text().includes('Shader Error'))errors.push(e.text())});
 await p.route(/^https?:/,r=>r.abort());
 await p.route('http://sound.localhost/**',async r=>{
   const mp4=r.request().url().endsWith('.flac.m4a');
   const flac=r.request().url().endsWith('.flac');
   const body=mp4?require('node:fs').readFileSync(process.env.TEST_FLAC_MP4):flac?silentFlac():Buffer.from(await p.evaluate(()=>window.wav),'base64');
   const start=Number(r.request().headers().range?.match(/bytes=(\d+)/)?.[1]||0);
   await r.fulfill({status:206,body:body.subarray(start),contentType:mp4?'audio/mp4':flac?'audio/flac':'audio/wav',
     headers:{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+(body.length-1)+'/'+body.length,'Access-Control-Allow-Origin':'*'}});
 });
 await p.addInitScript(settings=>{
   window.__TAURI__={core:{invoke:async(_,{channel,state,payload})=>{
    if(channel==='volna:get-stream')return {ok:true,stream:{url:"http://sound.localhost/1."+(payload.quality==="lossless"?settings.flacExtension:"mp3")}};if(channel==='volna:account')return {ok:true,id:'qa',login:'tester',linked:true,role:'creator',club:true,badges:['creator','kotik','club'],items:[]};
    if(channel==='volna:get-bootstrap')return {settings,guest:true};
    if(channel==='volna:get-settings')return settings;
    return {ok:true,value:[],tracks:[],items:[],playlists:[]};
   },convertFileSrc:s=>s},event:{listen:async()=>()=>{}},webview:{getCurrentWebview:()=>({setZoom:async()=>{}})},window:{getCurrentWindow:()=>({})}};
 },{...require('../src/defaults.json'),flacExtension:process.env.TEST_FLAC_MP4?'flac.m4a':'flac',coverTheme:light?'light':'dark',startupAnimation:false,onboardingDone:true,uiTheme,winterMode:'off',winterSnow:false});
 await p.goto(require('node:url').pathToFileURL(path.resolve('web/index.html')).href);
 await p.waitForSelector('#view:not(:empty)');
 await p.waitForFunction(()=>window.__volnaApp?.state.booted);
 const tone=light?'light':'dark';
 await p.waitForTimeout(600);
 await p.evaluate(()=>{
   const s=__volnaApp.state;
   window.initialGuest=s.guest;s.guest=false;s.authed=true;s.settings.hideExplicit=true;s.settings.quality="hq";
   s.likes=[{id:'1001',title:'Clean',artist:'Test'},{id:'1002',title:'Restricted',artist:'Test',explicit:true}];
   s.myWave=s.likes.slice();
   s.library.tracks=s.likes;
   s.loadingLikes=false;
   __volnaApp.renderLikes();
 });
 assert.equal(await p.locator('#liked-results .track-row').count(),1);

 await p.evaluate(()=>{
 const a=new Uint8Array(128044), d=new DataView(a.buffer);
 for(const [i,t] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])a.set(new TextEncoder().encode(t),i);
 for(const [i,v] of [[4,128036],[16,16],[20,65537],[24,8000],[28,16000],[32,1048578],[40,128000]])d.setUint32(i,v,true);
 window.wav=btoa(String.fromCharCode(...a.slice(0,60000))+String.fromCharCode(...a.slice(60000)));
 window.messages=[];window.mwNotify=(icon,title)=>messages.push(title);
 window.tones=0;const osc=AudioContext.prototype.createOscillator;
 AudioContext.prototype.createOscillator=function(){tones++;return osc.call(this)};
 });
 await p.locator('#liked-results .track-row').first().click();
 await p.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).some(a=>!a.paused&&a.currentTime>0));
 assert.deepEqual(await p.evaluate(()=>[__volnaApp.state.current?.title,tones,messages]),['Clean',0,[]]);
 await p.evaluate(()=>{__volnaApp.audio.currentTime=2;__volnaApp.openSoundModal()});
 const change=async q=>{
   await p.locator('.sound-modal select[data-setting=quality]+button').click({timeout:4000});
   await p.locator('.themed-select-menu .themed-select-option').filter({hasText:q==='hq'?'Высокое':'Lossless'}).click({timeout:4000});
 };
 await change('lossless');
 await p.waitForFunction(()=>document.querySelector('#player-format').textContent==='FLAC'&&
   !__volnaApp.audio.paused&&__volnaApp.audio.currentTime>2.1,null,{timeout:5000});
 assert.ok(await p.evaluate(()=>{
   const box=id=>document.querySelector(id).getBoundingClientRect();
   const badge=box('#player-format'), artist=box('#player-artist');
   return badge.width>0&&badge.right<artist.left&&Math.abs(badge.y+badge.height/2-artist.y-artist.height/2)<1;
 }));
 if(process.env.TEST_PLAYER_SHOT){
   await p.evaluate(()=>{
     document.querySelector('#overlay-host').style.visibility='hidden';
     document.querySelector('#player-title').innerHTML='We R Who We R<span class="explicit-mark"></span>';
     document.querySelector('#player-artist').textContent='neverbaqagain';
   });
   await p.locator('#player .player-track').screenshot({path:'meowwave-build/player391-'+uiTheme+'.png'});
   await p.evaluate(()=>document.querySelector('#overlay-host').style.visibility='');
 }
 await p.evaluate(()=>__volnaApp.audio.pause());
 await change('hq');
 await p.waitForFunction(()=>__volnaApp.audio.src.endsWith('.mp3')&&__volnaApp.audio.readyState>=1,null,{timeout:5000});
 await p.waitForFunction(()=>!__volnaApp.audio.seeking&&__volnaApp.audio.currentTime>=2,null,{timeout:5000});
 assert.ok(await p.evaluate(()=>__volnaApp.audio.paused&&__volnaApp.audio.currentTime>=2));
 console.log('FLAC decoded, playback position and pause preserved');
 assert.deepEqual(errors,[]);
 console.log('Filtered playback starts without click or loading chime');
 }
 }finally{await b.close()}
})();