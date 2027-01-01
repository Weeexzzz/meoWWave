const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files','--enable-unsafe-swiftshader']});
 try{
 const p=await browser.newPage();
 await p.goto(require('node:url').pathToFileURL(path.resolve('web/rewards/scene.mjs')).href);
 const result=await p.evaluate(async()=>{
  const T=await import('../assets/vinyl/three.mjs');
  const generate=T.PMREMGenerator.prototype.fromScene;
  let renders=0;
  T.PMREMGenerator.prototype.fromScene=function(...args){renders++;return generate.apply(this,args)};
  const original=window.fetch;
  const images=[];
  const timings=[];
  for(const cached of [false,true]){
   window.fetch=cached?original:async()=>({ok:false});
   const start=performance.now();
   const mod=await import('./scene.mjs?baked='+cached);
   const img=new Image();
   img.src=mod.thumbnail('bell','#ffc53d',true);
   await img.decode();
   timings.push(Math.round(performance.now()-start));
   const ctx=document.createElement('canvas').getContext('2d');
   ctx.canvas.width=ctx.canvas.height=320;ctx.drawImage(img,0,0);
   images.push(ctx.getImageData(0,0,320,320).data);
  }
  let diff=0;
  images[0].forEach((value,i)=>diff+=Math.abs(value-images[1][i]));
  return {renders,timings,meanError:diff/images[0].length};
 });
 console.log(result);
 assert.equal(result.renders,1);assert(result.meanError<1);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
