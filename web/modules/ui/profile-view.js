'use strict';
/** @typedef {{id:string,title:string,cover_path:string,target_type:string,target_id:string}} Highlight */
/** @typedef {{display_name:string,handle:string,thought_bubble:string,bio_text:string,bio_monospace:boolean,avatar_path:string,banner_path:string,background_path:string,glow_color:string,highlights:Highlight[]}} ProfileAppearance */
window.ProfileView=(()=>{
  const app=()=>window.__volnaApp;
  const owner=()=>window.mwAccount?.user?.id;
  const node=(parent,tag,cls,text)=>{
    const el=document.createElement(tag);el.className=cls;
    if(text!=null)el.textContent=text;
    parent.append(el);return el;
  };
  const button=(p,label,fn,cls='pv-button')=>{
    const b=node(p,'button',cls,label);b.type='button';b.onclick=fn;return b;
  };
  const paths={
    award:'M7 3h10v5a5 5 0 0 1-10 0ZM7 5H3a6 6 0 0 0 5 6M17 5h4a6 6 0 0 1-5 6M12 13v6M7 21h10l-2-2H9Z',
    grid:'M3 3h4v4H3zM10 3h4v4h-4zM17 3h4v4h-4zM3 10h4v4H3zM10 10h4v4h-4zM17 10h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4z',
    sticker:'M14 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8l-7 7v-4a3 3 0 0 1 3-3h4M8 9h.1M15 9h.1M8 13q2 2 4 1',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    repeat:'M3 11V8a2 2 0 0 1 2-2h15l-4-4M20 6l-4 4M21 13v3a2 2 0 0 1-2 2H4l4 4M4 18l4-4',
    bookmark:'M6 3h12v18l-6-4-6 4z',heart:'M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5Z',
    history:'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v6l4 2',
    share:'M12 15V3m-5 5 5-5 5 5M4 12v8h16v-8',
    qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4M14 20h1M21 14h.1',
    back:'M20 12H4m7-7-7 7 7 7',more:'M5 12h.3M12 12h.3M19 12h.3',
    plus:'M4 12h16M12 4v16',edit:'M4 16 17 3l4 4L8 20l-5 1Z M14 6l4 4',
    settings:'M3 6h6m4 0h8M3 12h12m4 0h2M3 18h3m4 0h11M9 4h4v4H9zM15 10h4v4h-4zM6 16h4v4H6z'
  };
  const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='more'?3.5:1.75)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
  function glyph(parent,k,label,fn,existing){
    const b=existing||button(parent,'',fn);
    b.classList.add('pv-icon');b.title=label;b.setAttribute('aria-label',label);
    b.innerHTML=icon(k);parent.append(b);return b;
  }
  let account='',loading;
  /** @type {ProfileAppearance} */
  let look={};
  const ipc=fields=>window.__TAURI__.core.invoke('dispatch',{channel:'volna:profile-view',payload:{owner:owner(),...fields}});
  const path=p=>p?window.__TAURI__.core.convertFileSrc(p):'';
  function load(){
    if(account===owner()&&loading)return loading;
    const id=account=owner();look={};
    return loading=ipc({}).then(r=>{if(id===account)look=r.appearance||{}}).catch(()=>{loading=null});
  }
  async function save(next){
    const id=owner();
    if(id!==account||!id)throw Error('Войдите в аккаунт заново');
    const res=await ipc({appearance:next});
    if(!res?.ok||id!==owner())throw Error('Не удалось сохранить оформление');
    look=next;window.dispatchEvent(new Event('pv-change'));
  }
  async function image(data){
    if(!data?.startsWith('data:image/'))return '';
    const res=await ipc({image:data});
    if(!res.path)throw Error('Не удалось сохранить фото');
    return res.path;
  }
  function fileField(p,title,change){
    const field=node(p,'input','');field.type='file';field.hidden=true;field.accept='image/png,image/jpeg,image/webp,image/gif';
    const pick=button(p,title,()=>field.click());
    field.onchange=async()=>{
      const f=field.files[0];field.value='';if(!f)return;
      pick.disabled=true;
      try{
        if(f.size>8800000)throw Error('Файл больше 8 МБ');
        const src=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(f)});
        const img=new Image();img.src=src;await img.decode();
        change(await image(src));
      }catch(e){app().toast(e.message||'Не удалось открыть изображение',true)}
      finally{pick.disabled=false}
    };
    return pick;
  }
  const cover=(el,url)=>{if(url){const img=node(el,'img','');img.alt='';img.loading='lazy';img.decoding='async';img.src=window.meowUtils.thumbnailUrl(url);img.onerror=()=>img.remove()}};
  const target=(item,type='track')=>({id:crypto.randomUUID(),title:String(item.title||item.name||'Без названия'),target_type:type,
    target_id:String(type==='playlist'?app().state.hooks.playlistKey(item)||(item.kind&&app().state.user?.uid?app().state.user.uid+':'+item.kind:''):item.id),cover_path:''});
  function choices(){
    const s=app().state,items=new Map();
    for(const t of [...s.playlists,...(s.library?.playlists||[])]){const v=target(t,'playlist');if(v.target_id)items.set('p'+v.target_id,v)}
    for(const t of [s.current,...s.likes,...s.history,...s.queue])if(t?.id)items.set('t'+t.id,{...target(t),title:[t.title,t.artist].filter(Boolean).join(' · ')});
    return [...items.values()];
  }
  const trackIds=v=>v?.target_type==='track'?[...new Set([v.target_id,...(v.track_ids||[])].filter(Boolean))].slice(0,100):[];
  async function resolveSelection(entry){
    const ids=trackIds(entry),a=app(),s=a.state;
    const known=new Map([s.current,...s.likes,...s.history,...s.queue].filter(t=>t?.id).map(t=>[String(t.id),t]));
    const missing=ids.filter(id=>!known.has(id));
    const numbers=missing.filter(id=>/^[0-9]{1,20}$/.test(id));
    if(numbers.length){
      const res=await a.api.roomTrack({trackIds:numbers}).catch(()=>null);
      for(const t of res?.tracks||[])if(t?.available!==false)known.set(String(t.id),t);
    }
    const other=missing.filter(id=>/^au_[a-zA-Z0-9_-]{1,63}$/.test(id));
    for(let i=0;i<other.length;i+=4){
      await Promise.allSettled(other.slice(i,i+4).map(async id=>known.set(id,await s.hooks.profileTrack(id))));
    }
    return ids.map(id=>known.get(id)).filter(Boolean);
  }
  function pop(title,build){
    const d=node(document.body,'dialog','pv-pop'),head=node(d,'header','');
    node(head,'b','',title);button(head,'×',()=>d.close());
    d.onkeydown=e=>e.stopPropagation();d.onclose=()=>d.remove();d.onclick=e=>{if(e.target===d&& !d.matches(':hover'))d.close()};
    build(d);d.showModal();return d;
  }
  const play=async(item,action='play')=>{
    const a=app(),s=a.state,id=item.target_id;
    try{
      let tracks;
      if(item.resolved)tracks=item.resolved;
      else if(trackIds(item).length>1)tracks=await resolveSelection(item);
      else if(item.target_type==='playlist')tracks=(await a.api.getPlaylist(id))?.value?.tracks;
      else if(item.target_type==='album'){
        const data=(await a.api.getAlbum(id))?.value;
        tracks=data?.tracks||data?.volumes?.flat();
      }else{
        const t=item.track||[s.current,...s.likes,...s.history,...s.queue].find(t=>String(t?.id)===id)||await s.hooks.profileTrack(id);
        tracks=[t];
      }
      const t=item.start||tracks?.[0];if(!t?.id)throw Error();
      if(action==='like'){a.toggleFavorite(t);return}
      if(action==='queue'){
        if(!s.current){a.setQueue(t,tracks,true);s.current=t;a.updatePlayer(t)}
        else{const wave=s.waveQueue;a.setQueue(s.current,[...s.queue,...tracks],true);s.waveQueue=wave}
        a.savePlayback();a.toast('Добавлено в очередь');return;
      }
      if(s.hooks.profileLocked?.())return a.toast('Управляет только хост');
      await a.playTrack(t,tracks,{keepOrder:true,force:true});
    }catch{a.toast('Музыка недоступна в вашем режиме',true)}
  };
  function highlightArt(host,entry,local=true){
    const s=app().state,playlist=entry?.target_type==='playlist';
    const art=node(host,'span','pv-cover');
    art.innerHTML=icon(playlist?'grid':'heart');
    if(!entry)return;
    const source=playlist?[...s.playlists,...(s.library?.playlists||[])].find(p=>String(s.hooks.playlistKey(p))===entry.target_id)
      :[s.current,...s.likes,...s.history,...s.queue].find(t=>String(t?.id)===entry.target_id);
    cover(art,local&&entry.cover_path?path(entry.cover_path):source?.cover);
  }
  function editHighlight(entry,entries,update){
    const items=choices(),all=[...entries],i=all.indexOf(entry);
    pop(i<0?'Создать подборку':'Изменить подборку',d=>{
      d.classList.add('pv-collection');
      const form=node(d,'form','');
      const media=node(form,'div','pv-art-row');
      const title=node(node(form,'label','','Название'),'input','text-input');title.placeholder='Название';title.maxLength=36;title.value=entry?.title||'';
      const selected=new Map();
      const available=new Map(items.filter(v=>v.target_type==='track').map(v=>[v.target_id,v]));
      trackIds(entry).forEach((id,index)=>selected.set(id,available.get(id)||{
        target_type:'track',target_id:id,title:entry.track_titles?.[index]||entry.title
      }));
      let playlist=entry?.target_type==='playlist'?entry:null;
      const picker=node(form,'label','','Добавить музыку');
      const search=node(picker,'input','text-input');search.type='search';search.placeholder='Поиск по названию или исполнителю';
      const select=node(form,'select','text-input');select.setAttribute('aria-label','Трек или плейлист');
      const count=node(form,'small','pv-total');
      const rows=node(form,'div','pv-selection');
      const pick=()=>playlist||selected.values().next().value;
      function populate(){
        const q=search.value.trim().toLowerCase();
        select.replaceChildren(new Option('Выберите трек или плейлист',''));
        const options=document.createDocumentFragment();
        items.forEach((v,index)=>{
          const text=(v.target_type==='playlist'?'Плейлист · ':'')+v.title;
          if(q&&!text.toLowerCase().includes(q))return;
          const opt=new Option(text,String(index));
          opt.disabled=!!playlist||(v.target_type==='playlist'?selected.size>0:selected.has(v.target_id)||selected.size>=100);
          options.append(opt);
        });
        select.append(options);
      }
      function redraw(){
        rows.replaceChildren();
        const entries=playlist?[playlist]:[...selected.values()];
        count.textContent=playlist?'Плейлист целиком':selected.size+' / 100 треков';
        for(const v of entries){
          const row=node(rows,'div','pv-song');
          node(row,'span','',v.title);
          glyph(row,'plus','Удалить из подборки',()=>{if(playlist)playlist=null;else selected.delete(v.target_id);redraw()});
        }
        populate();draw();
      }
      let frame;
      search.oninput=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(populate)};
      d.addEventListener('close',()=>cancelAnimationFrame(frame),{once:true});
      search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
      select.onchange=()=>{
        const v=items[select.value];if(!v)return;
        if(v.target_type==='playlist'&&!selected.size)playlist=v;
        else if(v.target_type==='track'&&!playlist&&selected.size<100)selected.set(v.target_id,v);
        search.value='';redraw();rows.scrollTop=rows.scrollHeight;
      };
      let art=entry?.cover_path||'';
      const preview=node(media,'div','');
      function draw(){preview.replaceChildren();highlightArt(preview,{...pick(),cover_path:art})}

      fileField(media,'Выбрать обложку',p=>{art=p;draw()});
      redraw();
      const commit=()=>{update(all);d.close()};
      if(i>=0){
        const actions=node(form,'div','pv-row');
        for(const [delta,text] of [[-1,'Влево'],[1,'Вправо']])button(actions,text,()=>{all.splice(i,1);all.splice(i+delta,0,entry);commit()}).disabled=!all[i+delta];
        button(actions,'Удалить',()=>{all.splice(i,1);commit()});
      }
      const info=node(form,'small','',items.length?'':'Добавьте треки в любимое или откройте плейлист.');
      button(form,'Сохранить',null,'pv-button pv-primary').type='submit';
      form.onsubmit=e=>{e.preventDefault();const v=pick();if(!v){info.textContent='Выберите музыку';return}
        all[i<0?all.length:i]={...v,track_ids:[...selected.keys()],track_titles:[...selected.values()].map(t=>t.title.slice(0,120)),id:entry?.id||crypto.randomUUID(),title:title.value.trim()||v.title,cover_path:art};commit()};
    });
  }
  function plateColor(id,own=true){
    const store=window.meowStore;
    if(!id||!Object.hasOwn(store.cat.gradients,id)||own&&!store.owns('gradient',id))return '';
    return store.cat.gradients[id].colors[0];
  }
  function drawPlate(plate,value,id,style={},own=true){
    const store=window.meowStore;
    const allowed=(kind,key)=>Object.hasOwn(store.cat[kind+'s'],key)&&(!own||store.owns(kind,key));
    const tone='var(--desk-accent)';

    const background=plateColor(style.background,own);
    plate.style.setProperty('--plate',background||tone);
    if(background){
      const stops=store.cat.gradients[style.background].colors;
      plate.style.setProperty('--plate-fill','linear-gradient(115deg,'+stops.map(c=>'color-mix(in srgb,'+c+' 68%,var(--desk-surface))').join(',')+')');
    }else plate.style.removeProperty('--plate-fill');
    plate.style.setProperty('--plate-icon',plateColor(style.icon,own)||tone);
    plate.replaceChildren();
    const text=node(plate,'span','pv-plate-text',value||'');
    window.meowRewards.dress(text,{
      gradient:plateColor(id,own)?store.cat.gradients[id]:null,
      effect:allowed('effect',style.effect)?style.effect:'still',
      font:allowed('font',style.font)?style.font:''
    });
    const v=(value||'').toLowerCase();
    plate.dataset.plate=/созда|креат|creator/.test(v)?'creator':/админ|admin/.test(v)?'admin':/тест|тостер|test/.test(v)?'tester':'other';
    plate.hidden=!value;
  }
  function editor(form,draft){
    const user=window.mwAccount.user||{},box=form.querySelector('.edit-identity'),bio=form.elements.bio;
    const draftBefore={...draft};let data={...look};
    const field=(title,key,max)=>{
      const label=node(box,'label','',title),i=node(label,'input','text-input');i.maxLength=max;i.value=data[key]||'';return i;
    };
    const handle=field('Юзернейм','handle',32);
    handle.value=user.login||'';handle.disabled=user.usernameNextAt>Date.now()||!user.login;
    const note=field('Мысль','thought_bubble',60);
    const help=node(handle.parentElement,'small','','Можно менять раз в 7 дней');
    if(user.usernameNextAt>Date.now())help.textContent='Изменить можно с '+new Date(user.usernameNextAt).toLocaleDateString('ru-RU');
    handle.name='handle';note.name='thought';note.placeholder='О чём вы думаете?';
    bio.parentElement.before(handle.parentElement,note.parentElement);
    const background=form.querySelector('.edit-background');
    const pickBackground=fileField(background,'Фон профиля',p=>{data.background_path=p;paint()});
    const thumb=node(pickBackground,'span','edit-bg-thumb');
    const removeBackground=button(background,'×',()=>{data.background_path='';paint()},'');
    removeBackground.title='Удалить фон профиля';
    removeBackground.setAttribute('aria-label',removeBackground.title);
    removeBackground.dataset.removeBackground='';
    function paint(){
      thumb.hidden=removeBackground.hidden=!data.background_path;
      thumb.style.backgroundImage=data.background_path?'url("'+path(data.background_path)+'")':'none';
    }
    form.addEventListener('input',paint);paint();
    const scroll=form.querySelector('.edit-scroll');
    const groups=node(scroll,'fieldset','pv-groups');
    box.after(groups);
    node(groups,'legend','','Подборки');
    const manage=node(groups,'div','pv-manage');
    function collections(){
      manage.replaceChildren();
      const change=entry=>editHighlight(entry,data.highlights||[],items=>{data.highlights=items;collections()});
      const create=button(manage,'Создать подборку',()=>change(null),'pv-button pv-create');
      create.insertAdjacentHTML('afterbegin',icon('plus'));
      for(const entry of data.highlights||[]){
        const b=button(manage,'',()=>change(entry),'pv-button pv-entry');
        highlightArt(b,entry);
        const copy=node(b,'span','pv-entry-copy');
        node(copy,'strong','',entry.title).title=entry.title;
        node(copy,'small','',entry.target_type==='playlist'?'Плейлист':'Треков · '+trackIds(entry).length);
        b.insertAdjacentHTML('beforeend',icon('edit'));
      }
    }
    collections();
    return {
      async commit(d){
        const login=handle.value.trim().replace(/^@/,'');
        if(!handle.disabled&&login!==user.login)await window.mwAccount.rename(login);
        for(const k of ['avatar','banner'])if(d[k]!==draftBefore[k]||!data[k+'_path'])data[k+'_path']=await image(d[k]);
        await save({...data,display_name:d.name,handle:login,thought_bubble:note.value,bio_text:d.bio});
      }};
  }
  function publicData(music,link,shareHours){
    const s=app().state,slim=v=>({title:v.title,target_type:v.target_type,target_id:v.target_id,track_ids:trackIds(v)});
    return {plateStyle:window.meowStore.data.plateStyle,plateColor:plateColor(window.meowStore.data.plateColor)?window.meowStore.data.plateColor:'',featured:s.hooks.localProfile?.().featured,pet:petLook(),listeningSeconds:shareHours?Math.floor(window.mwAccount.totalSeconds()):undefined,completed:window.meowStore?.cat.achievements.filter(a=>window.meowStore.completed(a.id)).map(a=>String(a.id)),handle:window.mwAccount.user?.login,link,thought_bubble:look.thought_bubble,glow_color:look.glow_color,bio_monospace:look.bio_monospace,
      ...(music?{counts:[s.hooks.profileFriendCount?.()??null,s.playlists.length,s.likes.length],highlights:look.highlights?.slice(0,8).map(slim)}:{})};
  }
  function openLook(trigger,page){
    const panel=drawer(trigger,'Оформление','pv-look');
    if(!panel)return;
    const store=window.meowStore, data=store.data;
    const content=node(panel,'div','pv-look-body');
    const name=page.querySelector('.profile-name .account-name');
    let active,undo;
    function restore(){
      const reset=undo;
      undo=null;
      reset?.();
    }
    panel.restoreSettings=restore;
    function preview(key,id){
      restore();
      if(key.startsWith('plate')){
        const label=window.mwAccount.user?.nameplate;
        const style={...data.plateStyle};
        if(key!=='plateColor')style[key.slice(6)]=id;
        page.refreshPlate(label,key==='plateColor'?id:data.plateColor,style);
        undo=()=>page.refreshPlate(label);
      }else{
        const look=store.nick();
        look[key]=key==='gradient'?store.cat.gradients[id]:id;
        window.meowRewards.dress(name,look);
        undo=()=>window.meowRewards.dress(name,store.nick());
      }
    }
    function group(title){
      const section=node(content,'section','');
      node(section,'h3','',title);
      return section;
    }
    function field(section,title,key,value,options){
      const row=node(section,'div','look-row');
      node(row,'span','',title);
      const toggle=button(row,'',()=>{
        const open=active!==row;
        active?.collapse();
        if(!open)return;
        active=row;list.hidden=false;
        toggle.setAttribute('aria-expanded','true');
        list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
      },'look-trigger');
      toggle.name=key;
      toggle.setAttribute('aria-label',section.firstChild.textContent+' · '+title);
      const list=node(row,'div','look-options');
      row.collapse=()=>{
        restore();active=null;list.hidden=true;toggle.setAttribute('aria-expanded','false');
      };
      row.collapse();
      const colors=['gradient','plateColor','plate-icon','plate-background'].includes(key);
      const kind=colors?'gradient':key.replace('plate-','');
      const allowed=id=>!id||store.owns(kind,id);
      function update(id){
        const selected=options.find(([v])=>v===id)||options[0];
        
        toggle.textContent=selected[1];toggle.title=selected[1];
        if(colors&&selected[0])toggle.style.setProperty('--chip',plateColor(selected[0]));
        else toggle.style.removeProperty('--chip');
        for(const b of list.children)b.setAttribute('aria-pressed',String(b.value===selected[0]));
      }
      for(const [id,text] of options){
        const item=button(list,text,()=>{
          if(!allowed(id)||!page.isConnected)return;
          row.collapse();
          if(key.startsWith('plate-'))data.plateStyle={...data.plateStyle,[key.slice(6)]:id};
          else data[key]=id;
          store.changed();
          window.meowRewards.decorate();
          page.refreshPlate(window.mwAccount.user?.nameplate);
          update(id);toggle.focus({preventScroll:true});
        },'look-choice');
        item.value=id;item.title=text;
        if(colors&&id)item.style.setProperty('--chip',plateColor(id));
        if(kind==='font')item.style.fontFamily=id&&id!=='plain'?'"mw-'+id+'",var(--font-plain)':'var(--font-plain)';
        item.onpointerenter=item.onfocus=()=>{if(!list.hidden&&allowed(id))preview(key,id)};
        item.onpointerleave=item.onblur=restore;
      }
      update(value);
      row.onfocusout=e=>{if(active===row&&e.relatedTarget&&!row.contains(e.relatedTarget))row.collapse()};
      row.onkeydown=e=>{
        if(e.key==='Escape'&&active===row){e.stopPropagation();e.preventDefault();row.collapse();toggle.focus();return}
        if(!['ArrowDown','ArrowUp'].includes(e.key))return;
        e.preventDefault();
        if(list.hidden){toggle.click();list.querySelector('[aria-pressed=true]').focus();return}
        const next=e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling;
        (next?.classList.contains('look-choice')?next:e.key==='ArrowDown'?list.firstChild:list.lastChild).focus();
      };
    }
    const owned=kind=>Object.entries(store.cat[kind+'s']).filter(([id])=>store.owns(kind,id)).map(([id,x])=>[id,x.name]);
    const colors=[['','По теме'],...owned('gradient')];
    const fonts=[['','Как в приложении'],['plain','Обычный'],...owned('font')];
    const effects=owned('effect').filter(([id])=>id!=='still');
    const nick=group('Ник');
    field(nick,'Цвет','gradient',data.gradient,colors);
    field(nick,'Шрифт','font',data.font,fonts);
    field(nick,'Эффект','effect',data.effect,[['still','Без движения'],...effects]);
    const style={...data.plateStyle};
    if(window.mwAccount.user?.nameplate){
      const plate=group('Бейдж');
      field(plate,'Текст','plateColor',data.plateColor,colors);
      for(const [key,title,options] of [
        ['icon','Значок',colors],['background','Фон',colors],
        ['font','Шрифт',fonts.filter(([id])=>id!=='plain')],
        ['effect','Эффект',[['','Без движения'],...effects]]
      ])field(plate,title,'plate-'+key,style[key],options);
    }
  }
  function drawer(trigger,label,kind){
    const hooks=app().state.hooks,rail=document.querySelector('#queue-drawer');
    const d=document.createElement('dialog');
    d.className='desk-dialog pv-drawer '+kind;
    d.setAttribute('aria-label',label);
    const head=node(d,'header','');node(head,'h2','',label);
    const close=button(head,'×',()=>hooks.closeDrawer(),'route');close.setAttribute('aria-label','Закрыть');
    d.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();hooks.closeDrawer()}e.stopPropagation()};
    d.onclose=()=>d.remove();
    hooks.toggleDrawer(trigger,label,host=>host.append(d));
    if(!rail.contains(d))return null;
    d.show();return d;
  }
  function petLook(){
    const mode=window.meowPlus?.catMode();
    if(!mode)return;
    const {wear,fur,ride,scene,glass,winter,air}=mode;
    return {wear,fur,ride,scene,glass,winter,air,name:app().state.hooks.localProfile?.().petName||'Мяувик'};
  }
  // One profile renderer, shared between my profile and visitors.
  let canvas;
  let model,petLoading,activeRow,modeKey,releaseTimer;
  function releaseLater(){
    clearTimeout(releaseTimer);
    releaseTimer=setTimeout(()=>{
      if(activeRow?.isConnected)return;
      model?.destroy();model=null;modeKey=null;
    },60000);
  }
  async function preparePet(pet){
    if(model)return model;
    if(!petLoading)petLoading=(async()=>{
      const {createCat}=await import('../../plus/cat.mjs');
      const fresh=document.createElement('canvas');
      const made=await createCat(fresh,{mode:pet,size:96,free:true,alignFeet:true,yaw:-.22});
      canvas=fresh;
      model=made;modeKey=JSON.stringify(pet);
      if(!activeRow)releaseLater();
      return made;
    })().finally(()=>petLoading=null);
    return petLoading;
  }
  window.addEventListener('mw-account-updated',()=>{
    const warm=()=>{
      if(activeRow||model||petLoading||document.hidden||app().state.settings.gameMode)return;
      const pet=petLook();
      if(pet)preparePet(pet).catch(()=>{});
    };
    if(window.requestIdleCallback)requestIdleCallback(warm);
    else setTimeout(warm,500);
  },{once:true});
  function petPreview(host,pet,self){
    if(!pet)return;
    const row=activeRow=node(host,'section','pv-pet');
    clearTimeout(releaseTimer);
    const info=node(row,'div','');
    node(info,'h2','',pet.name||'Мяувик').title=pet.name||'Мяувик';
    if(self)button(info,'Нарядить',()=>window.meowRewards.open('cat'));
    const watcher=new MutationObserver(()=>{
      if(row.isConnected)return;
      watcher.disconnect();
      if(activeRow!==row)return;
      activeRow=null;
      model?.pause(true);
      canvas?.remove();
      releaseLater();
    });
    watcher.observe(document.querySelector('#view'),{childList:true,subtree:true});
    function attach(made){
      if(activeRow!==row||!row.isConnected)return;
      const key=JSON.stringify(pet);
      if(key!==modeKey){
        made.set({wear:{},fur:'pearl',ride:'',scene:'',glass:false,winter:false,air:'',...pet});
        modeKey=key;
      }
      made.home();
      row.prepend(canvas);
      made.pause(false);
      made.wake();
    }
    function show(){
      if(activeRow!==row||!row.isConnected)return;
      if(model){attach(model);return}
      preparePet(pet).then(attach).catch(error=>{
        if(activeRow!==row||!row.isConnected)return;
        console.warn('Мяувик: не удалось создать 3D-превью',error);
        const fallback=node(row,'img','pv-pet-fallback');
        const fur=Object.hasOwn(window.meowStore.cat.furs,pet.fur)?pet.fur:'pearl';
        fallback.src='plus/pics/fur-'+fur+'.webp';fallback.alt=pet.name||'Мяувик';
        fallback.title='Повторить загрузку 3D';
        fallback.onclick=()=>{fallback.remove();show()};
        row.prepend(fallback);
      });
    }
    if(model)show();else requestAnimationFrame(()=>requestAnimationFrame(show));
  }
  function rewardArt(host,a){
    const art=node(host,'span','pv-trophy');
    art.innerHTML=window.meowRewards.prize(a);
    const img=art.querySelector('img[data-model]');
    if(img)window.meowRewards.picture(window.meowStore.cat.badges[a.item]).then(src=>img.src=src);
  }
  function badgesPreview(host,items){
    const hooks=app().state.hooks;
    const note=node(host,'p','pv-selection');
    const chosen=hooks.localProfile().featured;
    const active=window.meowStore.data.badge;
    const defaults=[...items].sort((a,b)=>Number(b.id===active)-Number(a.id===active));
    let ids=Array.isArray(chosen)?chosen.filter(id=>items.some(b=>b.id===id)).slice(0,5):defaults.slice(0,5).map(b=>b.id);
    const shelf=node(host,'div','pv-awards');
    const update=()=>{
      note.textContent=items.length?'В профиле · '+ids.length+' из 5. Нажмите на звезду для выбора.':'Пока нет полученных наград';
      for(const pin of shelf.querySelectorAll('[data-pin]')){
        const on=ids.includes(pin.dataset.pin);
        pin.setAttribute('aria-pressed',String(on));
        pin.textContent=on?'★':'☆';
        pin.disabled=!on&&ids.length>=5;
      }
    };
    for(const badge of items){
      const cell=node(shelf,'div','pv-award');
      const b=button(cell,'',()=>window.meowRewards.showBadge(badge,b),'pv-badge');
      const img=node(b,'img','');img.alt='';b.title=badge.name;
      node(b,'span','',badge.name);
      window.meowRewards.picture(badge).then(src=>img.src=src);
      const pin=button(cell,'',()=>{
        ids=ids.includes(badge.id)?ids.filter(id=>id!==badge.id):[...ids,badge.id].slice(0,5);
        hooks.saveProfileFields({featured:ids});
        update();window.meowRewards.decorate();
      },'pv-pin-award');
      pin.dataset.pin=badge.id;
      pin.setAttribute('aria-label','Показывать в профиле · '+badge.name);
    }
    update();
  }
  function achievements(host,self,data){
    const store=window.meowStore,all=store?.cat.achievements||[];
    const list=all.filter(a=>self?store.completed(a.id):data.completed?.includes(String(a.id)));
    const header=node(host,'div','pv-earned-head');
    node(header,'h2','','Достижения');
    if(self||data.completed)node(header,'strong','',list.length+' из '+all.length);
    const grid=node(host,'div','pv-earned');
    if(!list.length){node(host,'p','',self?'Здесь появятся полученные достижения.':'Нет опубликованных достижений');return}
    const fragment=document.createDocumentFragment();
    for(const a of list.reverse()){
      const card=button(fragment,'',()=>{
        if(a.kind==='badge')return window.meowRewards.showBadge(store.cat.badges[a.item],card);
        pop(a.name,d=>{
          rewardArt(d,a);
          node(d,'p','',a.text);
          node(d,'b','',store.rewardName(a));
        });
      },'pv-prize');
      rewardArt(card,a);
      const text=node(card,'span','');node(text,'small','',a.group);node(text,'b','',a.name);node(text,'p','',a.text);node(text,'small','',store.rewardName(a));
    }
    grid.append(fragment);
  }
  function liveCard(container,local=false){
    const a=app(),card=node(container,'div','pv-now');
    const art=node(card,'div','pv-now-art');
    art.innerHTML=a.icon('note');
    const image=node(art,'img','');
    image.alt='';image.hidden=true;
    image.onerror=()=>{image.hidden=true};
    const copy=node(card,'div','pv-now-copy');
    const title=node(copy,'strong',''),artist=node(copy,'span','');
    const controls=local?null:node(card,'div','pv-now-controls');
    function action(symbol,label,fn,primary=false){
      const b=button(controls,'',fn,primary?'pv-now-main':'pv-now-key');
      b.innerHTML=a.icon(symbol);b.title=label;b.setAttribute('aria-label',label);
      return b;
    }
    function show(t,playing,fallback){
      card.setAttribute('aria-label',playing?'Сейчас играет':'На паузе');
      title.textContent=title.title=t?.title||fallback||'Трек';
      app().state.hooks.paintCsr?.(title,t);
      artist.title=t?.artist||'';
      window.meowModules.artistTones.paint(artist,artist.title,t?.artists);
      artist.hidden=!artist.textContent;
      if(t?.cover){
        if(image.getAttribute('src')!==t.cover){image.hidden=false;image.src=t.cover}
      }else{image.hidden=true;image.removeAttribute('src')}
    }
    function timeline(){
      const bar=node(copy,'progress','pv-now-time');
      bar.setAttribute('aria-label','Позиция трека');
      bar.id='pv-playhead';
      bar.paint=(time,duration)=>{
        if(!(Number.isFinite(duration)&&duration>0)){bar.max=1;bar.value=0;bar.removeAttribute('title');return}
        bar.max=duration;bar.value=time;
        const text=a.formatTime(time*1000)+' / '+a.formatTime(duration*1000);
        if(bar.title!==text){bar.title=text;bar.setAttribute('aria-valuetext',text)}
      };
      return bar;
    }
    return {action,show,timeline};
  }
  function ownActivity(head){
    const host=node(head,'section','pv-live');
    host.id='pv-playing';host.setAttribute('aria-label','Моя музыка');
    const card=liveCard(host,true),bar=card.timeline();
    host.refresh=(track,playing)=>{
      host.hidden=!track;
      if(!track)return;
      card.show(track,playing);
      bar.paint(app().audio.currentTime,app().audio.duration);
    };
    host.refresh(app().state.current,!app().audio.paused);
  }
  function mount(root,opts){
    const self=opts.mode==='self',s=app().state,q=k=>root.querySelector(k);
    function placeFace(slot){
      const face=q('#rm-identity .rm-face');
      if(!face)return;
      slot.querySelector('.rm-face')?.remove();
      slot.prepend(face);
    }
    if(!self&&root.querySelector('.pv-right')){placeFace(q('.pv-right'));root.refreshPlate?.(opts.member.view?.nameplate,opts.member.view?.plateColor,opts.member.view?.plateStyle);root.refreshLive?.();const bio=root.querySelector('.profile-bio');bio.textContent=opts.member.status||'';bio.hidden=!bio.textContent;return}
    const page=self?q('.world-scroll'):root,head=q('.profile-identity'),body=q('.profile-body');
    page.scrollTop=0;
    page.classList.remove('pv-scrolled');
    page.classList.add('pv');page.dataset.source=opts.source;
    const data=self?look:opts.member.view||{},nav=node(page,'nav','pv-nav');
    page.style.setProperty('--glow',data.glow_color||'var(--desk-accent)');
    if(self)page.style.setProperty('--art',data.background_path?'url("'+path(data.background_path)+'")':'none');
    const banner=q('.profile-banner');head.prepend(banner);
    if(self){
      const photo=q('.account-avatar img'),prefs=s.hooks.localProfile?.();
      banner.classList.toggle('pv-filtered',!!(prefs?.bannerBlur||prefs?.bannerDim));
      if(photo&&data.avatar_path&&prefs?.photoSource==='local')photo.src=path(data.avatar_path);
      if(data.banner_path&&prefs?.banner)banner.style.setProperty('--profile-art','url("'+path(data.banner_path)+'")');
    }
    const name=self?q('.profile-name'):q('#rm-identity'),left=node(head,'div','pv-left'),right=node(head,'div','pv-right');
    banner.after(left,right);left.append(name);
    const plate=node(left,'span','pv-pill');
    if(self){
      const pen=button(left,'',()=>openLook(pen,page),'pv-name-edit');
      pen.innerHTML=icon('edit');pen.title='Оформление ника и бейджа';
      pen.setAttribute('aria-label',pen.title);
    }
    if(self)right.append(q('.account-avatar'));else placeFace(right);
    page.refreshPlate=(value,id=self?window.meowStore.data.plateColor:data.plateColor,style=self?window.meowStore.data.plateStyle:data.plateStyle)=>drawPlate(plate,value,id,style,self);
    page.refreshPlate(self?window.mwAccount.user?.nameplate:data.nameplate);
    const login=self?window.mwAccount.user?.login:data.handle;
    if(login)node(left,'div','pv-login','@'+login).onclick=async()=>app().toast((await app().api.copyText('@'+login))?.ok?'Скопировано':'Не удалось скопировать');
    const counts=node(left,'div','pv-counts');
    const seconds=self?window.mwAccount.totalSeconds():data.listeningSeconds;
    const elapsed=s.hooks.profileTime(seconds);
    const totals=[elapsed,self?s.hooks.profileFriendCount?.()??0:data.counts?.[0],self?s.hooks.visibleTracks(s.likes).length:data.counts?.[2]];
    ['Прослушано','Друзья','Лайки'].forEach((label,i)=>{
      const b=button(counts,'',()=>{
        if(i===0){
          const d=drawer(b,'Статистика','pv-stats');if(!d)return;
          if(self)s.hooks.profileStatistics(d);
          else node(d,'p','',Number.isFinite(seconds)?'Всего прослушано · '+elapsed:'Статистика скрыта');
        }else if(i===1){
          s.hooks.openProfileFriends(b);
        }else{
          const d=drawer(b,'Моя музыка','pv-library');if(!d)return;
          const tabs=node(d,'div','pv-library-switch');
          const likes=button(tabs,'Лайки',()=>select(false));
          const playlists=button(tabs,'Плейлисты',()=>select(true));
          if(!self){
            d.append(remote);remote.hidden=false;
            d.restoreSettings=()=>{if(root.isConnected&&body.isConnected){remote.hidden=true;body.append(remote)}};
          }
          function select(collection){
            likes.setAttribute('aria-pressed',String(!collection));
            playlists.setAttribute('aria-pressed',String(collection));
            if(!self)return opts.read(collection?1:0);
            d.querySelector('.pv-sheet')?.remove();
            d.querySelector(':scope > .pv-button')?.remove();
            const grid=node(d,'div','pv-sheet pv-list');
            const rows=collection?s.playlists:s.hooks.visibleTracks(s.likes);
            let index=0;
            function next(){
              for(const t of rows.slice(index,index+40)){
                const tile=button(grid,'',()=>play({...target(t,collection?'playlist':'track'),track:t}),'pv-tile');
                cover(tile,t.cover);const info=node(tile,'span','');s.hooks.paintCsr?.(node(info,'b','',t.title||t.name),t);node(info,'small','',t.artist||'');
              }
              index+=40;more.hidden=index>=rows.length;
            }
            const more=button(d,'Ещё',next);next();
            if(!rows.length)node(grid,'p','','Здесь пока нет музыки');
          }
          select(false);
        }
      },'pv-stat');
      b.disabled=!self&&(i===1||i===2&&!opts.member.music);
      const number=node(b,'strong','',totals[i]??'—');
      if(!i&&self)number.dataset.hours='';
      if(i===1&&self)number.dataset.profileFriends='';
      node(b,'small','',label);
    });
    const store=window.meowStore;
    const owned=self?store.allBadges().filter(b=>store.owns('badge',b.id)):[];
    const done=store.cat.achievements.filter(a=>self?store.completed(a.id):data.completed?.includes(String(a.id))).length;
    const badgeTotal=self?owned.length:data.badgeCount??opts.member.awards?.length??'—';
    for(const [label,total,isAwards] of [['Награды',badgeTotal,true],['Достижения',done,false]]){
      const trigger=button(counts,'',()=>{
        const d=drawer(trigger,label,isAwards&&!self?'pv-library':'pv-rewards');
        if(!d)return;
        if(isAwards&&!self){
          d.append(remote);remote.hidden=false;opts.read(4);
          d.restoreSettings=()=>{remote.hidden=true;body.append(remote)};
          return;
        }
        const list=node(d,'section','pv-rewards-scroll');
        if(isAwards)badgesPreview(list,owned);
        else achievements(list,self,data);
      },'pv-stat');
      node(trigger,'strong','',total);node(trigger,'small','',label);
    }
    if(data.thought_bubble)node(node(right,'span','pv-note'),'span','',data.thought_bubble);
    head.classList.toggle('pv-mono',!!data.bio_monospace);
    const remote=q('.rm-tab-content');
    if(self){
      ownActivity(head);
      glyph(nav,'edit','Оформить профиль',null,q('.profile-edit'));
      const share=q('[data-share]'),qr=share.nextElementSibling;
      glyph(nav,'share','Поделиться профилем',null,share);glyph(nav,'qr','QR-код',null,qr);q('.profile-actions').remove();
    }else{
      for(const [k,label] of [['share','Поделиться профилем'],['qr','QR-код']]){
        const b=glyph(nav,k,label,()=>opts.share(k));b.disabled=!opts.url;if(!opts.url)b.title='Нет публичной ссылки';
      }
      const actions=q('#rm-friend');actions.hidden=true;
      glyph(nav,'more','Действия',()=>{actions.hidden=!actions.hidden;if(!actions.hidden)actions.scrollIntoView({block:'nearest'})});
      const live=node(head,'section','pv-live');
      const bio=node(head,'p','profile-bio',opts.member.status);bio.hidden=!bio.textContent;right.after(bio);
      root.refreshLive=()=>opts.live(live);
      root.refreshLive();
    }
    for(const text of head.querySelectorAll('.profile-bio,.pv-note')){
      const label=text.matches('.pv-note')?'Мысль':'Описание';
      text.title=text.textContent;
      text.tabIndex=0;text.setAttribute('role','button');
      text.onclick=()=>pop(label,d=>{
        const full=node(d,'p','',text.textContent);
        full.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
      });
      text.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();text.click()}};
    }
    const bar=document.querySelector('.main .titlebar');
    for(const action of nav.children){
      action.classList.remove('small-button','primary');
      action.classList.add('route');
    }
    bar.querySelectorAll('.pv-nav,.profile-edit').forEach(n=>n.remove());
    const edit=nav.querySelector('.profile-edit');
    if(edit)bar.querySelector('#go-forward').after(edit);
    bar.querySelector('.window-controls').before(nav);
    const strip=node(head,'div','pv-strip');
    function refresh(){
      strip.replaceChildren();
      for(const v of (self?look:data).highlights||[]){
        const b=button(strip,'',()=>pop(v.title,d=>{
          d.classList.add('pv-collection','pv-listen');highlightArt(d,v,self);
          const ids=trackIds(v);
          const listen=button(d,ids.length>1?'Слушать все · '+ids.length:'Слушать',()=>{d.close();play(v)},'pv-button pv-primary');
          if(ids.length>1){
            const list=node(d,'div','pv-selection','Загружаем треки…');
            listen.disabled=true;
            resolveSelection(v).then(tracks=>{
              if(!d.isConnected)return;
              list.replaceChildren();
              listen.disabled=!tracks.length;
              if(!tracks.length){list.textContent='Треки недоступны';return}
              const start=t=>{d.close();play({...v,resolved:tracks,start:t})};
              listen.onclick=()=>start(tracks[0]);
              tracks.forEach((t,index)=>button(list,(index+1)+'. '+[t.title,t.artist].filter(Boolean).join(' · '),()=>start(t)));
              if(tracks.length<ids.length)node(list,'small','','Недоступно · '+(ids.length-tracks.length));
            }).catch(()=>{list.textContent='Не удалось загрузить треки'});
          }
        }),'pv-highlight');
        highlightArt(b,v,self);b.title=v.title;node(b,'small','',v.title);
      }
    }
    refresh();
    petPreview(right,self?petLook():data.pet,self);
    if(!self)remote.hidden=true;
  }
  return {mount,load,editor,publicData,play,liveCard};
})();
