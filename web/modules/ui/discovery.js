'use strict';

(() => {
  const sessions=new WeakMap();
  const premiereLogo='<span class="premiere-logo" aria-hidden="true">'+
    '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">'+
    '<path d="M7 25 8 9l10 7a21 21 0 0 1 11 0l10-7 1 16c3 10-6 15-16.5 15S4 35 7 25Z" fill="currentColor" fill-opacity=".12"/>'+
    '<path d="M13 27v2m5-6v10m5.5-13v15M29 24v8m5-6v3"/>'+
    '<path d="m31 1 1.8 5.2L38 8l-5.2 1.8L31 15l-1.8-5.2L24 8l5.2-1.8Z" fill="currentColor" stroke="none"/></svg></span>';
  window.meowModules.playlistLogo = item => item.generatedPlaylistType === 'recentTracks' ? premiereLogo : '';
  const date=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'Europe/Moscow'});
  const types={single:'Сингл',album:'Альбом',ep:'EP',compilation:'Сборник'};
  const picture=(src,cls)=>src?'<img loading="lazy" decoding="async" alt="" class="'+cls+'" src="'+window.meowUtils.escapeAttr(src)+'">':'';
  const trailerIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 4Q2 4 2 12T6 20M18 4Q22 4 22 12T18 20M8 10v4m4-8v12m4-10v8"/></svg>';

  function request(cache,key,load) {
    const old=cache.get(key);
    if(old && old.until>Date.now()) return old.promise;
    const entry={until:Infinity};
    entry.promise=load().then(r=>{
      if(!r?.ok) throw Error(r?.error || 'Яндекс Музыка недоступна');
      if (!r.value || !Array.isArray(r.value.tracks ?? r.value)) throw Error('Не удалось прочитать новинки');
      entry.until=Date.now()+15*60*1000;
      return r.value;
    }).catch(e=>{cache.delete(key);throw e});
    cache.set(key,entry);
    return entry.promise;
  }

  window.meowModules.discovery=mw=>{
    const {state,api,esc,icon,hooks}=mw;
    const account=state.user;
    if(!account || !state.authed || state.guest) return;
    if(!sessions.has(account)) sessions.set(account,new Map());
    const cache=sessions.get(account);
    const anchor=mw.view.querySelector('.dashboard');
    if(!anchor) return;
    let action=0;
    function mount(kind,title){
      const section=document.createElement('section');
      section.className='discover '+kind;
      anchor.insertBefore(section,anchor.querySelector('#recent-shelf, .home-empty'));
      const live=()=>section.isConnected && state.user===account && state.authed && !state.guest;
      const premiere=kind==='premiere';
      let data,all=false,revision=0;
      const heading=()=>'<div class="discover-head"><button class="discover-title" data-do="open">'+
        (premiere?premiereLogo:'')+'<span><strong>'+title+icon('chevronRight')+'</strong>'+
        (premiere?'<small>Лучшие новые треки для вас</small>':'')+'</span></button>'+
        (all?'<button class="small-button" data-do="close">Свернуть</button>':
        '<div class="discover-nav"><button data-do="prev" aria-label="Назад">'+icon('chevronLeft')+'</button><button data-do="next" aria-label="Вперёд">'+icon('chevronRight')+'</button></div>')+'</div>';
      function track(t,i){
        return '<div class="premiere-row" data-i="'+i+'"><button data-do="play">'+picture(t.cover,'discover-art')+
          '<span><b>'+esc(t.title)+hooks.csrBadge(t)+'</b><small>'+esc(t.artist)+'</small></span></button>'+
          '<button data-do="menu" aria-label="Действия с треком">'+icon('more')+'</button></div>';
      }
      function release(a,i){
        const d=new Date(a.date);
        const info=[types[a.type]||a.type||'Альбом',a.date&&Number.isFinite(+d)?date.format(d):''].filter(Boolean).join(' · ');
        return '<article data-i="'+i+'"><button class="release-photo" data-do="artist">'+picture(a.photo||a.cover,'portrait')+
          '<b>'+(esc(a.artist)||esc(a.title))+'</b></button><div class="release-strip"><button data-do="album">'+picture(a.cover,'discover-art')+
          '<span><b>'+esc(a.title)+hooks.csrBadge(a)+'</b><small>'+esc(info)+'</small></span></button>'+
          (a.trailer?'<button data-do="trailer" title="Трейлер" aria-label="Слушать трейлер">'+trailerIcon+'</button>':'')+
          '<button data-do="play" aria-label="Слушать релиз">'+icon('play')+'</button></div></article>';
      }
      async function render(){
        const ticket=++revision;
        section.setAttribute('aria-busy','true');
        if(!data) section.innerHTML='<h2>'+title+'</h2><p role="status">Загрузка…</p>';
        try{
          const result=await request(cache,kind+all,()=>premiere?api.getPremiere():api.getNewReleases(all));
          if(!live() || ticket!==revision)return;
          data=premiere?{...result,tracks:hooks.visibleTracks(result.tracks)}:result;
          const rows=premiere?data.tracks:data;
          section.classList.toggle('expanded',all);
          section.innerHTML=heading()+'<div class="discover-rail">'+rows.map(premiere?track:release).join('')+'</div>';
          if(!rows.length) section.querySelector('.discover-rail').textContent='Пока нет новинок';
        }catch(e){
          if(!live() || ticket!==revision)return;
          section.innerHTML='<h2>'+title+'</h2><p role="status">'+esc(e.message)+'</p><button class="small-button" data-do="retry">Повторить</button>';
        }finally{if(ticket===revision)section.removeAttribute('aria-busy')}
      }
      section.onclick=async event=>{
        const button=event.target.closest('button[data-do]');
        if(!button || !live()) return;
        const cmd=button.dataset.do;
        if(cmd==='retry')return render();
        if(!data)return;
        if(cmd==='prev'||cmd==='next'){
          const rail=section.querySelector('.discover-rail');
          rail.scrollBy({left:(cmd==='prev'?-1:1)*rail.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
          return;
        }
        if(cmd==='open'||cmd==='close'){
          if(premiere && data.playlist)return hooks.openPlaylist(data.playlist,'recentTracks');
          all=!all;
          return render();
        }
        const index=Number(button.closest('[data-i]').dataset.i);
        if(premiere){
          const t=data.tracks[index];
          if(cmd==='menu')return mw.trackMenu(button,t);
          return mw.playTrack(t,data.tracks,{keepOrder:true});
        }
        const a=data[index];
        if(cmd==='artist'&&a.artistId)return hooks.openArtist(a.artistId);
        if(cmd==='album'||cmd==='artist')return hooks.openAlbum(a.id);
        const ticket=++action, current=state.current;
        button.disabled=true;
        try{
          const preview=cmd==='trailer';
          const result=await (preview?api.getReleaseTrailer(a.id):api.getAlbum(a.id));
          if(!live()||action!==ticket||current!==state.current)return;
          if(!result?.ok)throw Error(result?.error||'Релиз недоступен');
          const tracks=preview?result.value.map(x=>x.track):result.value.tracks;
          if(!tracks.length)throw Error(preview?'Трейлер недоступен':'Релиз недоступен');
          if(preview) previews.set(tracks[0],new Map(result.value.map(x=>[x.track,x.duration])));
          await mw.playTrack(tracks[0],tracks,{keepOrder:true,force:true});
        }catch(e){if(live())mw.toast(e.message,true)}
        finally{button.disabled=false}
      };
      render();
    }

    if(!hooks.releasePreviews){
      hooks.releasePreviews=new WeakMap();
      mw.app.audio.addEventListener('timeupdate',()=>{
        const durations=hooks.releasePreviews.get(state.queue[0]);
        const t=state.current,limit=durations?.get(t);
        if(!limit||state.pendingPlay||mw.app.audio.paused||mw.app.audio.currentTime*1000<limit)return;
        durations.delete(t);
        mw.app.audio.pause();
        if(state.queueIndex+1<state.queue.length)mw.app.playNext(1,'manual');
      });
    }
    const previews=hooks.releasePreviews;
    if(state.settings.homeReleases!==false)mount('releases','Новые релизы');
    if(state.settings.homePremiere!==false)mount('premiere','Премьера');
  };
})();
