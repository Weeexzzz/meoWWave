'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const root=require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../web')+'/').href;
(async()=>{
  const browser=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files']});
  try {
    const page=await browser.newPage({deviceScaleFactor:2}), errors=[];
    page.setDefaultTimeout(9000);
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
    await page.goto(root+'modules/utils/browser.js');
    await page.evaluate(html=>document.body.innerHTML=html,'<div id="fullscreen-player"><div class="vinyl-toolbar"><button id="view-cover"><svg></svg>cover</button>'+
      ['vinyl','dj','cassette','reel','cd'].map(m=>'<button data-model="'+m+'"><svg></svg>'+m+'</button>').join('')+
      '<button id="vinyl-reset"></button></div><div id="vinyl-view" style="width:380px;height:340px"></div></div><main></main>');
    await page.evaluate(()=>{
      const state={settings:{animations:false},hooks:{countTracks:String},current:null,
        queue:Array.from({length:2000},(_,i)=>({id:i,title:'Q'+i}))};
      window.__volnaApp={state,hooks:state.hooks,audio:{paused:true},audioEls:[],$:s=>document.querySelector(s),toast:e=>{throw Error(e)}};
    });
    for(const src of ['utils/browser.js','utils/frames.js','ui/queue.js','ui/actions.js','visualizer3d/player.js'])
      await page.addScriptTag({url:root+'modules/'+src});
    assert.deepEqual(await page.evaluate(()=>{
      const mw={...__volnaApp,...meowUtils,head:()=>'',panel:(_,body)=>body,trackRow:t=>'<div class="track-row">'+t.title+'</div>'};
      const q=meowModules.createUiQueue(mw);
      mw.state.hooks.pageRows=q.pageRows;
      const main=document.querySelector('main');
      main.innerHTML=q.renderQueuePage();
      const count=()=>main.querySelectorAll('.track-row').length, first=count();
      const actions=meowModules.createUiActions(mw);
      while(main.querySelector('button'))actions.onAction('more-rows',main.querySelector('button'));
      return [first,count(),main.querySelector('.track-row:last-child').textContent];
    }),[80,2000,'Q1999']);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('three.mjs'))),false);
    await page.evaluate(()=>{
      const style=document.createElement('style');
      style.textContent='@keyframes test-spin{to{transform:rotate(1turn)}} main{animation:test-spin 2s linear infinite}';
      document.head.append(style);
      window.dispatchEvent(new Event('blur'));
      window.paints=[];
      meowFrames.request(function paint(t){
        paints.push(t);
        window.frame=meowFrames.request(paint,meowFrames.nextFrame(t,0,1000/60));
      });
    });
    await page.waitForFunction(()=>paints.length>=11);
    const elapsed=await page.evaluate(()=>paints[10]-paints[0]);
    assert(elapsed>=950 && elapsed<1300,'Background frame interval: '+elapsed);
    console.log('Background FPS:',(10000/elapsed).toFixed(2));
    assert.match(await page.evaluate(()=>document.querySelector('main').getAnimations()[0].effect.getTiming().easing),/^steps\(20/);
    const frozen=await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      return paints.length;
    });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>paints.length),frozen);
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });
    await page.waitForFunction(n=>paints.length>n,frozen);
    assert.equal(await page.evaluate(()=>{
      meowFrames.cancel(window.frame);
      return document.querySelector('main').getAnimations()[0].effect.getTiming().easing;
    }),'linear');
    for(const mode of ['vinyl','dj','cassette','reel','cd','vinyl']){
      await page.evaluate(m=>{
        const app=__volnaApp;
        app.state.fullscreenOpen=true;app.state.settings.fullscreenStyle=m;app.hooks.syncVinyl();
      },mode);
      await page.waitForFunction(()=>document.querySelector('#vinyl-view canvas')?.width===570);
      assert.equal(await page.evaluate(()=>{
        __volnaApp.state.fullscreenOpen=false;__volnaApp.hooks.syncVinyl();
        return document.querySelectorAll('#vinyl-view canvas').length;
      }),0);
    }
    assert.deepEqual(errors,[]);
    console.log('2000 queue rows, blur/resume, lazy import, DPR and all 5 scene lifecycles OK');
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

