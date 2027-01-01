const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage();
  await page.goto(require('node:url').pathToFileURL(path.resolve('web/rewards/scene.mjs')).href);
  const bytes=await page.evaluate(async()=>{
    const T=await import('../assets/vinyl/three.mjs'), scene=await import('./scene.mjs');
    const renderer=new T.WebGLRenderer();
    let target;
    const generate=T.PMREMGenerator.prototype.fromScene;
    T.PMREMGenerator.prototype.fromScene=function(...args){return target=generate.apply(this,args)};
    scene.studio(renderer);
    if(target.width!==768||target.height!==1024||target.texture.type!==T.HalfFloatType)throw Error('Studio format changed');
    const data=new Uint16Array(target.width*target.height*4);
    renderer.readRenderTargetPixels(target,0,0,target.width,target.height,data);
    if(!data.some(Boolean))throw Error('Empty studio');
    const blob=new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'));
    const file=await new Response(blob).blob();return await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(file)});
  });
  const result=Buffer.from(bytes,'base64');
  console.log(result.length);
  fs.writeFileSync('web/rewards/studio.bin',result);
 }finally{await browser.close()}
})();
