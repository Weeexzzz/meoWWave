'use strict';
// Связь главного окна с мини-плеером. Окно свёрнуто: мини-плеер есть. Окно открыто: его нет.
(() => {
  const app = window.__volnaApp, tauri = window.__TAURI__, button = document.querySelector('#mini-toggle'), KEY = 'meoWWave:mini';
  let prefs = {place:'top'}; try { Object.assign(prefs,JSON.parse(localStorage.getItem(KEY))||{}); } catch {}
  delete prefs.open;
  // Старые настройки (9 мест) переводим в 4 стороны.
  const CORNERS = ['top-left','top-right','bottom-left','bottom-right'], SIDES = ['left','top','right','bottom',...CORNERS];
  if (!SIDES.includes(prefs.side)) { const old = String(prefs.place); prefs.side = old.startsWith('bottom') ? 'bottom' : old.endsWith('left') ? 'left' : old.endsWith('right') ? 'right' : 'top'; }
  if (prefs.place!=='free') prefs.place = prefs.side;
  const corner=()=>CORNERS.includes(prefs.side);
  const oldSize=prefs[corner()?'sizeC':['left','right'].includes(prefs.side)?'sizeV':'sizeH'];
  prefs.size=Math.min(420,Math.max(168,Number(prefs.size)||Math.min(oldSize?.w||260,oldSize?.h||260)));
  prefs.wide=prefs.wide===true;
  if(!SIDES.includes(prefs.wideSide)&&prefs.wideSide!=='free')prefs.wideSide=prefs.side.startsWith('bottom')?'bottom':'top';
  prefs.wideWidth=Math.min(900,Math.max(460,Number(prefs.wideWidth)||640));
  let panel=false;
  const globalOptions=['miniAuto','miniNoActivate','gameMode'];
  const options=['lyrics'];
  const modes=['bottom','inward','off'];
  if(!modes.includes(prefs.visualizer))prefs.visualizer=prefs.bars===false?'off':'bottom';
  if(!['ring','bottom','off'].includes(prefs.wideVisual))prefs.wideVisual=prefs.visualizer==='off'?'off':'ring';
  const visual=()=>prefs.wide?prefs.wideVisual:prefs.visualizer;
  delete prefs.bars;delete prefs.pet;delete prefs.timeline;
  const where=()=>{
    const position=prefs.wide?{place:prefs.wideSide,x:prefs.wideX??null,y:prefs.wideY??null}:{place:prefs.place,x:prefs.x??null,y:prefs.y??null};
    const width=panel?280:prefs.wide?prefs.wideWidth:prefs.size;
    return {passive:app.state.settings.miniNoActivate!==false,...position,wide:prefs.wide&&!panel,width,height:prefs.wide&&!panel?50:width};
  };
  const save = () => localStorage.setItem(KEY,JSON.stringify(prefs)), call = (name,args={}) => tauri.core.invoke(name,args);
  let timer = 0, sent = '', mode = '', saveTimer = 0, opened = false, wanted = false, busy = Promise.resolve();
  const click = id => document.querySelector(id)?.click();
  function setVolume(value) { const input = document.querySelector('#volume'); input.value = String(Math.max(0,Math.min(100,Math.round(Number(value)||0)))); input.dispatchEvent(new Event('input',{bubbles:true})); }
  const commands={
    toggle:'#play-button',next:'#next-button',prev:'#prev-button',like:'[data-player-action=like]',
    dislike:'#dislike-button',shuffle:'#shuffle-button',repeat:'#repeat-button',mute:'#player .mute-control'
  };
  // Forward theme tokens only, never wallpaper URLs or unrelated inline styles.
  const themeToken=/^--(?:artist-(?:dark|player)-[0-9]$|accent(?:-|$)|color-|palette-|material-|contrast-|ink$|text-rgb$|muted|tone$|desk-accent$)/;
  let artwork='',lights=null,spectrumTimer=0, analyser, bins, bands;
  function media(track){
    const cover=track?.cover||'';
    if(cover!==artwork){
      artwork=cover;lights=null;
      if(cover)app.miniMedia?.colorsForCover(cover).then(({lights:palette})=>{
        if(artwork!==cover||!palette?.length)return;
        lights=palette;
        push();
      }).catch(()=>{});
    }
    const running=opened && !panel && visual()!=='off' && !app.audio.paused && !!app.state.audioGraph?.analyser;
    if(running && !spectrumTimer)spectrumTimer=setInterval(sample,1000/30);
    if(!running && spectrumTimer){clearInterval(spectrumTimer);spectrumTimer=0}
    if(!track?.id||prefs.lyrics===false||!app.miniMedia)return '';
    if(String(app.state.lyricsTrack)!==String(track.id)){
      app.loadLyrics?.();
      return '';
    }
    const lines=app.state.lyrics?.lines;
    if(!lines?.length)return '';
    const times=app.miniMedia.lyricTimeline().times;
    const t=app.audio.currentTime+(app.state.lyricOffset||0);
    const i=times.findLastIndex(time=>time<=t);
    return (lines[i]?.text||'').replace(/<\d+:\d+[.:]?\d*>/g,'');
  }
  function sample(){
    const graph=app.state.audioGraph;
    if(!opened||!graph?.analyser||app.audio.paused||panel||visual()==='off')return;
    if(analyser!==graph.analyser){
      analyser=graph.analyser;
      bins=new Uint8Array(analyser.frequencyBinCount);
      bands=app.miniMedia.spectrumBands(analyser,graph.context.sampleRate,96);
    }
    analyser.getByteFrequencyData(bins);
    const spectrum=bands.map(([start,end])=>{
      let peak=0,sum=0;
      for(let i=start;i<end;i++){peak=Math.max(peak,bins[i]);sum+=bins[i]}
      return Math.round(.62*peak+.38*sum/(end-start));
    });
    call('mini_state',{state:{spectrum}}).catch(()=>{});
  }
  let colors;
  function playerColors(){
    const player=document.querySelector('#player');
    const style=getComputedStyle(player);
    const edge=getComputedStyle(player.querySelector('.seek-surface')||player);
    const tokens={};
    for(const key of new Set([...document.documentElement.style,'--accent','--accent-ink','--desk-accent','--tone','--ink','--color-player','--color-player-text'])){
      const value=style.getPropertyValue(key).trim();
      if(themeToken.test(key)&&value&&!/url\(/i.test(value))tokens[key]=value;
    }
    return {tokens,edge:edge.getPropertyValue('--edge-color').trim()||tokens['--desk-accent']||tokens['--accent']};
  }
  function snapshot() {
    colors??=playerColors();
    const track = app.state.current, root = document.documentElement, css = n => colors.tokens[n];
    const settings=app.state.settings;
    return {
      panel,cap:prefs.wide?{
        shape:settings.coverShape||'rounded',scale:Math.min(1.2,Math.max(.85,(Number(settings.textFontSize)||100)/100)),
        weight:Number(settings.textWeight)||600,font:getComputedStyle(root).getPropertyValue('--text-font').trim(),
        hide:[...Object.entries(settings.playerLayout||{}).filter(([,v])=>v===false).map(([k])=>k),...(settings.showCovers===false?['cover']:[])]
      }:null,
      wide:prefs.wide,lyric:media(track),edgeColor:colors.edge,lights:lights||app.miniMedia?.polar,options:{
        ...Object.fromEntries(options.map(k=>[k,prefs[k]!==false])),
        ...Object.fromEntries(globalOptions.map(k=>[k,k==='gameMode'?!!settings[k]:settings[k]!==false]))
      },
      visualizer:visual(),
      tokens:colors.tokens,
      skin:root.dataset.skin,theme:root.dataset.theme,artwork:root.hasAttribute('data-artwork-theme'),
      disabled:Object.keys(commands).filter(key=>document.querySelector(commands[key])?.disabled),
      shuffle:!!settings.shuffle,repeat:settings.repeat||'off',trackId:track?.id,
      snow:document.body.classList.contains('winter-flakes'),
      winterSnowSpeed:settings.winterSnowSpeed,
      tone:root.dataset.surfaceTone,uiTheme:root.dataset.uiTheme,font:app.state.settings.appFont||'',calm:document.body.classList.contains('no-animations'),bg:css('--color-player'),ink:css('--color-player-text'),accent:css('--accent'),
      explicit:!!track?.explicit,title:track?.title||'Ничего не играет',artist:track?(track.artist||'Неизвестный исполнитель'):'Включи первый трек',cover:track?.cover||'',playing:Boolean(track)&&!app.audio.paused,volume:Number(app.state.settings.volume)||0,side:prefs.wide?prefs.wideSide:prefs.place,opacity:prefs.opacity??100,pinned:Boolean(prefs.pinned),liked:Boolean(track)&&app.isFavorite(track),disliked:Boolean(track)&&Boolean(app.isDisliked(track)),
      position:app.audio.currentTime||0,rate:app.audio.playbackRate||1,duration:Number(track?.duration)/1000||app.audio.duration||0};
  }
  function push(force) { if (!opened) return; const state = snapshot(), text = JSON.stringify(state); if (!force && text===sent) return; sent = text; call('mini_state',{state}).catch(()=>{}); }
  let scheduled=false;
  const changes=new MutationObserver(records=>{
    if(records.some(r=>r.target===document.documentElement||r.target===document.body||r.target.id==='player'))colors=null;
    if(!opened || scheduled)return;
    scheduled=true;
    queueMicrotask(()=>{scheduled=false;push()});
  });
  function schedulePosition(){
    const playing=opened && !app.audio.paused;
    if(playing && !timer)timer=setInterval(()=>push(),500);
    if(!playing && timer){clearInterval(timer);timer=0}
  }
  function mark() {
    changes.disconnect();colors=null;
    if(!opened){clearInterval(spectrumTimer);spectrumTimer=0;analyser=null}
    if(opened){
      changes.observe(document.documentElement,{attributes:true});
      changes.observe(document.body,{attributes:true,attributeFilter:['class']});
      changes.observe(document.querySelector('#player'),{subtree:true,attributes:true,attributeFilter:['aria-pressed','disabled','class']});
    }
    button.classList.toggle('is-active',opened); button.setAttribute('aria-pressed',String(opened)); schedulePosition(); }
  document.querySelector('#volume')?.addEventListener('input',()=>{if(opened)queueMicrotask(()=>push())});
  for(const deck of app.audioEls) {
    for(const name of ['play','pause','seeked','ratechange','playing','waiting','volumechange','loadedmetadata','ended']) {
      deck.addEventListener(name,()=>{schedulePosition();if(opened)push()});
    }
  }
  // Команды идут по очереди: быстрое «свернул и открыл» не оставит лишнее окно.
  function set(on) {
    wanted = on;
    return busy = busy.then(async()=>{
      if (wanted!==on || opened===on) return;
      try { if (on) { mode = ''; await call('mini_open',where()); window.meowStore?.bump('mini'); } else await call('mini_close'); opened = on; sent = ''; mark(); push(true); }
      catch (error) { opened = false; mark(); if (on) app.toast('Мини-плеер не открылся: '+error,true); }
    });
  }
  app.state.hooks.miniFocusChanged=()=>{if(opened) move()};
  const move = () => call('mini_open',where()).catch(()=>{});
  function changeFormat(wide){
    if(wide===prefs.wide)return;
    clearTimeout(saveTimer);mode='';panel=false;prefs.wide=wide;save();
    if(opened)move().then(()=>push(true));
    for(const select of document.querySelectorAll('[data-mini-format]')){
      const value=wide?'wide':'square';
      if(select.value!==value){select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))}
    }
  }
  document.addEventListener('change',e=>{if(e.target.matches?.('[data-mini-format]'))changeFormat(e.target.value==='wide')});
  button.addEventListener('click',()=>set(!opened));
  tauri.event.listen('volna:tray-hidden',()=>{ if (app.state.settings.miniAuto!==false) set(true); });
  tauri.event.listen('volna:tray-shown',()=>set(false));
  tauri.event.listen('mini:command',async({payload:c})=>{
    if (c.name==='ready') return push(true);
    if (Object.hasOwn(commands,c.name)) click(commands[c.name]);
    else if (c.name==='volume') setVolume(c.value);
    else if (c.name==='seek' && Number.isFinite(c.value)) {
      const input = document.getElementById('progress');
      input.value = String(c.value);
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    else if(c.name==='visualizer'){
      if(!(prefs.wide?['ring','bottom','off']:modes).includes(c.value))return;
      prefs[prefs.wide?'wideVisual':'visualizer']=c.value;
      save();
    }
    else if(c.name==='option'&&globalOptions.includes(c.value?.key)){
      const {key,on}=c.value;
      app.state.settings[key]=!!on;
      const input=document.querySelector('[data-setting="'+key+'"]');
      if(input)input.checked=!!on;
      if(key==='gameMode')app.applyAppearance();
      app.scheduleSettingsSave();
      if(key==='miniNoActivate')move();
    }
    else if(c.name==='option'&&options.includes(c.value?.key)){prefs[c.value.key]=!!c.value.on;save()}
    else if(c.name==='format')return changeFormat(c.value==='wide');
    else if(c.name==='panel'){
      if(!prefs.wide||panel===!!c.value)return;
      clearTimeout(saveTimer);panel=!!c.value;mode='';await move();
    }
    else if(c.name==='place'){
      const free=c.value==='free';
      if(free?(!Number.isFinite(c.x)||!Number.isFinite(c.y)):!SIDES.includes(c.value))return;
      clearTimeout(saveTimer);
      mode='';panel=false;
      if(prefs.wide){
        prefs.wideSide=c.value;
        prefs.wideX=free?c.x:null;prefs.wideY=free?c.y:null;
      }else{
        prefs.place=c.value;
        if(!free)prefs.side=c.value;
        prefs.x=free?c.x:null;prefs.y=free?c.y:null;
      }
      save();await move();
    }
    else if (c.name==='pin') { prefs.pinned = !prefs.pinned; save(); }
    else if (c.name==='opacity') { prefs.opacity = Math.max(30,Math.min(100,Number(c.value)||100)); save(); }
    else if (c.name==='drag' || c.name==='resize') { clearTimeout(saveTimer);mode = c.name; return; }
    push();
  });
  tauri.event.listen('mini:moved',({payload:p})=>{ if (panel || mode!=='resize' || (prefs.wide?prefs.wideSide:prefs.place)!=='free') return; Object.assign(prefs,prefs.wide?{wideX:p.x,wideY:p.y}:{x:p.x,y:p.y}); clearTimeout(saveTimer); saveTimer = setTimeout(save,300); });
  tauri.event.listen('mini:resized',({payload:s})=>{ if (mode!=='resize' || !(s.w>0 && s.h>0)) return; if(prefs.wide){
    if(panel)return;
    prefs.wideWidth=Math.min(900,Math.max(460,Math.round(s.w)));
    clearTimeout(saveTimer);saveTimer=setTimeout(()=>{mode='';save();move()},350);return;
  }else prefs.size = Math.min(420,Math.max(168,Math.round(s.w))); clearTimeout(saveTimer); saveTimer = setTimeout(save,300); });
  tauri.event.listen('mini:closed',()=>{ clearTimeout(saveTimer);save();panel=false;opened = false; mode = ''; sent = ''; mark(); });
  window.addEventListener('plus:look',()=>{colors=null;push(true)}); mark();
})();
