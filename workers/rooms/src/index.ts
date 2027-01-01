import {Friends,type Place} from './friends';
import scene from '../../../web/rewards/scene.mjs';
import three from '../../../web/assets/vinyl/three.mjs';
import cat from '../../../web/plus/cat.mjs';
import wardrobe from '../../../web/plus/wardrobe.mjs';
import world from '../../../web/plus/world.mjs';
import geometry from '../../../web/plus/cat.bin';
import parts from '../../../web/plus/cat.json';
const assets=new Map<string,[string|ArrayBuffer,string]>([
  ['/rewards/scene.mjs',[scene,'text/javascript']],['/assets/vinyl/three.mjs',[three,'text/javascript']],
  ['/plus/wardrobe.mjs',[wardrobe,'text/javascript']],
  ['/plus/cat.mjs',[cat,'text/javascript']],['/plus/world.mjs',[world,'text/javascript']],
  ['/plus/cat.bin',[geometry,'application/octet-stream']],['/plus/cat.json',[JSON.stringify(parts),'application/json']]
]);
import {snapshot,reply,page} from './profile';
import { DurableObject } from "cloudflare:workers";

import {telegram} from './telegram';
import {account,authorize,rights,medals,type Env,type Rights} from './account';
function verified(m:any,r:Rights){
 const badge=medals(r).find(x=>x.name===m.badge)?.name||'';
 const featured=Array.isArray(m.view?.featured)?[...new Set(m.view.featured.filter((id:unknown)=>typeof id==='string'&&r.badges.includes(id)))].slice(0,5):undefined;
 return {...m,view:{...m.view,handle:r.handle,nameplate:r.nameplate,plateColor:r.plateColor,plateStyle:r.plateStyle,featured,badgeCount:medals(r).length},badge,club:r.club,mark:'',awards:medals(r)};
}
type Creator = {id:string;nick:string;avatar:number;photo?:string;font?:string;gradient?:string;effect?:string;linked?:boolean};
type Card = Pick<State,'source'|'trackId'|'hostId'|'isPlaying'> & {
  capacity?:number;creator?:Creator;code:string;name:string;time:number;members:{id:string;nick:string;avatar:number}[];
};
function label(value:unknown,max:number) {
  if(typeof value!=="string" || /:\/\/|oauth |bearer |y0_/i.test(value)) return "";
  return value.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,"").trim().slice(0,max);
}
function image(value:unknown,limit:number) {
  return typeof value==="string" && value.length<=limit &&
    /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : "";
}
function biography(v:unknown){
  if(typeof v!=='string'||!label(v,160))return '';
  return v.replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,160);
}
function publicPet(p:any) {
  if(!p||typeof p!=='object')return undefined;
  const item=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(v)?v:'';
  return {name:label(p.name,24),fur:item(p.fur),ride:item(p.ride),scene:item(p.scene),
    air:item(p.air),glass:p.glass===true,winter:p.winter===true,
    wear:{head:item(p.wear?.head),face:item(p.wear?.face),neck:item(p.wear?.neck),back:item(p.wear?.back)}};
}
function publicView(v:any,music:boolean) {
  const highlights=music&&Array.isArray(v?.highlights)?v.highlights.slice(0,8).filter((h:any)=>
    typeof h?.target_id==="string"&&(h.target_type==="playlist"?/^[0-9]{1,20}:[0-9]{1,20}$/.test(h.target_id):
    h.target_type==="track"&&/^(?:[0-9]{1,20}|au_[a-zA-Z0-9_-]{1,63}|sp_[a-zA-Z0-9]{22})$/.test(h.target_id)))
    .map((h:any)=>({title:label(h.title,36),target_type:h.target_type,target_id:h.target_id,
      track_ids:h.target_type==='track'&&Array.isArray(h.track_ids)?[...new Set([h.target_id,...h.track_ids.slice(0,100).filter((id:unknown)=>
        typeof id==='string'&&/^(?:[0-9]{1,20}|au_[a-zA-Z0-9_-]{1,63}|sp_[a-zA-Z0-9]{22})$/.test(id))])].slice(0,100):undefined})):[];
  // Public display only. Unlocks and medals are always checked separately.
  const completed=Array.isArray(v?.completed)?v.completed.slice(0,160).filter((id:unknown)=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(id)):undefined;
  const listeningSeconds=Number.isSafeInteger(v?.listeningSeconds)&&v.listeningSeconds>=0&&v.listeningSeconds<=3155760000?v.listeningSeconds:undefined;
  return {plateStyle:Object.fromEntries(['icon','background','font','effect'].map(k=>[k,label(v?.plateStyle?.[k],48)])),plateColor:label(v?.plateColor,40),featured:v?.featured,badgeCount:v?.badgeCount,pet:publicPet(v?.pet),completed,listeningSeconds,handle:label(v?.handle,32),nameplate:label(v?.nameplate,24),thought_bubble:label(v?.thought_bubble,60),
    bio_monospace:v?.bio_monospace===true,glow_color:typeof v?.glow_color==='string'&&/^#[a-f0-9]{6}$/i.test(v.glow_color)?v.glow_color:'',
    link:typeof v?.link==='string'&&/^[a-f0-9-]{36}$/.test(v.link)?v.link:'',
    counts:music&&Array.isArray(v?.counts)?v.counts.slice(0,3).map((n:any)=>Number.isSafeInteger(n)&&n>=0?n:null):[],highlights};
}
function profile(m:any) {
  const key=(value:unknown)=>typeof value==="string" && /^[a-zA-Z0-9_-]{1,48}$/.test(value)?value:"";
  const num=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:0;
  if(m.closed===true)return {closed:true,nick:label(m.nick,64)||"Слушатель",avatar:0};
  return {closed:false,view:publicView(m.view,m.music===true),music:m.music===true,font:key(m.font),gradient:key(m.gradient),effect:key(m.effect),badge:label(m.badge,40),
    linked:m.linked===true,plus:m.plus===true,club:m.club===true,
    nick:label(m.nick,64)||"Слушатель",avatar:num(m.avatar)%8,status:biography(m.status),
    stats:m.stats ? {seconds:num(m.stats.seconds),tracks:num(m.stats.tracks),created:num(m.stats.created),
      since:Math.min(Date.now(),num(m.stats.since))}:null};
}
type State = {
  source: "yandex" | "audius" | "spotify";
  trackId: string;
  positionMs: number;
  isPlaying: boolean;
  speed: number;
  updatedAt: number;
  version: number;
  hostId: string;
  hostOnlyControl: boolean;
  participantsCount: number;
};
function empty(): State {
  return { source:"yandex", trackId:"", positionMs:0, speed:1, isPlaying:false,
    updatedAt:Date.now(), version:0, hostId:"", hostOnlyControl:true, participantsCount:0 };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if(url.pathname==='/tg/webhook')return telegram(request,env).catch(()=>new Response(null,{status:503}));
    if(url.pathname.startsWith('/media/')||url.pathname.startsWith('/account/')||url.pathname.startsWith('/auth/'))return account(request,env).catch(()=>Response.json({ok:false,error:'SERVER'},{status:503}));
    const signed=async(socket:boolean)=>{
      const a=await authorize(request,env,true);
      if(a instanceof Response)return a;
      const clean=new Request(request);
      clean.headers.delete('X-Account-Ticket');
      clean.headers.set('X-MW-Id',a.id);
      clean.headers.set('X-MW-Session',a.session);
      clean.headers.set('X-MW-Expires',String(a.expires));
      if(socket)clean.headers.set('Sec-WebSocket-Protocol','meowwave');
      return clean;
    };
    if(url.pathname==="/invite" && request.method==="GET") return new Response(
      '<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width"><title>Комнаты meoWWave</title><body style="font:18px system-ui;background:#17171d;color:white;text-align:center;padding:12vh 1em"><h1>meoWWave</h1><p>Приглашение в комнату</p><h2 style="letter-spacing:.2em"></h2><a style="color:inherit" hidden>Открыть в meoWWave</a><script>const code=location.hash.slice(1),link=document.querySelector("a"),valid=/^[A-Z0-9]{6}$/.test(code);document.querySelector("h2").textContent=valid?code:"Неверный код";if(valid){link.href="meowwave://room/"+code;link.hidden=false;link.click()}</script>',
      {headers:{"Content-Type":"text/html; charset=utf-8","Referrer-Policy":"no-referrer"}});
    const asset=assets.get(url.pathname);
    if(request.method==='GET'&&asset)return new Response(asset[0],{headers:{'Content-Type':asset[1],'Cache-Control':'public,max-age=86400'}});
    if(url.pathname==='/profile' && request.method==='GET')return page();
    if(url.pathname.startsWith('/profiles')){
      if(request.method==='OPTIONS')return reply(null);
      const create=request.method==='POST' && url.pathname==='/profiles';
      const id=create?crypto.randomUUID():/^\/profiles\/([a-f0-9-]{36})$/.exec(url.pathname)?.[1];
      if(!id || (!create && !['GET','DELETE','PUT'].includes(request.method)))return reply(null,404);
      const auth=request.method==='GET'?request:await signed(false);
      if(auth instanceof Response)return reply(await auth.json(),auth.status);
      const result=await env.ROOMS.get(env.ROOMS.idFromName('profile:'+id)).fetch(auth);
      return create&&result.ok?reply({...await result.json<object>(),id}):result;
    }
    const lobby=url.pathname==="/lobby",friends=url.pathname==="/friends";
    const match = /^\/(?:ws|create|join|public)\/([A-Z0-9]{6})$/.exec(url.pathname);
    const customSize=url.pathname.startsWith('/create/') && /^\?capacity=([2-9]|[12][0-9]|3[0-2])$/.test(url.search);
    if ((!match && !lobby && !friends) || (url.search && !customSize) || request.method !== "GET") return new Response(null,{status:404});
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("WebSocket required",{status:426});
    const auth=await signed(true);
    if(auth instanceof Response)return auth;
    return env.ROOMS.get(env.ROOMS.idFromName(friends?"!friends":lobby?"!lobby":match![1])).fetch(auth);
  }
} satisfies ExportedHandler<Env>;

function valid(m: Record<string,unknown>) {
  return Object.keys(m).every(k=>["type","source","trackId","positionMs","speed","isPlaying","hostOnlyControl"].includes(k))
    && typeof m.trackId === "string"
    && (m.trackId==="" ? m.source==="yandex" && m.isPlaying===false && m.positionMs===0 && typeof m.hostOnlyControl==="boolean" : m.source === "yandex" ? /^[0-9]{1,20}$/.test(m.trackId)
      : m.source === "spotify" ? /^sp_[A-Za-z0-9]{22}$/.test(m.trackId)
      : m.source === "audius" && /^au_[a-zA-Z0-9_-]{1,63}$/.test(m.trackId))
    && typeof m.positionMs === "number" && m.positionMs >= 0 && m.positionMs <= 86400000
    && typeof m.speed === "number" && m.speed >= .25 && m.speed <= 3
    && typeof m.isPlaying === "boolean"
    && (m.hostOnlyControl === undefined || typeof m.hostOnlyControl === "boolean");
}
export class RoomDO extends DurableObject<Env> {
  // A reserved object in the same SQLite namespace holds public summaries only.
  private get capacity(){return this.meta.capacity ?? 32}
  private meta: {capacity?:number;code:string;name:string;listed:boolean;party?:string;creator?:Creator} = {code:"",name:"",listed:false};
  private directory?:Friends;
  private friends(){return this.directory??=new Friends(this.ctx,label,image,this.env.DB)}
  async friendPlace(ticket:string,place:Place,leave=false){
    if(!this.ctx.id.equals(this.env.ROOMS.idFromName('!friends')))return '';
    return this.friends().place(ticket,place,leave);
  }
  private async bindFriend(ws:WebSocket,ticket:string,leave=false){
    const peers=this.peers();
    const place={peer:this.id(ws),code:this.meta.code,name:this.meta.name,listed:this.meta.listed,full:peers.length>=this.capacity};
    const hub=this.env.ROOMS.get(this.env.ROOMS.idFromName('!friends'));
    const friendId=await hub.friendPlace(ticket,place,leave).catch(()=>'');
    if(!leave&&friendId&&ws.readyState===1)ws.serializeAttachment({...ws.deserializeAttachment(),ticket,friendId});
  }
  private async refreshPlaces(){
    await Promise.all(this.peers().map(ws=>{
      const ticket=ws.deserializeAttachment()?.ticket;
      return ticket?this.bindFriend(ws,ticket):undefined;
    }));
  }
  private photos = new Map<string,{photo:string;mark:string;thumb:string}>();
  private members(peers:WebSocket[]) {
    return peers.map(ws=>{
      const {profile,friendId}=ws.deserializeAttachment() ?? {};
      return {id:this.id(ws),friendId:profile?.closed?undefined:friendId,...profile,...this.photos.get(this.id(ws))};
    });
  }
  private async list() {
    const rows=await this.ctx.storage.list<Card>({prefix:"public:"});
    const active:Card[]=[], stale:string[]=[];
    const cutoff=Date.now()-110000;
    for (const [k,v] of rows) {
      if (v.time<cutoff) stale.push(k);
      else active.push(v);
    }
    for(let i=0;i<stale.length;i+=128)await this.ctx.storage.delete(stale.slice(i,i+128));
    return active;
  }
  async alarm() {
    const snap=await this.ctx.storage.get<{until:number}>("snapshot");
    if(snap){if(snap.until && snap.until<=Date.now())await this.ctx.storage.deleteAll();return}
    await this.ctx.blockConcurrencyWhile(async()=>{
      const rooms=await this.list();
      if (rooms.length) await this.ctx.storage.setAlarm(Date.now()+60000);
      for (const ws of this.peers()) this.send(ws,{type:"lobby",rooms});
    });
  }
  async listing(code:string,card:Card|null,heartbeat=false) {
    await this.ctx.blockConcurrencyWhile(async()=>{
      const key="public:"+code;
      if (card) {
        await this.ctx.storage.put(key,card);
        if (!await this.ctx.storage.getAlarm()) await this.ctx.storage.setAlarm(Date.now()+60000);
      } else await this.ctx.storage.delete(key);
      if (heartbeat) return;
      const sockets=this.peers();
      if (sockets.length) {
        const rooms=await this.list();
        for (const ws of sockets) this.send(ws,{type:"lobby",rooms});
      }
    });
  }
  private async announce(peers:WebSocket[],remove=false,heartbeat=false) {
    const {code,name,listed}=this.meta;
    if (!code || (!listed && !remove)) return;
    const {source,trackId,hostId,isPlaying}=this.state;
    const members=this.members(peers).map(({id,nick,avatar,thumb,font,gradient,effect,linked})=>({id,nick,avatar,photo:thumb,font,gradient,effect,linked}));
    const lobby=this.env.ROOMS.get(this.env.ROOMS.idFromName("!lobby"));
    try {
      await lobby.listing(code,listed && members.length ?
        {code,name,capacity:this.capacity,creator:members.find(p=>p.id===hostId),source,trackId,hostId,isPlaying,members,time:Date.now()} : null,heartbeat);
    } catch { /* The next heartbeat repairs a missed directory update. */ }
  }
  private presence(peers:WebSocket[]) {
    const members=this.members(peers);
    for(const ws of peers) if(ws.deserializeAttachment()?.social)
      this.send(ws,{type:"presence",capacity:this.capacity,party:this.meta.party,code:this.meta.code,name:this.meta.name,listed:this.meta.listed,members});
  }
  private lastHeartbeat=0;
  private state = empty();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx,env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping","pong"));
    ctx.blockConcurrencyWhile(async () => {
      for (const [k,pic] of await ctx.storage.list<{photo:string;mark:string;thumb:string}>({prefix:"pic:"})) {
        const id=k.slice(4);
        if (ctx.getWebSockets(id).length) this.photos.set(id,pic);
        else await ctx.storage.delete(k);
      }
      this.meta=await ctx.storage.get<typeof this.meta>("meta") ?? this.meta;
      if(this.meta.code&&!this.meta.party){
        this.meta.party=crypto.randomUUID();
        await ctx.storage.put("meta",this.meta);
      }
      this.state = await ctx.storage.get<State>("state") ?? empty();
    });
  }
  private peers(except?: WebSocket) {
    return this.ctx.getWebSockets().filter(s=>s!==except && s.readyState===1);
  }
  private id(ws:WebSocket):string { return ws.deserializeAttachment()?.tag||this.ctx.getTags(ws)[0]; }
  private send(ws:WebSocket, packet:object) {
    try { ws.send(JSON.stringify(packet)); } catch { /* close/error reconciles membership */ }
  }
  private async commit(peers:WebSocket[], command?:Partial<State>, newcomer?:WebSocket) {
    const prev = this.state;
    const now = Date.now();
    const hostId = peers.some(s=>this.id(s)===prev.hostId) ? prev.hostId : peers.length ? this.id(peers[0]) : "";
    const positionMs = prev.positionMs + (prev.isPlaying ? Math.max(0,now-prev.updatedAt)*prev.speed : 0);
    const state = this.state = { ...prev, positionMs, ...command, hostId, participantsCount:peers.length,
      updatedAt:now, version:prev.version+1 };
    if (peers.length) await this.ctx.storage.put("state",state);
    else await this.ctx.storage.delete("state");
    if(peers.length!==prev.participantsCount && Math.max(peers.length,prev.participantsCount)>=this.capacity)await this.refreshPlaces();
    if (newcomer) this.send(newcomer,{type:"welcome",peerId:this.id(newcomer),serverTime:Date.now(),state});
    for (const ws of peers) this.send(ws,{type:"state",serverTime:Date.now(),state});
    if (newcomer || peers.length!==prev.participantsCount || hostId!==prev.hostId) this.presence(peers);
    if (!command || state.trackId!==prev.trackId || state.isPlaying!==prev.isPlaying) await this.announce(peers);
    if (!peers.length) await this.ctx.storage.delete("meta");
  }
  private record(packet:any){
    // 32 messages per JSON row. Keep four rows, including the open batch.
    const sql=this.ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS chat_batches (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
    const recent=sql.exec<{id:number;body:string}>('SELECT * FROM chat_batches ORDER BY id DESC LIMIT 4').toArray();
    if(packet.type==='chat-delete'){
      for(const row of recent){
        const list=JSON.parse(row.body),left=list.filter((v:any)=>v.id!==packet.id);
        if(list.length!==left.length)sql.exec('UPDATE chat_batches SET body=? WHERE id=?',JSON.stringify(left),row.id);
      }
    }else{
      const list=recent.length?JSON.parse(recent[0].body):[];
      if(list.length<32&&recent.length)sql.exec('UPDATE chat_batches SET body=? WHERE id=?',JSON.stringify([...list,packet]),recent[0].id);
      else{
        sql.exec('INSERT INTO chat_batches(body) VALUES(?)',JSON.stringify([packet]));
        if(recent.length===4)sql.exec('DELETE FROM chat_batches WHERE id<=?',recent[3].id);
      }
    }
  }
  async syncUser(uid:string){
    const peers=this.ctx.getWebSockets('u:'+uid);
    if(!peers.length)return;
    const db=this.env.DB;
    const user=await db.prepare('SELECT banned_until,reason,banned_by FROM users WHERE id=?').bind(uid).first<any>();
    const valid=await db.prepare("SELECT token_hash FROM sessions WHERE user_id=? AND kind='session' AND expires>?").bind(uid,Date.now()).all<{token_hash:string}>();
    const r=await rights(db,uid);
    for(const ws of peers){
      const a=ws.deserializeAttachment()||{};
      if(!user||user.banned_until>Date.now()||!valid.results.some(x=>x.token_hash===a.session)){
        this.send(ws,{type:'account-block',userId:uid,reason:user?.reason,bannedBy:user?.banned_by,banned_until:user?.banned_until});
        ws.close(4003,'Session ended');
      }else{
        if(a.profile){const {view,...safe}=profile(verified(a.profile,r));a.profile=safe}
        ws.serializeAttachment(a);
        this.send(ws,{type:'account-refresh'});
      }
    }
    if(this.meta.code)this.presence(this.peers());
  }
  async fetch(request:Request) {
    const uid=request.headers.get('X-MW-Id')||'',session=request.headers.get('X-MW-Session')||'',expires=Number(request.headers.get('X-MW-Expires'));
    if(new URL(request.url).pathname.startsWith('/profiles')){
      const owner=request.method==='GET'?await this.ctx.storage.get<string>('owner'):uid;
      const r=owner?await rights(this.env.DB,owner):{handle:'',nameplate:'',plateColor:'',plateStyle:{icon:'',background:'',font:'',effect:''},club:false,clubUntil:null,badges:[],items:[],role:'user'};
      const res=await snapshot(request,this.ctx.storage,raw=>{
      const m=verified(raw,r);
      const {nick,plus,club,badge,font,effect,gradient,stats}=profile({...m,closed:false});
      const columns=(source:unknown[][],pattern:RegExp)=>m.lists.slice(0,4).map((rows:unknown,i:number)=>
        Array.isArray(rows)&&Array.isArray(source?.[i])?source[i].slice(0,rows.length).map(v=>
          typeof v==='string'&&pattern.test(v)&&!v.includes('..')?v:''):[]);
      const ids=columns(m.ids,/^(?:[0-9]{1,20}(?::[0-9]{1,20})?|au_[a-zA-Z0-9_-]{1,63}|sp_[a-zA-Z0-9]{22})$/);
      const covers=columns(m.covers,/^[a-z0-9._/-]{1,240}$/i);
      const colors=Array.isArray(m.colors)?m.colors.filter((x:unknown)=>typeof x==='string'&&/^#[a-f0-9]{6}$/i.test(x)).slice(0,8):[];
      const awards=Array.isArray(m.awards)?m.awards.slice(0,160).filter((b:any)=>typeof b?.name==='string' && typeof b.model==='string' && /^[a-z0-9_-]{1,48}$/i.test(b.model) && /^#[0-9a-f]{6}$/i.test(b.color)).map((b:any)=>({name:label(b.name,64),model:b.model,color:String(b.color)})):[];
      return {view:publicView(m.view,Array.isArray(m.lists?.[0])),ids,covers,font,effect,gradient,stats,nick,plus,club,badge,colors,awards,bio:biography(m.bio),mark:image(m.mark,3500),photo:image(m.photo,11000),banner:image(m.banner,90000),
        lists:m.lists.slice(0,5).map((rows:unknown)=>Array.isArray(rows)?rows.map(v=>label(v,240)||'Без названия'):null)};
      });
      if(res.ok&&request.method==='GET'){
        const data=verified(await res.json(),r);
        if(data.lists)data.lists[4]=data.awards.map((x:{name:string})=>x.name);
        return reply(data);
      }
      if(res.ok&&['POST','PUT'].includes(request.method))await this.ctx.storage.put('owner',uid);
      return res;
    }
    const [,mode,code]=new URL(request.url).pathname.split("/");
    const [client,server] = Object.values(new WebSocketPair());
    const peerId = crypto.randomUUID();
    const room=mode==='friends'?'!friends':mode==='lobby'?'!lobby':code;
    const accept=async(tag:string,initial:object={})=>{
      const inserted=await this.env.DB.prepare("INSERT INTO connections SELECT ?,?,?,?,? FROM sessions WHERE token_hash=? AND user_id=? AND kind='session' AND expires>?").bind(peerId,uid,room,session,expires,session,uid,Date.now()).run();
      server.serializeAttachment({...initial,uid,session,expires,peerId,tag});
      this.ctx.acceptWebSocket(server,[tag,'u:'+uid]);
      if(!inserted.meta.changes){server.close(4003,'Expired');return false}
      return true;
    };
    await this.ctx.blockConcurrencyWhile(async()=>{
      if(mode==='friends'){
        await accept('directory');return;
      }
      if (mode==="lobby") {
        if(!await accept('lobby'))return;
        this.send(server,{type:"lobby",rooms:await this.list()});
        return;
      }
      const count=this.peers().length;
      if(mode==='public'&&count&&!this.meta.listed){
        this.ctx.acceptWebSocket(server,['reject']);
        this.send(server,{type:'error',code:'CLOSED'});
        server.close(4004,'Private');return;
      }
      if (((mode==="join"||mode==="public") && !count) || (mode==="create" && count) || count>=this.capacity) {
        this.ctx.acceptWebSocket(server,["reject"]);
        this.send(server,{type:"error",code:count?"BUSY":"NOT_FOUND"});
        server.close(4004,"Unavailable");return;
      }
      if (!count) {
        this.state=empty();
        this.meta={code,capacity:mode==='create'?Number(new URL(request.url).searchParams.get('capacity')||32):32,party:crypto.randomUUID(),name:"Комната "+code,listed:false,creator:{id:peerId,nick:"Слушатель",avatar:0}};
        await this.ctx.storage.put("meta",this.meta);
      }
      if(!await accept(peerId,{profile:profile({}),social:mode!=="ws"}))return;
      const sql=this.ctx.storage.sql;
      sql.exec('CREATE TABLE IF NOT EXISTS chat_batches (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
      if(!count)sql.exec('DELETE FROM chat_batches');
      await this.commit(this.peers(),undefined,server);
      for(const row of sql.exec<{body:string}>('SELECT body FROM chat_batches ORDER BY id'))for(const msg of JSON.parse(row.body))this.send(server,msg);
    });
    return new Response(null,{status:101,webSocket:client,headers:{"Sec-WebSocket-Protocol":"meowwave"}});
  }
  async webSocketMessage(ws:WebSocket,data:string|ArrayBuffer) {
    const error = (code:string)=>this.send(ws,{type:"error",code});
    if (typeof data!=="string" || data.length>96000) return error("INVALID");
    const identity=ws.deserializeAttachment();
    if(!identity?.uid||identity.expires<=Date.now())return ws.close(4003,"Expired");
    let m:any;
    try { m=JSON.parse(data); } catch { return error("INVALID"); }
    if(this.id(ws)==='directory'){
      if(!m||data.length>(m.type==='migrate'?22000:m.type==='friend-card'?95000:2800))return error('INVALID');
      if(m.type==='login'||m.type==='info')m.club=(await rights(this.env.DB,identity.uid)).club;
      else if(m.type==='friend-card'){
        const safe=verified(m,await rights(this.env.DB,identity.uid));
        m={type:'friend-card',card:{...profile(safe),awards:safe.awards,photo:image(m.photo,11000),banner:image(m.banner,90000)}};
      }else m.club=false;
      return this.ctx.blockConcurrencyWhile(()=>this.friends().message(ws,m));
    }
    if (m?.type==="profile" && data.length>23000)return error("INVALID");
    if (m?.type!=="profile" && m?.type!=="section" && m?.type!=='friends' && data.length>512) return error("INVALID");
    if (m?.type==="ping" && Number.isSafeInteger(m.t0)) {
      this.send(ws,{type:"pong",t0:m.t0,serverTime:Date.now()});
      if (this.meta.listed && this.id(ws)===this.state.hostId && Date.now()-this.lastHeartbeat>24000) {
        this.lastHeartbeat=Date.now();
        await this.ctx.blockConcurrencyWhile(()=>this.announce(this.peers(),false,true));
      }
      return;
    }
    if (["lobby","reject"].includes(this.id(ws))) return error("INVALID");
    const attachment=ws.deserializeAttachment() ?? {};
    const now=Date.now();
    const burst=now-(attachment.start||0)<1000 ? (attachment.burst||0)+1 : 1;
    if (burst>12) return error("RATE_LIMIT");
    ws.serializeAttachment({...attachment,start:burst===1?now:attachment.start,burst});
    if(m?.type==='bind'&&typeof m.ticket==='string'&&/^[a-f0-9-]{36}$/.test(m.ticket)){
      await this.ctx.blockConcurrencyWhile(async()=>{
        await this.bindFriend(ws,m.ticket);
        this.presence(this.peers());
      });return;
    }
    if(m?.type==='read' || m?.type==='section'){
      const dest=this.ctx.getWebSockets(String(m.to)).find(p=>p.readyState===1);
      const target=dest?.deserializeAttachment();
      if(!dest||!target?.social||!attachment.social||!Number.isInteger(m.index)||m.index<0||m.index>5||
          !Number.isSafeInteger(m.offset)||m.offset<0||m.offset>1000000)return;
      if(m.type==='section'&&m.index>=4){
        const names=medals(await rights(this.env.DB,identity.uid)).map(x=>x.name);
        m.medals=names;m.rows=names.slice(m.offset,m.offset+100);m.more=names.length>m.offset+100;
      }
      const owner=m.type==='read'?target.profile:attachment.profile;
      if(owner?.closed || (m.index<4&&!owner?.music))return;
      const base={type:m.type,from:this.id(ws),index:m.index,offset:m.offset};
      if(m.type==='read')this.send(dest,base);
      else if(m.index===5)this.send(dest,{...base,banner:image(m.banner,90000),medals:Array.isArray(m.medals)?m.medals.slice(0,6).map((v:unknown)=>label(v,64)):[]});
      else if(Array.isArray(m.rows)){
        const covers=m.index<4&&Array.isArray(m.covers)?m.covers.slice(0,100).map((v:unknown)=>
          typeof v==='string'&&/^[a-z0-9._/-]{1,240}$/i.test(v)&&!v.includes('..')?v:''):undefined;
        const ids=m.index<4&&Array.isArray(m.ids)?m.ids.slice(0,100).map((v:unknown)=>
          typeof v==='string'&&/^(?:[0-9]{1,20}(?::[0-9]{1,20})?|au_[a-zA-Z0-9_-]{1,63}|sp_[a-zA-Z0-9]{22})$/.test(v)?v:''):undefined;
        // Keep artwork and actions aligned when an unsafe title is redacted.
        this.send(dest,{...base,covers,ids,rows:m.rows.slice(0,100).map((v:unknown)=>label(v,240)||'Без названия'),more:m.more===true});
      }
      return;
    }
    const from=this.id(ws);
    if(m?.type==='chat' || m?.type==='chat-delete'){
      if(!attachment.social)return error("INVALID");
      let packet;
      if(m.type==='chat'){
        const text=label(m.text,240);
        if(!text)return error("INVALID");
        const seq=(attachment.chatSeq||0)+1;
        ws.serializeAttachment({...ws.deserializeAttachment(),chatSeq:seq});
        packet={type:"chat",id:from+":"+seq,from,nick:attachment.profile.nick,text,at:now};
      }else{
        const seq=Number(String(m.id).split(':')[1]);
        if(!Number.isSafeInteger(seq)||seq<1||seq>(attachment.chatSeq||0)||m.id!==from+":"+seq)return error('NOT_AUTHOR');
        packet={type:"chat-delete",id:m.id};
      }
      this.record(packet);
      for(const client of this.peers())if(client.deserializeAttachment()?.social)this.send(client,packet);
      return;
    }
    if(m?.type==='friends' && attachment.social){
      // Pair IDs are only exchanged with the two peers who accepted.
      if(!Array.isArray(m.keys)||m.keys.length>512||!m.keys.every((k:unknown)=>typeof k==='string'&&/^[a-f0-9-]{36}$/.test(k)))return error('INVALID');
      await this.ctx.blockConcurrencyWhile(async()=>{
        const keys=new Set<string>(m.keys);
        if(keys.size)await this.ctx.storage.put('pairs:'+from,[...keys]);
        else await this.ctx.storage.delete('pairs:'+from);
        for(const client of this.peers(ws)){
          const id=this.id(client);
          const other=await this.ctx.storage.get<string[]>('pairs:'+id);
          const key=other?.find(k=>keys.has(k));
          if(key){
            this.send(client,{type:'friend',from,key});
            this.send(ws,{type:'friend',from:id,key});
          }
        }
      });
      return;
    }
    if(m?.type==='friend-cancel'||m?.type==='friend-request'||m?.type==='friend-reply'||m?.type==='friend-remove'){
      const dest=this.peers(ws).find(p=>this.id(p)===m.to);
      const target=dest?.deserializeAttachment();
      if(!dest||!target?.social||!attachment.social)return error('INVALID');
      if(m.type==='friend-cancel'){
        if(!target.pending?.includes(from))return error('INVALID');
        dest.serializeAttachment({...target,pending:target.pending.filter((v:string)=>v!==from)});
        this.send(ws,{type:'friend-cancel',from:m.to});
        this.send(dest,{type:'friend-cancel',from});return;
      }
      if(m.type==='friend-remove'){
        this.send(dest,{type:'friend-remove',from});return;
      }
      if(attachment.profile.closed||target.profile.closed)return error('PRIVATE');
      if(m.type==='friend-request'){
        if(attachment.pending?.includes(m.to))return this.send(ws,{type:'friend-request',from:m.to});
        const pending:string[]=target.pending||[];
        if(pending.includes(from))return;
        if(pending.length>=12)return error('BUSY_REQUESTS');
        dest.serializeAttachment({...target,pending:[...pending,from]});
        this.send(dest,{type:'friend-request',from});
      }else{
        const pending:string[]=attachment.pending||[];
        if(!pending.includes(m.to))return error('INVALID');
        ws.serializeAttachment({...ws.deserializeAttachment(),pending:pending.filter(k=>k!==m.to)});
        const key=m.accept===true?crypto.randomUUID():'';
        this.send(ws,{type:'friend-reply',from:m.to,key});
        this.send(dest,{type:'friend-reply',from,key});
      }
      return;
    }
    if (m?.type==="profile" || m?.type==="configure") {
      await this.ctx.blockConcurrencyWhile(async()=>{
        if (m.type==="configure") {
          if (this.id(ws)!==this.state.hostId) return error("HOST_ONLY");
          if(m.capacity!==undefined){
            if(!Number.isInteger(m.capacity)||m.capacity<2||m.capacity>32||m.capacity<this.peers().length)return error("CAPACITY");
            this.meta.capacity=m.capacity;
          }
          this.meta.name=label(m.name,42)||"Комната "+this.meta.code;
          this.meta.listed=m.listed===true;
          await this.refreshPlaces();
          await this.ctx.storage.put("meta",this.meta);
        } else {
          const id=this.id(ws);
          // Keep the hibernating socket attachment small. Only re-encoded thumbnails go to SQLite.
          m=verified(m,await rights(this.env.DB,identity.uid));
          const {view,...safe}=profile(m);
          const pic=m.closed===true?{photo:"",mark:"",thumb:""}:{view,photo:image(m.photo,11000),mark:image(m.mark,3500),thumb:image(m.thumb,1500)};
          if (view || pic.photo || pic.mark || pic.thumb) {
            if (JSON.stringify(this.photos.get(id))!==JSON.stringify(pic)) {
              await this.ctx.storage.put("pic:"+id,pic);
              this.photos.set(id,pic);
            }
          } else if (this.photos.delete(id)) await this.ctx.storage.delete("pic:"+id);
          ws.serializeAttachment({...ws.deserializeAttachment(),social:true,profile:safe});
          if(id===(this.meta.creator?.id ?? this.state.hostId)){
            const {nick,avatar,font,gradient,effect,linked}=safe;
            const creator={id,nick,avatar,font,gradient,effect,linked,photo:pic.thumb};
            if(JSON.stringify(creator)!==JSON.stringify(this.meta.creator)){
              this.meta.creator=creator;
              await this.ctx.storage.put("meta",this.meta);
            }
          }
        }
        const peers=this.peers();
        this.presence(peers);
        await this.announce(peers,m.type==="configure");
      });
      return;
    }
    if (m?.type!=="command" || !valid(m)) return error("INVALID");
    await this.ctx.blockConcurrencyWhile(async()=>{
      const host = this.id(ws)===this.state.hostId;
      if (!host && (this.state.hostOnlyControl || m.hostOnlyControl!==undefined)) return error("HOST_ONLY");
      if (m.trackId==="" && this.state.trackId) return error("INVALID");
      const {source,trackId,positionMs,isPlaying,speed} = m;
      await this.commit(this.peers(),{source,trackId,positionMs,isPlaying,speed,
        hostOnlyControl:m.hostOnlyControl ?? this.state.hostOnlyControl});
    });
  }
  private leave(ws:WebSocket) {
    const peer=ws.deserializeAttachment()?.peerId;
    if(peer)this.ctx.waitUntil(this.env.DB.prepare('DELETE FROM connections WHERE peer=?').bind(peer).run());
    if(this.id(ws)==='directory')return this.friends().close(ws);
    if (this.ctx.id.equals(this.env.ROOMS.idFromName("!lobby")) || this.id(ws)==="reject") return;
    return this.ctx.blockConcurrencyWhile(async()=>{
      const peers=this.peers(ws);
      const gone=this.id(ws);
      const ticket=ws.deserializeAttachment()?.ticket;
      if(ticket)await this.bindFriend(ws,ticket,true);
      await this.ctx.storage.delete('pairs:'+gone);
      for(const socket of peers){
        const a=socket.deserializeAttachment();
        if(a?.pending?.includes(gone))socket.serializeAttachment({...a,pending:a.pending.filter((k:string)=>k!==gone)});
      }
      for (const id of this.photos.keys()) if (!peers.some(s=>this.id(s)===id)) {
        this.photos.delete(id);
        await this.ctx.storage.delete("pic:"+id);
      }
      if (peers.length!==this.state.participantsCount || this.state.hostId===this.id(ws)) await this.commit(peers);
    });
  }
  webSocketClose(ws:WebSocket) { ws.close(1000); return this.leave(ws); }
  webSocketError(ws:WebSocket) { try { ws.close(1011); } finally { return this.leave(ws); } }
}
