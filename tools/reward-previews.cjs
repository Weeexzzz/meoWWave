const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const path=require('node:path'),fs=require('node:fs'),c=require('../web/rewards/catalog.js');
const root=path.resolve(__dirname,'../web');
const srv=require('node:http').createServer((req,res)=>{
 if(req.url==='/favicon.ico'){res.writeHead(204);return res.end()}
 if(req.url==='/')return res.end('<!doctype html><body></body>');
 const file=path.resolve(root,'.'+req.url);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
 res.setHeader('content-type',file.endsWith('js')?'application/javascript':'application/octet-stream');fs.createReadStream(file).pipe(res)
});
srv.listen(0,'127.0.0.1',async()=>{
 let browser;
 try{
 browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
 const p=await browser.newPage();
 p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-500))});
 await p.goto('http://127.0.0.1:'+srv.address().port);
 await p.evaluate(async()=>{window.meowFrames={nextFrame:(now,previous,interval)=>now+interval,request:requestAnimationFrame.bind(window),cancel:cancelAnimationFrame.bind(window)};window.sc=await import('/rewards/scene.mjs')});
 function save(file,url){if(!url.startsWith('data:image/webp;'))throw Error(file);fs.writeFileSync(path.join(root,file+'.webp'),Buffer.from(url.split(',')[1],'base64'))}
 const onlyWear=process.argv.includes('--wear'),catOnly=process.argv.includes('--cat');
 if(!onlyWear&&!catOnly)for(const b of Object.values(c.badges)){
 const data=await p.evaluate(async b=>{
 const img=new Image();img.src=sc.thumbnail(b.model,b.color,true);await img.decode();
 const canvas=document.createElement('canvas');canvas.width=canvas.height=240;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,240,240);
 return canvas.toDataURL('image/webp',.96)},b);
 save('rewards/thumbs/'+b.model+'-'+b.color.slice(1).toLowerCase(),data)
 }
 if(!onlyWear&&!catOnly)console.log('Badges complete');
 await p.evaluate(async()=>window.cat=await (await import('/plus/cat.mjs')).createCat(document.createElement('canvas'),{keep:true,manual:true,size:448,passive:true}));
 for(const [type,items] of Object.entries(onlyWear?{wear:c.wear}:{wear:c.wear,air:c.airs,ride:c.rides,fur:c.furs,scene:c.scenes})){
 for(const [id,item] of Object.entries(items)){
 if(!id||id==='auto')continue;
 const mode={ride:'',winter:false,glass:false,air:'',scene:'',fur:'pearl',wear:{}};
 if(type==='wear')mode.wear[item.slot]=id;
 else if(type==='scene'){mode.winter=['full','tree'].includes(id);mode.glass=id.endsWith('glass')||id==='full';mode.scene=id.match(/^(sea|beach|meadow)/)?.[0]||'';if(mode.winter)mode.air='snow'}
 else mode[type]=id;
 const angle=type==='ride'?-1.03:item.slot==='back'?2.64:-.27;
 save('plus/pics/'+type+'-'+id,await p.evaluate(([m,a])=>{cat.set(m);return cat.shot(1,a)},[mode,angle]))
 }
 if(type==='scene')save('rewards/thumbs/kotik-9adcff',await p.evaluate(()=>{cat.set({ride:'',winter:true,scene:'',glass:true,fur:'pearl',air:'snow',wear:{head:'santa'}});return cat.shot(1,-.29)}));
 console.log(type)
 }
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();srv.close()}
});