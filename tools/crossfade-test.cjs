'use strict';
const assert=require('node:assert/strict');
global.window={meowModules:{}};
for (const name of ['crossfade','fades','transport','playback','equalizer']) require('../web/modules/audio/'+name+'.js');
const noop=()=>{};
global.cancelAnimationFrame=noop;
const queue=['a','b','c'].map(id=>({id,title:id}));
const state={queue,current:queue[0],queueIndex:0,hooks:{},settings:{crossfade:5}};
const decks=['a','b'].map(src=>({src,currentTime:0,duration:100,paused:false,
  play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},
  removeAttribute(){this.src=''},load(){this.currentTime=0}
}));
const mw={state,playRequest:0,deck:{active:0,levels:[1,0]},audioEls:decks,
  get audio(){return decks[this.deck.active]},get audioNext(){return decks[1-this.deck.active]},
  standbyDeckEl:()=>mw.audioNext,setDeckLevel(i,x){mw.deck.levels[i]=x},
  updatePlayer:noop,updateMobilePlayer:noop,notifyTrack:noop,savePlayback:noop,
  beginStats:noop,newStatsPlay:noop,setPlayingUi:noop,applyAudioSettings:noop,
  setQueue(t){state.queueIndex=queue.indexOf(t)},preloadNextTrack:noop,isDisliked:()=>false,
  syncCurrentRow:noop,replacementUrl:()=>'',resolveAudioSource:async t=>t.id,toast:noop};
for(const name of ['Crossfade','Fades','Transport','Playback']) Object.assign(mw,window.meowModules['createAudio'+name](mw));
const settle=()=>new Promise(r=>setImmediate(r));
(async()=>{
  let fades=0;
  state.hooks.fadeDecks=()=>fades++;
  await mw.playNext(1);await settle();
  assert.equal(mw.audio.src,'b');assert.equal(fades,0);
  await mw.playNext(-1);await settle();
  assert.equal(mw.audio.src,'a');assert.equal(fades,0);
  mw.audio.currentTime=95;
  mw.startCrossfade();await settle();
  assert.equal(fades,1);assert.equal(mw.audio.src,'b');assert(state.crossfadeTimer);
  const pending=mw.playNext(1);
  assert(decks.every(el=>el.paused&&!el.src));
  assert.equal(state.crossfadeTimer,null);
  assert.equal(state.crossfading,false);
  assert.deepEqual(mw.deck.levels,[0,1]);
  await pending;await settle();
  assert.equal(mw.audio.src,'c');assert.equal(fades,1);
  mw.audio.currentTime=95;state.settings.repeat='all';
  mw.startCrossfade();
  await mw.playTrack(queue[1],queue,{force:true});await settle();
  assert.equal(fades,1);assert.equal(mw.audio.src,'b');assert(mw.audioNext.paused);
  // A suspended Web Audio context must not reschedule an already cancelled fade.
  let wake,ramps=0;
  const gain={cancelScheduledValues:noop,setValueAtTime:noop,linearRampToValueAtTime(){ramps++}};
  state.audioGraph={context:{state:'suspended',resume:()=>new Promise(r=>wake=r)},deckGains:[{gain},{gain}]};
  state.crossfading=true;state.crossfadeRequest={};
  window.meowModules.createAudioEqualizer(mw).fadeDecks(0,1,3);
  mw.cancelCrossfade();wake();await settle();
  assert.equal(ramps,0);
  console.log('Manual skips, automatic fade, cancellation and suspended context OK');
})().catch(err=>{console.error(err);process.exitCode=1});
