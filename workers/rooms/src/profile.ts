const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST,PUT,GET,DELETE,OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Revoke, X-Account-Ticket','Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
export const reply=(value:unknown,status=200)=>Response.json(value,{status,headers});
export const page=()=>new Response(`<!doctype html><html lang="ru"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>Профиль · meoWWave</title>
<style>body{background:#121219;color:#fff;font:16px system-ui;margin:6vh auto;padding:16px;max-width:760px;overflow-wrap:anywhere}header,details{border-radius:24px;padding:20px;margin:12px 0;background:#24242e}header{text-align:center;background-size:cover;background-position:center}img{border-radius:50%;width:108px}summary{cursor:pointer;font-weight:700}p{color:#ddd}h1{margin:8px}small{color:#bcbccd}button{font:inherit;color:inherit;cursor:pointer;background:#ffffff13;border:none;border-radius:14px;padding:12px;margin:6px 6px 0 0}dialog{border:none;background:#24242e;color:#fff;text-align:center;border-radius:24px;max-width:min(330px,80vw)}dialog::backdrop{background:#0009}canvas{touch-action:none;aspect-ratio:1;width:min(270px,75vw);display:block;margin:auto}
body{margin:0 auto 5vh;padding:0;max-width:940px}
body>b{display:inline-block;margin:18px}header{padding:0 0 16px;margin:12px 0;background:none}
.cover{height:clamp(170px,30vh,330px);background:linear-gradient(130deg,#393850,#202033);background-size:cover;background-position:center;mask-image:linear-gradient(black 68%,transparent)}
.avatar{position:relative;margin:-62px auto 0;border:5px solid #121219;display:grid;place-items:center;width:108px;height:108px;border-radius:50%;background:#24242e;font-size:40px}
nav{display:flex;justify-content:center;gap:4px}nav button{flex:1;background:none;border-radius:0;margin:0;font-weight:650;font-size:clamp(12px,3vw,16px);border-bottom:2px solid #ffffff20}
button[aria-selected=true]{border-color:#ffe48b;color:#ffe48b}
section{padding:14px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:12px}
.grid article,.grid button{font-size:14px;font-weight:600;min-width:0;margin:0}
.grid img{display:block;width:100%;aspect-ratio:1;border-radius:14px;background:#272732;margin-bottom:8px;object-fit:cover}
</style>
<b>meoWWave</b><main>Открываем профиль…</main><script>
const main=document.querySelector('main');
function add(parent,tag,text){const n=document.createElement(tag);n.textContent=text;parent.append(n);return n}
(async()=>{
const id=location.hash.slice(1);
if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id))throw Error();
const link='meowwave://profile/'+id;
const r=await fetch('/profiles/'+id);if(!r.ok)throw Error();
const m=await r.json();main.replaceChildren();
const launch=add(document.body,'a','Открыть в meoWWave');
launch.href=link;
launch.style.cssText='display:inline-block;padding:12px 18px;border-radius:16px;background:#ffe48b;color:#17171d;text-decoration:none;font-weight:650';
main.before(launch);
if(/Windows/i.test(navigator.userAgent)){
 const start=()=>setTimeout(()=>launch.click(),100);
 if(document.readyState==='complete')start();else window.addEventListener('load',start,{once:true});
}
const h=add(main,'header','');
const cover=add(h,'div','');cover.className='cover';
if(m.banner)cover.style.backgroundImage='url('+m.banner+')';
const avatar=add(h,'div',m.photo?'':m.nick.slice(0,1));avatar.className='avatar';
if(m.club)avatar.style.boxShadow='0 0 0 2px #a45cff,0 0 26px #a45cff66';
if(m.photo)add(avatar,'img','').src=m.photo;
const nick=add(h,'h1',m.nick);
if(m.colors.length){nick.style.color=m.colors[0];if(m.colors.length>1){nick.style.backgroundImage='linear-gradient(90deg,'+m.colors.join(',')+')';nick.style.backgroundClip='text';nick.style.color='transparent'}}
if(m.bio)add(h,'p',m.bio);if(m.mark){const mark=add(h,'img','');mark.src=m.mark;mark.style.width='42px'}
add(h,'div',[m.badge,m.plus?'Яндекс Плюс':'',m.club?'Мяу Клуб':''].filter(Boolean).join(' · '));
window.meowFrames={active:true,request:f=>requestAnimationFrame(f),cancel:f=>cancelAnimationFrame(f)};
function medal(b,description){
 const d=add(main,'dialog','');
 add(d,'b',b.name);
 const canvas=add(d,'canvas','');add(d,'p',description);
 let viewer;
 add(d,'button','Закрыть').onclick=()=>d.close();
 d.onclose=()=>{viewer?.destroy();d.remove()};
 d.showModal();
 import('/rewards/scene.mjs?v=glass').then(async scene=>{
   if(!d.open)return;
   viewer=await scene.showAward(canvas,b.model,b.color,matchMedia('(prefers-reduced-motion: reduce)').matches);
   if(!d.open)viewer.destroy();
 }).catch(()=>canvas.remove());
}
const tabs=add(main,'nav',''),panel=add(main,'section','');
const titles=['Любимое','Плейлисты','Альбомы','Артисты','Награды'];
function choice(parent,name,fn){
 const b=add(parent,'button',name);
 b.onclick=()=>{for(const n of parent.children)n.setAttribute('aria-selected',String(n===b));fn()};
 return b;
}
function show(i){
 panel.replaceChildren();
 if(i>0&&i<4){
  const menu=add(panel,'nav','');
  for(let j=1;j<=3;j++)choice(menu,titles[j],()=>show(j)).setAttribute('aria-selected',String(i===j));
 }
 const list=m.lists[i]||[];
 add(panel,'h3',titles[i]+' · '+list.length);
 const grid=add(panel,'div','');grid.className='grid';
 let offset=0;
 const more=add(panel,'button','Ещё');
 more.onclick=()=>{
  const end=Math.min(offset+100,list.length);
  for(;offset<end;offset++){
   const row=list[offset],b=i===4&&m.awards?.find(a=>a.name===row.split(' — ')[0]);
   if(b){add(grid,'button',b.name+' · 3D').onclick=()=>medal(b,row);continue}
   const item=add(grid,'article','');
   if(i!==4){
    const path=m.covers?.[i]?.[offset],img=add(item,'img','');
    img.loading='lazy';img.alt='';
    if(path)img.src='https://avatars.yandex.net/'+(path.startsWith('get-music-')?path:'get-music-content/'+path)+'/200x200';
   }
   add(item,'span',row);
  }
  more.hidden=offset>=list.length;
 };
 more.click();
}
if(m.lists[0])choice(tabs,'Коллекция',()=>show(1));
choice(tabs,'Награды',()=>show(4));
if(m.lists[0])choice(tabs,'Любимое',()=>show(0));
tabs.lastChild.click();
if(m.until)add(main,'small','Снимок профиля доступен до '+new Date(m.until).toLocaleString('ru'));
})().catch(()=>main.textContent='Ссылка недоступна или срок её действия истёк.');
</script></html>`,{headers:{...headers,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https://avatars.yandex.net; connect-src 'self'; frame-ancestors 'none'"}});

export async function snapshot(req:Request,db:DurableObjectStorage,sanitize:(m:any)=>any){
  const key='snapshot';
  type Metadata={secret:string;until:number;count:number};
  const update=req.method==='PUT';
  if(req.method==='POST'||update){
    const reader=req.body?.getReader();
    if(!reader)return reply(null,400);
    let bytes=0,body='';
    const decoder=new TextDecoder();
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      bytes+=value.length;
      if(bytes>1500000){await reader.cancel();return reply(null,413)}
      body+=decoder.decode(value,{stream:true});
    }
    let raw;
    try{raw=JSON.parse(body+decoder.decode())}catch{return reply(null,400)}
    if(!raw?.nick || !Array.isArray(raw.lists))return reply(null,400);
    const data=sanitize(raw);
    const until=update || raw.permanent===true?0:Date.now()+86400000;
    const value=JSON.stringify({...data,until});
    const chunks:string[]=[];
    for(let start=0;start<value.length;){
      let end=start+24000;
      if(value.charCodeAt(end-1)>=0xd800&&value.charCodeAt(end-1)<=0xdbff)end--;
      chunks.push(value.slice(start,end));start=end;
    }
    if(chunks.length>100)return reply(null,413);
    return db.transaction(async tx=>{
      const prev=await tx.get<Metadata>(key);
      if(update && !prev)return reply(null,404);
      if(update && prev?.secret!==req.headers.get('X-Revoke'))return reply(null,403);
      const secret=prev?.secret||crypto.randomUUID();
      if(until)await tx.setAlarm(until);
      else if(prev?.until)await tx.deleteAlarm();
      if(prev && prev.count>chunks.length)await tx.delete(Array.from({length:prev.count-chunks.length},(_,i)=>'chunk'+(i+chunks.length)));
      await tx.put(key,{secret,until,count:chunks.length});
      await tx.put(Object.fromEntries(chunks.map((v,i)=>['chunk'+i,v])));
      return reply({secret,until});
    });
  }
  const meta=await db.get<{secret:string;until:number;count:number}>(key);
  if(!meta||(meta.until&&meta.until<=Date.now()))return reply(null,404);
  if(req.method==='DELETE'){
    if(req.headers.get('X-Revoke')!==meta.secret)return reply(null,403);
    await db.deleteAll();
    return reply(true);
  }
  const parts=await db.get<string>(Array.from({length:meta.count},(_,i)=>'chunk'+i));
  return reply(JSON.parse(Array.from({length:meta.count},(_,i)=>parts.get('chunk'+i)).join('')));
}
