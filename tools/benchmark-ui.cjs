// Windows. Isolated headless Edge process tree, synthetic silence, no remote music.
// Private bytes are not working set. CPU % is averaged across logical cores.
const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{
 const light=false,uiTheme='liquid-glass';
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
 },{...require('../src/defaults.json'),coverTheme:light?'light':'dark',startupAnimation:false,onboardingDone:true,uiTheme,winterMode:'on',winterSnow:true});
 await p.goto(require('node:url').pathToFileURL(path.resolve('web/index.html')).href);
 await p.waitForSelector('#view:not(:empty)');
 await p.waitForFunction(()=>window.__volnaApp?.state.booted);

 const cdp=await b.newBrowserCDPSession();
 async function measure(label){
   await p.waitForTimeout(3000);
   const get=async()=> (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
   const start=await get(),t=performance.now();
   await p.waitForTimeout(8000);
   const end=await get(),elapsed=(performance.now()-t)/1000;
   const cpu=end.reduce((n,x)=>n+x.cpuTime-(start.find(y=>y.id===x.id)?.cpuTime??x.cpuTime),0);
   const mb=Number(require('child_process').execFileSync('powershell.exe',['-NoProfile','-Command','[int]((Get-Process -Id '+end.map(x=>x.id).join(',')+' -ErrorAction SilentlyContinue|Measure-Object PrivateMemorySize64 -Sum).Sum/1MB)']).toString());
   console.log(label,mb,'MiB Edge', (100*cpu/elapsed/require('os').cpus().length).toFixed(2),'% CPU');
 }
 await measure('idle');
 await p.evaluate(async()=>{
  const a=__volnaApp;
  const bytes=new ArrayBuffer(44+8000*30),v=new DataView(bytes);
  const str=(i,s)=>[...s].forEach((ch,j)=>v.setUint8(i+j,ch.charCodeAt(0)));
  str(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);
  str(36,'data');v.setUint32(40,bytes.byteLength-44,true);new Uint8Array(bytes,44).fill(128);
  const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
  a.state.current={id:'qa',title:'QA',duration:30000,artists:['Test']};
  a.audio.src=url;await a.audio.play();
 });
 await measure('play');
 console.log('playback seconds',await p.evaluate(()=>__volnaApp.audio.currentTime),errors);
 assert(await p.evaluate(()=>__volnaApp.audio.currentTime>8));
 assert.deepEqual(errors,[]);
 await p.close();
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
