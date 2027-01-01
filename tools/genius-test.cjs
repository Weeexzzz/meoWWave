const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const window={meowModules:{}};
for(const name of ['ui/commands','lyrics/genius'])vm.runInNewContext(fs.readFileSync('web/modules/'+name+'.js','utf8'),{window});
(async()=>{
  let saved=0,reloads=0,error=false;
  const mw={state:{settings:{geniusToken:'test',lyricsSource:'genius'},current:{id:5}},api:{
    geniusCheck:async token=>({ok:token==='test'}),
    setSettings:async patch=>{assert.equal(patch.geniusToken,'test');saved++;return {ok:true}},
    geniusSong:async()=>({ok:true,value:{lines:[{text:'fixture'}]}})
  },loadLyrics:()=>reloads++,toast:(_,bad)=>error=!!bad};
  const {handleAction}=window.meowModules.createUiCommands(mw);
  const el={dataset:{}};
  handleAction('genius-check',el);
  assert(el.disabled);
  await new Promise(setImmediate);
  assert(!el.disabled&&saved===1&&reloads===1&&!error);
  mw.state.settings.geniusToken='invalid';
  handleAction('genius-check',el);
  await new Promise(setImmediate);
  assert(!el.disabled&&saved===1&&error);
  const {geniusOpenSong}=window.meowModules.createLyricsGenius(mw);
  const request=geniusOpenSong('1');
  mw.state.current={id:6};
  await request;
  assert.equal(mw.state.lyrics,undefined);
  await geniusOpenSong('2');
  assert.equal(mw.state.lyricsTrack,6);
  console.log('Genius validation, save, reload and track change OK');
})();
