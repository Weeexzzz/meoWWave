const assert=require('node:assert/strict');
global.window={meowModules:{}};
for(const module of ['sources','playback'])require('../web/modules/audio/'+module+'.js');

(async()=>{
  const waiters=new Map(), calls=[], played=[];
  const noop=()=>{};
  const decks=[0,1].map(()=>({
    loads:0,src:'',paused:true,
    play(){this.paused=false;played.push(this.src);return Promise.resolve()},
    pause(){this.paused=true},load(){this.loads++},removeAttribute(){this.src=''}
  }));
  const state={settings:{},hooks:{},preloadedMap:new Map(),preloadPending:new Map(),
    authed:true,guest:false,user:{uid:1},censorMap:{},queue:[],queueIndex:0};
  const mw={state,deck:{active:0},playRequest:0,censorLoading:new Promise(noop),
    api:{getStream({trackId,foreground}){
      calls.push([trackId,foreground]);
      return new Promise(resolve=>waiters.set(trackId,()=>resolve({ok:true,stream:{url:'http://sound.localhost/'+trackId+'.mp3'}})));
    }},
    get audio(){return decks[this.deck.active]},get audioNext(){return decks[1-this.deck.active]},
    nextTrackIndex:()=>state.queueIndex+1<state.queue.length?state.queueIndex+1:-1,
    setQueue(t,list){state.queue=list;state.queueIndex=list.indexOf(t)},
    newStatsPlay:noop,updatePlayer:noop,syncCurrentRow:noop,setPlayingUi:noop,applyAudioSettings:noop,
    toast:noop,cancelCrossfade:noop,savePlayback:noop,setNextOutputVolume:noop,currentVolume:()=>1,
    finishCrossfade(){state.audioNextReadyId=null}
  };
  Object.assign(mw,window.meowModules.createAudioSources(mw),window.meowModules.createAudioPlayback(mw),{notifyTrack:noop});
  const [a,b,c]=['a','b','c'].map(id=>({id,title:id}));
  const first=mw.playTrack(a,[a]);
  const second=mw.playTrack(b,[b,c]);
  assert.equal(state.current,b);
  assert(state.pendingPlay);
  await mw.playTrack(b,[b,c]);
  waiters.get('b')();
  assert(await second);
  waiters.get('a')();
  await first;
  assert.equal(state.current,b);
  assert.deepEqual(played,['http://sound.localhost/b.mp3']);
  waiters.get('c')();
  await mw.preloadNextTrack();
  assert.equal(mw.audioNext.loads,1);
  assert(await mw.playTrack(c,state.queue));
  assert.equal(mw.deck.active,1);
  assert.equal(played[1],'http://sound.localhost/c.mp3');
  assert.equal(await mw.resolveAudioSource(b),played[0]);
  assert.deepEqual(calls,[['a',true],['b',true],['c',false]]);
  const qualities=[];
  state.settings.quality='lossless';
  mw.api.getStream=async ({quality})=>{
    qualities.push(quality);
    return {ok:true,stream:{url:'http://sound.localhost/3.'+(quality==='lossless'?'flac':'mp3')}};
  };
  mw.audio.play=async function(){
    if(this.src.endsWith('.flac'))throw Error('Decoder error');
    this.paused=false;
  };
  assert(await mw.playTrack(a,[a]));
  assert.deepEqual(qualities,['lossless','hq']);
  assert.equal(mw.audio.src,'http://sound.localhost/3.mp3');
  console.log('FLAC decoder fallback OK');
  console.log('Late stream, duplicate click, URL reuse, standby promotion OK');
})().catch(e=>{console.error(e);process.exitCode=1});
