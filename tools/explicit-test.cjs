'use strict';
const assert = require('node:assert/strict');
global.window = {meowModules:{}};
require('../web/modules/api/radio.js');
require('../web/modules/api/seed-wave.js');
require('../web/modules/audio/transport.js');

async function test() {
  const list = [
    {id:'a',title:'clean',artist:'one'},
    {id:'b',title:'marked',artist:'two',explicit:true},
    {id:'c',title:'other',artist:'three'}
  ];
  const state = {settings:{hideExplicit:true},hooks:{},guest:true,history:[],likes:[],
    favorites:new Set(),queue:[],myWave:[]};
  const mw = {state,app:{isDisliked:()=>false},isDisliked:()=>false,radio:{variety:'balanced'},
    identity:t=>t.id,recording:t=>t.title,artistOf:t=>t.artist,offered:[],played:[],matchesGenre:()=>true,
    api:{getWaveSeed:async()=>({ok:true,tracks:list,session:'seed'})}};
  const {createApiRadio,createApiSeedWave,createAudioTransport} = window.meowModules;
  const {waveBatch} = createApiRadio(mw);
  const ids = tracks => tracks.map(t=>t.id);
  assert.deepEqual(ids(waveBatch(list)),['a','c']);
  assert.deepEqual(waveBatch([list[1]]),[]);
  state.myWave = [list[0]];
  assert.deepEqual(ids(waveBatch(list,true)),['c']);
  state.waveSeed = {id:'s',type:'artist'};
  assert.deepEqual(ids(await createApiSeedWave(mw).nextWavePage(0)),['c']);
  state.queue = list;
  state.queueIndex = 0;
  state.current = list[0];
  const {nextTrackIndex} = createAudioTransport(mw);
  assert.equal(nextTrackIndex(1,'manual'),2);
  assert.equal(nextTrackIndex(1,'ended'),2);
  state.settings.hideExplicit = false;
  assert.equal(nextTrackIndex(1,'manual'),1);
  assert.deepEqual(ids(waveBatch(list)),['b','c']);
  console.log('Explicit filter: wave, pagination, artist radio and queue OK');
}
test().catch(error=>{console.error(error);process.exitCode=1;});
