import {gate} from './access';
import type {RoomDO} from './index';
import catalog from './grants.json';
import colors from './plate-colors.json';
import styles from './plate-styles.json';

export function availablePlate(id:unknown, rewards:any, access:{items:string[],club:boolean},kind='gradient'){
 if(typeof id!=='string'||!id)return '';
 const table:Record<string,string>=kind==='gradient'?colors:styles;
 const key=kind+':'+id;
 const rule=table[kind==='gradient'?id:key];
 if(!rule||typeof rule!=='string')return '';
 if(rule==='free'||access.items.includes(key))return id;
 if(rule==='club')return access.club?id:'';
 if(['owner','grant'].includes(rule))return '';
 if(rewards===null)return id; // Previously validated achievement, unlike expiring grants.
 return rewards?.done?.[rule]||Array.isArray(rewards?.legacyRewards)&&rewards.legacyRewards.includes(key)?id:'';
}
function plateStyle(style:any,rewards:any,access:{items:string[],club:boolean}){
 return {icon:availablePlate(style?.icon,rewards,access),background:availablePlate(style?.background,rewards,access),
  font:availablePlate(style?.font,rewards,access,'font'),effect:availablePlate(style?.effect,rewards,access,'effect')};
}
export type Env={MEDIA?:R2Bucket;DB:D1Database;ROOMS:DurableObjectNamespace<RoomDO>;TG_BOT_TOKEN:string;ADMIN_TG_IDS:string;TG_WEBHOOK_SECRET:string;OAUTH_ENC_KEY:string};
const utf=new TextEncoder();
const encode=(buf:ArrayBuffer|Uint8Array)=>btoa(String.fromCharCode(...new Uint8Array(buf)));
const decode=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const random=(n:number)=>crypto.getRandomValues(new Uint8Array(n));
const secret=()=>encode(random(32)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export const digest=async(s:string)=>encode(await crypto.subtle.digest('SHA-256',utf.encode(s)));
export const same=(a:string,b:string)=>{const x=utf.encode(a),y=utf.encode(b);return x.length===y.length&&crypto.subtle.timingSafeEqual(x,y)};
const json=(code:number,data:object)=>Response.json(data,{status:code,headers:{'Cache-Control':'no-store'}});
const fail=(code:number,error:string)=>json(code,{ok:false,error});
export type User={username_changed_at?:number;id:string;login:string;banned_until:number;banned_by:string;reason:string;salt:string;password_hash:string};
async function password(s:string,salt:string){
 const key=await crypto.subtle.importKey('raw',utf.encode(s),'PBKDF2',false,['deriveBits']);
 return encode(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt:decode(salt)},key,256));
}
export async function rights(db:D1Database,id:string){
 const {results}=await db.prepare("SELECT u.login AS username,u.nameplate,(SELECT json_extract(body, '$.rewards.plateColor') FROM account_profiles WHERE user_id=u.id) AS plateColor,(SELECT json_extract(body, '$.rewards.plateStyle') FROM account_profiles WHERE user_id=u.id) AS style,g.kind,g.value,g.expires_at FROM users u LEFT JOIN user_grants g ON g.user_id=u.id AND (g.expires_at IS NULL OR g.expires_at>?2) WHERE u.id=?1").bind(id,Date.now()).all<{username:string,nameplate:string,plateColor:string|null,style:string|null,kind:string,value:string,expires_at:number|null}>();
 const list=(k:string)=>results.filter(x=>x.kind===k).map(x=>x.value);
 const role=list('role')[0]||'user',full=['creator','admin','tester'].includes(role);
 const title=role==='creator'?'Креатор':role==='admin'?'Админ':role==='tester'?'Тестер':'';
 const nameplate=results[0]?.nameplate||title;
 const selected=results[0]?.plateColor||'';
 const plateColor=colors[selected as keyof typeof colors]==='club'&&!full&&!list('club').includes('active')&&!list('item').includes('gradient:'+selected)?'':selected;
 // Only persisted, validated selections are public. Check expiring club access on read.
 const style=JSON.parse(results[0]?.style||'{}');
 const visibleStyle=plateStyle(style,null,
  {items:full?catalog.items:list('item'),club:full||list('club').includes('active')});
 return {plateStyle:visibleStyle,plateColor,handle:results[0]?.username||'',role,nameplate,badges:full?Object.keys(catalog.badges):list('badge'),
  items:full?catalog.items:list('item'),club:full||list('club').includes('active'),
  clubUntil:full?null:results.find(x=>x.kind==='club')?.expires_at??null};
}
export type Rights=Awaited<ReturnType<typeof rights>>;
export function medals(r:Rights){return r.badges.map(id=>catalog.badges[id as keyof typeof catalog.badges]).filter(Boolean)}
function banned(u:User){return u.banned_until>Date.now()?json(403,{ok:false,error:'BANNED',userId:u.id,reason:u.reason,bannedBy:u.banned_by,banned_until:u.banned_until}):null}
export async function notify(env:Env,id:string){
 const rows=await env.DB.prepare('SELECT DISTINCT room FROM connections WHERE user_id=? AND expires>?').bind(id,Date.now()).all<{room:string}>();
 for(const {room} of rows.results)await env.ROOMS.get(env.ROOMS.idFromName(room)).syncUser(id);
}
export async function authorize(req:Request,env:Env,ticket=false){
 const token=ticket?req.headers.get('X-Account-Ticket')||req.headers.get('Sec-WebSocket-Protocol')?.split(',')[1]?.trim():req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
 if(!token||!/^[-_A-Za-z0-9]{43}$/.test(token))return fail(401,'UNAUTHORIZED');
 const hash=await digest(token),db=env.DB;
 const session=ticket?await db.prepare("DELETE FROM sessions WHERE token_hash=? AND kind='ticket' AND expires>? RETURNING parent").bind(hash,Date.now()).first<string>('parent'):hash;
 if(!session)return fail(401,'UNAUTHORIZED');
 const u=await db.prepare("SELECT EXISTS(SELECT 1 FROM oauth_links WHERE user_id=u.id) AS linked,u.id,u.login,u.listening_ms,s.listening_ms AS session_ms,u.username_changed_at,u.reason,u.banned_by,u.banned_until,s.kind,s.expires FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.kind IN ('session','retry') AND s.expires>?").bind(session,Date.now()).first<User&{linked:number;expires:number;kind:string;listening_ms:number;session_ms:number}>();
 if(!u)return fail(401,'UNAUTHORIZED');
 const deny=banned(u);if(deny)return deny;
 if(u.kind!=='session')return fail(401,'UNAUTHORIZED');
 if(!u.linked&&(ticket||!['/account/me','/account/yandex/link'].includes(new URL(req.url).pathname)))return fail(403,'YANDEX_REQUIRED');
 return {id:u.id,login:u.login,listeningMs:u.listening_ms,sessionMs:u.session_ms,usernameNextAt:(u.username_changed_at||0)+604800000,session,expires:u.expires,rights:await rights(db,u.id)};
}
// Music OAuth tokens may not have Yandex ID's profile scope.
async function yandexIdentity(token:string){
 const signal=AbortSignal.timeout(9500);
 let error='YANDEX_UNAVAILABLE';
 for(const url of ['https://api.music.yandex.net/account/status','https://login.yandex.ru/info?format=json']){
  try{
   const r=await fetch(url,{headers:{Authorization:'OAuth '+token,Accept:'application/json'},redirect:'manual',signal});
   if(r.status===401||r.status===403){error='YANDEX';continue}
   if(r.status===429)return {error:'YANDEX_LIMIT'};
   if(!r.ok){if(error!=='YANDEX'&&r.status>=300&&r.status<400)error='YANDEX_REDIRECT';continue}
   const value=await r.json<any>().catch(()=>null);
   if(!value){if(error!=='YANDEX')error='YANDEX_RESPONSE';continue}
   const account=value.result?.account??value.account;
   const uid=url.includes('music.yandex.net')?account?.uid:value.id;
   if(!value.error && !account?.anonymous && (typeof uid==='string'||Number.isSafeInteger(uid)) && /^[1-9]\d{0,23}$/.test(String(uid)))return {id:String(uid)};
   error='YANDEX';
  }catch{if(signal.aborted)return {error:'YANDEX_TIMEOUT'}}
 }
 return {error};
}
export async function contacts(db:D1Database,id:string){
 const rows=await db.prepare(`SELECT d.code id,d.nick,d.photo,f.at,
 CASE WHEN f.accepted THEN 'friend' WHEN f.sender=?1 THEN 'out' ELSE 'in' END kind,
 EXISTS(SELECT 1 FROM user_grants g WHERE g.user_id=d.user_id AND kind='club' AND (expires_at IS NULL OR expires_at>?2)) club
 FROM friendships f JOIN directory d ON d.user_id=CASE WHEN f.sender=?1 THEN f.recipient ELSE f.sender END
 WHERE f.sender=?1 OR f.recipient=?1 ORDER BY f.at DESC`).bind(id,Date.now()).all<{id:string;kind:string}>();
 return rows.results;
}
async function media(env:Env,id:string,key:string){
 const row=await env.DB.prepare('SELECT mime,backend FROM profile_media WHERE media_key=? AND user_id=?').bind(key,id).first<{mime:string;backend:string}>();
 if(!row)return null;
 if(row.backend==='r2'){
  const file=await env.MEDIA?.get(key);
  return file?{mime:row.mime,bytes:new Uint8Array(await file.arrayBuffer())}:null;
 }
 const parts=await env.DB.prepare('SELECT bytes FROM media_parts WHERE media_key=? ORDER BY part').bind(key).all<{bytes:string}>();
 const raw=atob(parts.results.map(x=>x.bytes).join(''));
 const bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return {mime:row.mime,bytes};
}
const images=['avatar','banner','clubBanner','ownBadge'];
async function listeningValue(req:Request){
 const body=await req.json<{listeningMs?:number}>().catch(()=>null);
 const ms=body?.listeningMs;
 return typeof ms==='number'&&Number.isSafeInteger(ms)&&ms>=0&&ms<=100*366*86400000?ms:null;
}
async function snapshot(env:Env,id:string,inline:boolean){
 const db=env.DB;
 const [profile,friends,link]=await Promise.all([
  db.prepare('SELECT body,revision FROM account_profiles WHERE user_id=?').bind(id).first<{body:string;revision:number}>(),
  contacts(db,id),db.prepare('SELECT 1 FROM oauth_links WHERE user_id=?').bind(id).first()
 ]);
 const saved=profile?JSON.parse(profile.body):null;
 if(inline&&saved){
  for(const field of images){
   const key=saved[field+'_key'];if(!key)continue;
   const file=await media(env,id,key);if(!file)throw Error('MEDIA');
   let raw='';
   for(let p=0;p<file.bytes.length;p+=16384)raw+=String.fromCharCode(...file.bytes.subarray(p,p+16384));
   saved[field]='data:'+file.mime+';base64,'+btoa(raw);
  }
 }
 return {profile:saved,revision:profile?.revision||0,friends,linked:!!link,yandexLinked:!!link};
}
async function saveProfile(env:Env,id:string,session:string,b:any,access:Rights){
 const db=env.DB;
 if(!Number.isSafeInteger(b?.revision)||!b.profile||!b.profile.rewards?.outfit)return fail(400,'PROFILE');
 const current=await db.prepare('SELECT revision,body FROM account_profiles WHERE user_id=?').bind(id).first<{revision:number;body:string}>();
 if((current?.revision||0)!==b.revision)return fail(409,'CONFLICT');
 const prev=JSON.parse(current?.body||'{}'),p=b.profile;
 const clean=(v:unknown,n:number)=>typeof v==='string'?v.slice(0,n):'';
 const effect=(field:string,max:number)=>{
  const value=p[field]??prev[field];
  return Number.isFinite(value)?Math.min(max,Math.max(0,Math.round(value))):0;
 };
 const saved:Record<string,unknown>={bannerBlur:effect('bannerBlur',24),bannerDim:effect('bannerDim',60),
  display_name:clean(p.display_name,64),bio:clean(p.bio,160),petName:clean(p.petName,24),
  featured:Array.isArray(p.featured)?[...new Set(p.featured.filter((x:unknown)=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(x)))].slice(0,5):undefined,
  photoSource:p.photoSource==='local'?'local':'yandex',bannerCropped:!!p.bannerCropped,
  rewards:Object.fromEntries(['outfit','ride','badge','gradient','font','effect','ownName','done','count','flags','seen','legacyRewards'].filter(k=>Object.hasOwn(p.rewards,k)).map(k=>[k,p.rewards[k]])),
  theme:p.theme||{}};
 const plateColor=availablePlate(p.rewards.plateColor,p.rewards,access);
 const style=plateStyle(p.rewards.plateStyle,p.rewards,access);
 if(Object.values(style).some(Boolean))(saved.rewards as Record<string,unknown>).plateStyle=style;
 if(plateColor)(saved.rewards as Record<string,unknown>).plateColor=plateColor;
 if(JSON.stringify(saved).length>300000)return fail(413,'SIZE');
 const writes:D1PreparedStatement[]=[],remove:string[]=[],added:string[]=[];
 for(const field of images){
  const old=prev[field+'_key'];
  if(!Object.hasOwn(p,field)){if(old)saved[field+'_key']=old;continue}
  if(old)remove.push(old);
  if(!p[field])continue;
  const value=p[field];
  if(typeof value!=='string'||value.length>6000000)return fail(400,'IMAGE');
  const match=/^data:(image\/(?:png|jpeg|webp|gif));base64,/.exec(value);
  if(!match)return fail(400,'IMAGE');
  const encoded=value.slice(match[0].length);
  if(!encoded)return fail(400,'IMAGE');
  let raw:string;
  try{raw=atob(encoded)}catch{return fail(400,'IMAGE')}
  const key=crypto.randomUUID();
  saved[field+'_key']=key;
  added.push(key);
  if(env.MEDIA){
   const bytes=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:match[1]}});
  }
  else for(let i=0;i<encoded.length;i+=480000)writes.push(db.prepare('INSERT INTO media_parts VALUES(?,?,?)').bind(key,i,encoded.slice(i,i+480000)));
  writes.push(db.prepare('INSERT INTO profile_media VALUES(?,?,?,?)').bind(id,key,match[1],env.MEDIA?'r2':'d1'));
 }
 // Remove only the new objects if the session or revision changed.
 const result=await db.batch([db.prepare(`INSERT INTO account_profiles(user_id,revision,body)
 SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sessions WHERE token_hash=? AND kind='session' AND expires>?)
 ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,body=excluded.body WHERE revision=?`)
 .bind(id,b.revision+1,JSON.stringify(saved),session,Date.now(),b.revision),...writes]);
 const committed=result[0].meta.changes===1;
 for(const key of committed?remove:added){
  await db.batch([db.prepare('DELETE FROM media_parts WHERE media_key=?').bind(key),db.prepare('DELETE FROM profile_media WHERE media_key=? AND user_id=?').bind(key,id)]).catch(()=>{});
  await env.MEDIA?.delete(key).catch(()=>{});
 }
 if(!committed)return fail(409,'CONFLICT');
 return json(200,{ok:true,revision:b.revision+1});
}
export async function account(req:Request,env:Env){
 const path=new URL(req.url).pathname.replace(/^\/auth\//,'/account/'),db=env.DB,post=req.method==='POST',now=Date.now();
 if(path.startsWith('/account/')&&path!=='/account/logout'){
  const blocked=await gate(db,req);
  if(blocked)return blocked;
  if(path==='/account/access')return json(200,{ok:true});
 }
 if(Number(req.headers.get('Content-Length'))>(path==="/account/profile"?25000000:8192))return fail(413,'SIZE');
 if(post&&(path==='/account/register'||path==='/account/login')){
  const b:any=await req.json().catch(()=>null);
  const reg=path.endsWith('register');
  const login=typeof b?.login==='string'?b.login:'';
  if(reg&&!['privacy','terms','rules'].every(key=>b?.acceptance?.[key]===true))return fail(400,'CONSENT_REQUIRED');
  const pw=b?.password;
  const ip=req.headers.get('CF-Connecting-IP')||'local';
  const valid=typeof b?.login==='string'&&/^[a-zA-Z0-9_]{3,32}$/.test(b.login);
  const keys=['ip:'+ip,...(valid?['user:'+login.toLowerCase()]:[])];
  const attempts=await db.batch(keys.map(key=>db.prepare(
   'INSERT INTO rate_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits'
  ).bind(key,now+600000,now,now)));
  if(attempts.some((r,i)=>Number((r.results[0] as {hits:number}).hits)>(i?6:20)))return fail(429,'RATE_LIMIT');
  if(!valid||typeof pw!=='string'||pw.length<8||pw.length>128)return reg?fail(400,'INVALID'):fail(401,'CREDENTIALS');
  if(reg&&pw!==b.passwordConfirm)return fail(400,'CONFIRM');
  // Existing credentials remain usable. Enforce strength when setting a password.
  if(reg&&([...pw].length<8||!/\p{L}/u.test(pw)||!/[0-9]/.test(pw)||pw.toLowerCase()===login.toLowerCase()||/^(?:password|passw0rd|qwerty|qwertyuiop|qazwsx|abc|abcd|admin|welcome|letmein|iloveyou|пароль|йцукен|meowwave|asdfgh|123456abc)[\d!@#$%._-]*$/i.test(pw)||/^(?:12345678?a|1q2w3e4r(?:5t)?|q1w2e3r4|1234qwer|123456789a|p@ssw0rd)$/i.test(pw)))return fail(400,'WEAK');
  const found=await db.prepare('SELECT * FROM users WHERE login=?').bind(login).first<User>();
  const salt=found?.salt||encode(random(16)),check=await password(b.password,salt);
  const id=found?.id||crypto.randomUUID();
  if(reg){
   if(found||!(await db.prepare('INSERT OR IGNORE INTO users(id,login,salt,password_hash,created_at) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM users WHERE login=? COLLATE NOCASE)').bind(id,login,salt,check,now,login).run()).meta.changes)return fail(409,'TAKEN');
  }else{
   if(!same(check,found?.password_hash??encode(new Uint8Array(32)))||!found||found.login!==login)return fail(401,'CREDENTIALS');
   if(found.banned_until>now){
    const retry=secret();
    await db.prepare("INSERT INTO sessions(token_hash,user_id,expires,kind) VALUES(?,?,?,'retry')").bind(await digest(retry),id,now+86400000).run();
    return json(403,{ok:false,error:'BANNED',userId:id,reason:found.reason,bannedBy:found.banned_by,banned_until:found.banned_until,retry});
   }
  }
  await db.prepare('DELETE FROM rate_limits WHERE bucket=?').bind('user:'+login.toLowerCase()).run();
  const token=secret();
  await db.batch(['sessions','rate_limits','connections'].map(t=>db.prepare('DELETE FROM '+t+' WHERE expires<=?').bind(now)));
  const ok=await db.prepare("INSERT INTO sessions(token_hash,user_id,expires) SELECT ?,id,? FROM users WHERE id=? AND login=? AND banned_until<=?").bind(await digest(token),now+30*86400000,id,login,now).run();
  if(ok.meta.changes)return json(200,{ok:true,token,id,login,...await rights(db,id),...await snapshot(env,id,false)});
  const denied=await db.prepare('SELECT id,banned_until,reason,banned_by FROM users WHERE id=?').bind(id).first<User>();
  return (denied&&banned(denied))||fail(401,'UNAUTHORIZED');
 }
 if(post&&(path==='/account/retry'||path==='/account/logout')){
  const bearer=req.headers.get('Authorization')?.match(/^Bearer ([-_A-Za-z0-9]{43})$/)?.[1];
  if(!bearer)return fail(401,'UNAUTHORIZED');
  const hash=await digest(bearer);
  if(path==='/account/logout'){
   const ms=await listeningValue(req);
   const row=await db.prepare("UPDATE sessions SET listening_ms=CASE WHEN kind='session' AND expires>? THEN max(listening_ms,?) ELSE listening_ms END,revoked_at=?,kind='revoked' WHERE token_hash=? AND kind IN ('session','retry') RETURNING user_id").bind(now,ms??0,now,hash).first<string>('user_id');
   if(row)await notify(env,row);
   return json(200,{ok:true});
  }
  const u=await db.prepare("SELECT u.id,u.reason,u.banned_by,u.banned_until FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.kind='retry' AND s.expires>?").bind(hash,now).first<User>();
  if(!u)return fail(401,'UNAUTHORIZED');
  const deny=banned(u);if(deny)return deny;
  const token=secret();
  const result=await db.prepare("UPDATE sessions SET token_hash=?,kind='session',expires=?,revoked_at=NULL WHERE token_hash=? AND kind='retry' AND expires>? AND EXISTS(SELECT 1 FROM users WHERE id=sessions.user_id AND banned_until<=?)")
    .bind(await digest(token),now+30*86400000,hash,now,now).run();
  return result.meta.changes===1?json(200,{ok:true,token}):fail(401,'UNAUTHORIZED');
 }
 const auth=await authorize(req,env);if(auth instanceof Response)return auth;
 const {id,login,session}=auth;
 if(post&&path==='/account/listening'){
  const ms=await listeningValue(req);
  if(ms===null)return fail(400,'INVALID');
  await db.prepare("UPDATE sessions SET listening_ms=? WHERE token_hash=? AND user_id=? AND kind='session' AND expires>? AND listening_ms<?").bind(ms,session,id,now,ms).run();
  return json(200,{ok:true});
 }
 if(post&&path==='/account/username'){
  const body=await req.json<{username?:string}>().catch(()=>null);
  const next=typeof body?.username==='string'?body.username.trim():'';
  if(!/^[a-zA-Z0-9_]{3,32}$/.test(next)||next===login)return json(400,{error:'INVALID_USERNAME'});
  const now=Date.now(),week=604800000;
  const result=await db.prepare("UPDATE OR IGNORE users SET login=?,username_changed_at=? WHERE id=? AND login=? AND NOT EXISTS(SELECT 1 FROM users WHERE login=? COLLATE NOCASE AND id<>?) AND username_changed_at<=? AND banned_until<=? AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=? AND user_id=users.id AND kind='session' AND expires>?)")
   .bind(next,now,id,login,next,id,now-week,now,session,now).run();
  if(result.meta.changes!==1){
   const changed=await db.prepare('SELECT username_changed_at FROM users WHERE id=?').bind(id).first<number>('username_changed_at');
   return json(409,{error:changed&&changed+week>now?'USERNAME_WAIT':'TAKEN'});
  }
  return json(200,{ok:true,id,login:next,usernameNextAt:now+week});
 }
 if(path==='/account/friends'&&req.method==='GET')return json(200,{ok:true,friends:await contacts(db,id)});
 if(path.startsWith('/media/')&&req.method==='GET'){
  const file=await media(env,id,path.slice(7));
  return file?new Response(file.bytes,{headers:{'Content-Type':file.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}}):fail(404,'MEDIA');
 }
 if(path==='/account/profile'&&post)return saveProfile(env,id,session,await req.json(),auth.rights);
 if(path==='/account/yandex/session'&&post){
  const row=await db.prepare('SELECT yandex_id,iv,ciphertext FROM oauth_links WHERE user_id=?').bind(id).first<{yandex_id:string;iv:string;ciphertext:string}>();
  if(!row)return fail(404,'UNLINKED');
  const key=await crypto.subtle.importKey('raw',decode(env.OAUTH_ENC_KEY.trim()),'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(row.iv),additionalData:utf.encode(id+':'+row.yandex_id)},key,decode(row.ciphertext));
  return json(200,{ok:true,yandexToken:new TextDecoder().decode(plain),uid:row.yandex_id});
 }
 if(post&&path==='/account/redeem'){
  const ip=req.headers.get('CF-Connecting-IP')||'local';
  const limits=await db.batch([id,'ip:'+ip].map(key=>db.prepare(
   'INSERT INTO rate_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits'
  ).bind('promo:'+key,now+600000,now,now)));
  if(limits.some((r,i)=>Number((r.results[0] as {hits:number}).hits)>(i?60:10)))return fail(429,'RATE_LIMIT');
  const body=await req.json<{code?:string}>().catch(()=>null);
  const code=typeof body?.code==='string'?body.code.replace(/[\s-]/g,'').toUpperCase():'';
  if(!/^MEOW[A-HJ-NP-Z2-9]{12}$/.test(code))return fail(400,'PROMO');
  // Match a unique claim, not just a user and millisecond. A failed UPDATE
  // must never extend an existing membership, even under concurrent retries.
  const hash=await digest(code),claimId=crypto.randomUUID();
  const [claim]=await db.batch([
   db.prepare(`UPDATE promo_codes SET redeemed_by=?1,redeemed_at=?2,claim_id=?5
    WHERE code_hash=?3 AND redeemed_by IS NULL AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>?4)
    AND (kind!='role' OR value IN ('tester','admin') OR
      (value='creator' AND created_by=(SELECT telegram_id FROM tg_panel_owner WHERE id=1)))
    AND NOT EXISTS(SELECT 1 FROM user_grants g WHERE g.user_id=?1 AND g.kind=promo_codes.kind AND
      ((g.kind='role' AND (g.value='creator' OR (g.value='admin' AND promo_codes.value!='creator')))
       OR (g.kind='club' AND g.expires_at IS NULL AND promo_codes.duration_days IS NOT NULL)))
    AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=?6 AND kind='session' AND expires>?4) RETURNING kind,value`)
    .bind(id,now,hash,now,claimId,session),
   db.prepare(`INSERT INTO user_grants(user_id,kind,value,expires_at)
    SELECT redeemed_by,kind,value,redeemed_at+duration_days*86400000 FROM promo_codes WHERE code_hash=? AND claim_id=?
    ON CONFLICT(user_id) WHERE kind='role' DO UPDATE SET value=excluded.value
    WHERE user_grants.value!='creator' AND (user_grants.value!='admin' OR excluded.value='creator')
    ON CONFLICT(user_id,kind,value) DO UPDATE SET expires_at=
      CASE WHEN user_grants.expires_at IS NULL OR excluded.expires_at IS NULL THEN NULL
      ELSE max(?,user_grants.expires_at)+excluded.expires_at-? END`).bind(hash,claimId,now,now)
  ]);
  if(claim.meta.changes!==1)return fail(400,'PROMO');
  const linked=!!await db.prepare('SELECT 1 FROM oauth_links WHERE user_id=?').bind(id).first();
  const grants=await rights(db,id);
  await notify(env,id).catch(()=>{});
  return json(200,{ok:true,id,login,linked,expires:auth.expires,reward:claim.results[0],...grants});
 }
 if(post&&path==='/account/ticket'){
  const ticket=secret();
  await db.prepare("INSERT INTO sessions(token_hash,user_id,expires,kind,parent) VALUES(?,?,?,'ticket',?)").bind(await digest(ticket),id,now+30000,session).run();
  return json(200,{ok:true,ticket});
 }
 if(path==='/account/yandex/link'){
  if(req.method==='DELETE'){
   await db.batch([db.prepare('DELETE FROM oauth_links WHERE user_id=?').bind(id),db.prepare('DELETE FROM sessions WHERE user_id=?').bind(id)]);
   await notify(env,id).catch(()=>{});
   return json(200,{ok:true,linked:false,yandexLinked:false});
  }
  else if(post){
   const b:any=await req.json().catch(()=>null);
   if(typeof b?.token!=='string'||!/^[-.\w~]{10,4096}$/.test(b.token))return fail(400,'YANDEX');
   const result=await yandexIdentity(b.token).catch(()=>({error:'YANDEX_UNAVAILABLE'}));
   if(!('id' in result)||!result.id)return fail(result.error==='YANDEX'?400:502,result.error||'YANDEX_RESPONSE');
   const ya=result.id;
   const iv=random(12);
   let cipher:ArrayBuffer;
   try{
    const key=await crypto.subtle.importKey('raw',decode(env.OAUTH_ENC_KEY.trim()),'AES-GCM',false,['encrypt']);
    cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf.encode(id+':'+ya)},key,utf.encode(b.token));
   }catch{return fail(503,'LINK_ENCRYPTION')}
   const insert=await db.prepare('INSERT OR IGNORE INTO oauth_links SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM sessions WHERE token_hash=? AND kind=\'session\' AND expires>?)').bind(id,ya,encode(iv),encode(cipher),session,Date.now()).run().catch(()=>null);
   if(!insert)return fail(503,'LINK_STORAGE');
   if(!insert.meta.changes){
    const owner=await db.prepare('SELECT user_id FROM oauth_links WHERE yandex_id=?').bind(ya).first<string>('user_id');
    return fail(409,owner&&owner!==id?'YANDEX_IN_USE':'LINKED');
   }
  }else return fail(405,'METHOD');
 }else if(path!=='/account/me'||req.method!=='GET')return fail(404,'NOT_FOUND');
 return json(200,{ok:true,id,login,listeningMs:auth.listeningMs,sessionMs:auth.sessionMs,usernameNextAt:auth.usernameNextAt,expires:auth.expires,...auth.rights,...await snapshot(env,id,new URL(req.url).searchParams.has('hydrate'))});
}

