'use strict';

window.meowModules.createUiDrawer = function createUiDrawer(mw) {
  let owner,cleanup;
  function releaseProfilePanel(){
    const editor=mw.drawer.querySelector('.pv-drawer[open]');
    if(editor){editor.restoreSettings?.();editor.close()}
  }
  function closeDrawer() {
    if(owner===mw.$('#desk-queue')){
      clearTimeout(cleanup);
      cleanup=setTimeout(()=>{if(mw.drawer.inert && !owner)mw.drawer.replaceChildren()},350);
    }
    releaseProfilePanel();
    owner?.setAttribute('aria-expanded','false');
    owner=null;
    mw.drawer.inert=true;
    mw.shell.classList.remove('drawer-open');
  }
  function toggleDrawer(trigger,title,render) {
    if(owner===trigger&&!mw.drawer.inert)return closeDrawer();
    owner?.setAttribute('aria-expanded','false');
    releaseProfilePanel();
    clearTimeout(cleanup);
    owner=trigger;
    trigger.setAttribute('aria-expanded','true');
    mw.drawer.setAttribute('aria-label',title);
    mw.drawer.inert=false;
    mw.shell.classList.add('drawer-open');
    mw.drawer.replaceChildren();
    render(mw.drawer);
  }
  function showQueue() {
    mw.pageSize=60;
    toggleDrawer(mw.$('#desk-queue'),'Очередь воспроизведения',refreshDrawer);
  }

  function refreshDrawer() {
    if (mw.drawer.inert||owner!==mw.$('#desk-queue')) return;
    const previous=mw.drawer.querySelector('.drawer-content');
    const top=previous?.dataset.current===String(mw.state.current?.id)?previous.scrollTop:0;
    const start=Math.max(0,mw.state.queueIndex);
    const tracks=mw.state.queue.slice(start,start+mw.pageSize);
    const remaining = Math.max(0,mw.state.queue.length-start-1);
    const seconds=mw.state.queue.slice(start+1).reduce((sum,t)=>sum+(Number(t.duration)||0),0)/1000;
    const minutes=Math.round(seconds/60);
    const duration=minutes>=60?Math.floor(minutes/60)+' ч '+minutes%60+' мин':minutes+' мин';
    mw.drawer.innerHTML=`<header><h2>Очередь</h2>${minutes?`<small>Осталось · ${duration}</small>`:''}</header>
      ${tracks.length?tracks.map((t,i)=>{
        const safe=mw.hooks.trackPolicy(t);
        return (i===0?'<h3>Сейчас играет</h3>':i===1?`<h3>Дальше · ${remaining}</h3><div class="drawer-content">`:'')+
        `<div class="drawer-row" data-position="${start+i}" draggable="${i>0}">
          <button data-jump class="drawer-play"><span style="${mw.coverStyle(t.cover, true)}">${mw.icon(i===0&&!mw.app.audio.paused?'pause':'play')}</span>
          <span>${mw.hooks.csrTitle(t)}<small>${window.meowModules.artistTones.html(safe.artist,t.artists)}</small></span></button>
          ${i===0?`<time>${mw.formatTime(t.duration)}</time>`:`<button class="route" data-up title="Включить следующим" ${i===1?'disabled':''}>${mw.icon('prev')}</button><button class="route" data-remove title="Убрать из очереди">${mw.icon('close')}</button>`}
        </div>`;
      }).join(''):'<p>Включите трек или микс, чтобы увидеть очередь.</p>'}
      ${remaining>=mw.pageSize?'<button class="small-button" data-extend>Ещё треки</button>':''}${remaining?'</div>':''}`;
    const list=mw.drawer.querySelector('.drawer-content');
    if(list){list.dataset.current=String(mw.state.current?.id);list.scrollTop=top}
  }

  function moveQueued(from,to) {
    if (from<=mw.state.queueIndex || to<=mw.state.queueIndex || from===to || from>=mw.state.queue.length || to>=mw.state.queue.length) return;
    const [item]=mw.state.queue.splice(from,1);
    mw.state.queue.splice(to,0,item);
    if (!mw.state.settings.shuffle) mw.state.queueSource=mw.state.queue.slice();
    mw.app.savePlayback();
    refreshDrawer();
  }

  return { toggleDrawer, closeDrawer, showQueue, refreshDrawer, moveQueued };
};
