const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try {
 const p=await b.newPage({deviceScaleFactor:1.5});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(2000);
 await p.addInitScript(()=>{
   window.calls=[];
   window.__TAURI__={core:{invoke:async(_,v)=>calls.push(v?.command?.name)},event:{listen:async(n,f)=>{if(n==='mini:state')window.update=s=>f({payload:s})}},window:{}};
 });
 await p.goto(require('url').pathToFileURL(require('path').resolve('web/mini.html')).href);
 const wheelTest=async()=>assert.deepEqual(await p.evaluate(()=>{
   const slider=document.querySelector('#volume');
   slider.value=50;
   return [[-120,false],[120,true],[0,true,-120],[120,false]].map(([deltaY,shiftKey,deltaX=0])=>{
     document.dispatchEvent(new WheelEvent('wheel',{deltaY,deltaX,shiftKey,cancelable:true}));
     return Number(slider.value);
   });
 }),[55,54,55,50]);
 for(const ui of ['liquid-glass','md3e']){
 await p.evaluate(uiTheme=>{
   window.snapshot={playing:true,uiTheme,snow:true,winterFloor:true,winterCover:true,cover:"assets/logo.png",trackId:1,coverShape:'rounded',title:'Очень длинное название песни',artist:'Test',duration:180,position:23,volume:55,liked:true,shuffle:true,repeat:'one',accent:'#ffd577',bg:'#202023',ink:'#eee'};
   update(snapshot);
 },ui);
 await p.waitForSelector('#winter-snow');
 await p.evaluate(()=>update({...snapshot,explicit:true}));
 assert.equal(await p.locator('#title .explicit-mark').count(),1);
 await p.evaluate(()=>update({...snapshot,explicit:false}));
 assert.equal(await p.locator('#title .explicit-mark').count(),0);
 assert.equal(await p.locator('#repeat-badge').textContent(),'1');
 assert.equal(await p.locator('.action-like').getAttribute('aria-pressed'),'true');
 await wheelTest();
 const buttonSizes=()=>p.evaluate(()=>[...document.querySelectorAll('#controls button,#tools button,#volume-row button')].map(b=>[b.offsetWidth,b.offsetHeight,getComputedStyle(b).borderRadius,getComputedStyle(b.querySelector('svg')).width]));
 await p.setViewportSize({width:168,height:168});
 await p.mouse.move(40,40);
 await p.waitForTimeout(500);
 const compact=await buttonSizes();
 await p.setViewportSize({width:260,height:260});
 await p.mouse.move(50,45);
 await p.click('#place');
 await p.click('[data-format=wide]');
 assert(await p.evaluate(()=>calls.includes('format')));
 for(const [width,height] of [[460,50],[560,50],[640,50],[900,50]]){
   await p.setViewportSize({width,height});
   await p.evaluate(()=>update({...snapshot,wide:true,cap:{shape:'rounded',weight:600,scale:1,hide:[]},lyric:'Текст песни'}));
   await p.mouse.move(20,30);
   await p.waitForTimeout(260);
   assert.deepEqual(await buttonSizes(),compact);
   const art=p.locator('#cover');
   assert.equal(await art.evaluate(e=>getComputedStyle(e).animationName),'mini-disc');
   const angle=await art.evaluate(e=>getComputedStyle(e).transform);
   await p.waitForTimeout(90);
   assert.notEqual(await art.evaluate(e=>getComputedStyle(e).transform),angle);
   assert.equal(await art.evaluate(e=>getComputedStyle(e).animationPlayState),'running');
   const boxes=await p.evaluate(()=>['cover','info','shuffle-button','dislike-button','prev-button','play-button','next-button','like','repeat-button','volume-toggle','volume','place','close','cap-time','mini-seek'].map(id=>(id==='like'?document.querySelector('.action-like'):document.getElementById(id)).getBoundingClientRect().toJSON()));
   for(const box of boxes)assert(box.width>0&&box.height>0&&box.left>=0&&box.top>=0&&box.right<=width+1&&box.bottom<=height+1,JSON.stringify(boxes));
   for(let i=2;i<boxes.length-2;i++)assert(boxes[i].left>=boxes[i-1].right-1,JSON.stringify(boxes));
   assert.equal(boxes.at(-1).top,0);
   assert.equal(boxes.at(-1).width,width-52);
   assert.match(await p.innerText('#cap-time'),/0:23.*3:00/);
   await p.evaluate(()=>calls.length=0);
   await p.mouse.click(26+(width-52)*.7,1);
   assert(await p.evaluate(()=>calls.includes('seek')));
   assert(Math.abs(Number(await p.locator('#mini-seek').inputValue())-700)<10);
   for(const id of ['play-button','place','mini-seek','volume-toggle'])await p.click('#'+id,{trial:true});
   await p.evaluate(()=>update({...snapshot,wide:true,cap:{shape:'rounded',weight:600,scale:1,hide:[]},playing:false}));
   assert.equal(await art.evaluate(e=>getComputedStyle(e).animationPlayState),'paused');
 }
 await p.setViewportSize({width:640,height:50});
 await p.evaluate(()=>{
   calls.length=0;
   update({...snapshot,playing:true,wide:true,cap:{shape:'rounded',hide:[]},visualizer:'ring',lights:[[200,100,60],[55,130,220],[220,90,90]]});
   update({spectrum:Array(96).fill(210)});
 });
 await p.waitForTimeout(100);
 assert(await p.locator('#inward').isVisible());
 assert(await p.locator('#inward').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((n,i)=>i%4===3&&n>0)));
 for(const x of [25,75]){
   await p.mouse.move(x,26);await p.mouse.down();await p.mouse.move(x+18,26,{steps:5});await p.mouse.up();
 }
 assert.deepEqual(await p.evaluate(()=>calls.filter(n=>['drag','open-main'].includes(n))),['drag','drag']);
 await p.evaluate(()=>update({...snapshot,wide:true,pinned:true,visualizer:'ring',bg:'#eeeeff',ink:'#170926',tone:'light'}));
 await p.waitForFunction(()=>getComputedStyle(document.getElementById('place')).color==='rgb(23, 9, 38)');
 await p.mouse.click(75,26);
 assert(await p.evaluate(()=>calls.includes('open-main')));
 await p.mouse.move(75,26);await p.mouse.down();await p.mouse.move(92,26,{steps:4});await p.mouse.up();
 assert.equal(await p.evaluate(()=>calls.filter(n=>n==='drag').length),2);
 await p.click('#place');
 await p.setViewportSize({width:280,height:280});
 assert.equal(await p.locator('[data-place]:visible').count(),8);
 assert.equal(await p.locator('#format-preview').count(),0);
 await p.click('[data-place=left]');
 assert(!await p.isVisible('#places'));
 await p.evaluate(()=>update(snapshot));
 for(let [width,height] of [[168,168],[185,185],[210,210],[230,230],[260,260],[400,400],[550,850],[650,880],[230,72],[230,88],[230,112],[240,185],[230,201],[235,251],[232,330],[130,270],[130,310],[155,280],[330,260],[400,260],[326,195],[300,100],[325,119],[440,118],[441,112],[570,148],[640,135],[660,235],[680,270],[690,148],[720,300],[960,92],[1280,380],[960,750],[350,580]]){
await p.setViewportSize({width,height});await p.mouse.move(50,45);await p.waitForTimeout(40);
const bad=await p.evaluate(()=>{
 const errors=[],all=[];
 for(const el of document.querySelectorAll('#controls button,#tools button,#volume-toggle,#info,#volume,#level')){
 const r=el.getBoundingClientRect(),id=el.id||el.dataset.command;
 if(id==='info'&&getComputedStyle(el).opacity==='0')continue;
 const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
 if((!el.contains(target)&&el.id!=='info')||r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight)errors.push(id+'->'+target?.id);
 for(const [name,q] of all)if(Math.min(q.right,r.right)-Math.max(q.x,r.x)>1&&Math.min(q.bottom,r.bottom)-Math.max(q.y,r.y)>1)errors.push(id+'/'+name)
 all.push([id,r])
 }
 if(document.querySelector('#title').offsetWidth>document.querySelector('#info').offsetWidth)errors.push('title');
 const box=document.querySelector('#mini-art').getBoundingClientRect();
 if(box.width!==innerWidth||box.height!==innerHeight)errors.push('cover');
 if(document.querySelector('#perimeter'))errors.push('perimeter');
 if(innerHeight>=168&&innerWidth>=168){
   const seek=document.querySelector('#mini-seek'),r=seek.getBoundingClientRect();
   const bottom=Math.max(...Array.from(document.querySelectorAll('#controls button'),el=>el.getBoundingClientRect().bottom));
   if(r.top<bottom||r.bottom>document.querySelector('#timing').getBoundingClientRect().top+.5||document.elementFromPoint(innerWidth/2,r.y+10)!==seek)errors.push('seek');
 }
 return errors
});

 assert.deepEqual(bad,[],ui+' '+width+'x'+height);
 }
 await p.setViewportSize({width:230,height:230});
 await p.mouse.move(60,40);
 const seek=await p.locator('#mini-seek').boundingBox();
 await p.mouse.click(seek.x+seek.width/2,seek.y+10);
 assert(Math.abs(Number(await p.locator('#mini-seek').inputValue())-500)<10);
 await p.keyboard.press('Home');
 assert.equal(await p.locator('#timing').textContent(),'0:00 / 3:00');
 assert.equal(await p.locator('#perimeter,#mini-cat,[data-option=floor],[data-option=edge]').count(),0);
 assert.equal(await p.locator('[data-option=gameMode]').count(),1);
 assert(await p.evaluate(()=>calls.filter(c=>c==='seek').length>=2));
 await p.evaluate(()=>{update({...snapshot,visualizer:'inward',lights:[[210,105,63],[123,112,26],[80,50,24]]});update({spectrum:Array(96).fill(200)})});
 assert(await p.evaluate(()=>{
   const c=document.querySelector('#inward'),ctx=c.getContext('2d');
   return document.getElementById('mini').style.getPropertyValue('--polar-1')==='rgb(123,112,26)' &&
     ctx.getImageData(c.width/2,10,1,1).data[3]>0 && ctx.getImageData(c.width/2,c.height/2,1,1).data[3]===0;
 }));
 await p.click('#place');
 assert.equal(await p.locator('[data-mode]').count(),3);
 assert.equal(await p.locator('[data-place]').count(),8);
 await p.click('[data-place="top-right"]');
 assert(!await p.isVisible('#places'));
 await wheelTest();
 await p.mouse.move(70,80);await p.mouse.move(80,100,{steps:5});
 await p.click('#shuffle-button');await p.click('#repeat-button');
 await p.evaluate(()=>update({...snapshot,playing:false,snow:false,disabled:['prev']}));
 assert.equal(await p.locator('#winter-snow').count(),0);
 assert(await p.locator('#prev-button').isDisabled());
 await p.evaluate(()=>update({...snapshot,snow:false}));
 for(const [width,height] of [[230,72],[270,78],[325,119],[380,200],[130,270],[180,300],[480,119],[550,200],[720,300]]){
   await p.setViewportSize({width,height});
   await p.mouse.move(50,45);
   const missed=await p.evaluate(()=>[...document.querySelectorAll('[data-command],#volume-toggle,#place,#close')].filter(el=>{
     const r=el.getBoundingClientRect();
     return !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }).map(el=>el.id||el.dataset.command));
   assert.deepEqual(missed,[],ui+' '+width+'x'+height+' '+missed);
   await p.click('#volume-toggle');await p.waitForTimeout(225);await p.click('#volume',{position:{x:12,y:9}});
   await p.click('#dislike-button');await p.click('.action-like');await p.click('#play-button');
 }
 }
 for(const name of ['seek','like','dislike','volume','toggle','mute','shuffle','repeat'])assert(await p.evaluate(name=>calls.includes(name),name),name);
 assert.deepEqual(errors,[]);
 console.log('Mini-player OK');
 } finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
