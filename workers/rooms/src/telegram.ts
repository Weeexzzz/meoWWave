import {policy,published} from './access';
import {same,digest,notify,rights,type Env,type User} from './account';
import catalog from './grants.json';

type Button={text:string,callback_data:string};
type Dialog={duration?:string,step?:string,username?:string,uid?:string,kind?:string,value?:string,count?:number,days?:number,ttl?:number,rev?:number};
const btn=(text:string,callback_data:string):Button=>({text,callback_data});
const main=[[btn('Обязательные обновления','access')],[btn('Пользователи','users')],[btn('Промокоды','promo')],[btn('Журнал','log'),btn('Мой ник','nickname')]];
const back=[btn('Назад','menu')],cancel=[btn('Отмена','menu')];
const promo=[[btn('Создать 1 шт','single'),btn('Массовая генерация','bulk')],[btn('Активные / статистика','stats')],[btn('Отозвать партию','revokeBatch')],back];
const roles=['tester','admin','creator','user'];
const roleNames:Record<string,string>={tester:'Тестер',admin:'Админ',creator:'Креатор',user:'Юзер'};
const values=(kind?:string)=>kind==='badge'?Object.keys(catalog.badges):kind==='item'?catalog.items:kind==='role'?roles:[];
const label=(kind:string,value:string)=>kind==='role'?roleNames[value]:kind==='badge'?catalog.badges[value as keyof typeof catalog.badges]?.name:value;
const day=86400000;
const tokenOf=(env:Env)=>env.TG_BOT_TOKEN?.trim()||'';
const usable=(env:Env)=>/^\d+:[A-Za-z0-9_-]+$/.test(tokenOf(env));
async function bot<T>(env:Env,method:string,body:FormData|Record<string,unknown>){
 if(!usable(env))return null;
 const options=body instanceof FormData?{body}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
 const response=await fetch('https://api.telegram.org/bot'+tokenOf(env)+'/'+method,{method:'POST',...options,redirect:'manual',signal:AbortSignal.timeout(method==='sendDocument'?12000:3000)});
 if(!response.ok)return null;
 const reply=await response.json<{ok:boolean,result:T}>();
 return reply.ok?reply.result:null;
}
async function checkButtons(env:Env,url:string){
 const info=await bot<{url:string,allowed_updates?:string[],max_connections?:number}>(env,'getWebhookInfo',{});
 if(!info||info.url!==url)return false;
 const updates=info.allowed_updates;
 if(!updates?.length||updates.includes('callback_query')&&updates.includes('my_chat_member'))return true;
 return !!await bot(env,'setWebhook',{url,secret_token:env.TG_WEBHOOK_SECRET,max_connections:info.max_connections,
  allowed_updates:[...new Set([...updates,'message','callback_query','my_chat_member'])],drop_pending_updates:false});
}
export async function makeCodes(count:number){
 const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const codes=new Set<string>();
 while(codes.size<count){
  const raw=Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>letters[n&31]).join('');
  codes.add('MEOW-'+raw.match(/.{4}/g)!.join('-'));
 }
 return Promise.all([...codes].map(async code=>({code,hash:await digest(code.replaceAll('-','')),preview:'…'+code.slice(-4)})));
}

export async function telegram(req:Request,env:Env){
 const header=req.headers.get('X-Telegram-Bot-Api-Secret-Token');
 if(!env.TG_WEBHOOK_SECRET||!header||!same(header,env.TG_WEBHOOK_SECRET))return new Response(null,{status:403});
 const update:any=await req.json().catch(()=>null),cb=update?.callback_query,m=cb?cb.message:update?.message;
 const membership=update?.my_chat_member;
 const from=membership?.from??(cb?cb.from:m?.from),admin=from?.id, ok=()=>new Response('OK');
 const room=membership?.chat??m?.chat,chat=room?.id,group=room?.type==='group'||room?.type==='supergroup';
 if(!Number.isSafeInteger(admin)||!Number.isSafeInteger(chat)||!Number.isSafeInteger(update.update_id)||
    !(group?chat<0:room?.type==='private'&&chat===admin))return ok();
 const db=env.DB,now=Date.now(),actor=String(admin),rev=update.update_id;
 const privateAdmins=env.ADMIN_TG_IDS.split(/[,\s]+/).filter(Boolean);
 if(!group&&!privateAdmins.includes(actor))return ok();
 const owner=await db.prepare('SELECT telegram_id FROM tg_panel_owner WHERE id=1').first<string>('telegram_id')
   ??'';
 const isOwner=actor===owner;
 const audit=(cmd:string,details='',uid:string|null=null)=>db.prepare('INSERT INTO admin_audit VALUES(?,?,?,?,?,?)').bind(rev,actor,cmd,uid,details.slice(0,300),now);
 const resetDialogs=db.prepare("DELETE FROM admin_dialogs WHERE admin_id LIKE ?").bind('%:'+chat);
 const removeGroup=db.prepare('DELETE FROM tg_admin_groups WHERE chat_id=?').bind(String(chat));
 const added=group&&m?.new_chat_members?.some((u:any)=>String(u.id)===tokenOf(env).split(':')[0]);
 if(group&&(membership||added)){
  const absent=(member:any)=>['left','kicked'].includes(member?.status)||member?.is_member===false;
  const left=membership&&absent(membership.new_chat_member);
  if(!left&&!added&&!absent(membership.old_chat_member))return ok();
  if(await db.prepare('SELECT 1 FROM admin_audit WHERE update_id=?').bind(rev).first())return ok();
  if(left||!isOwner){
   await db.batch([audit(left?'removed':'refuse-group',String(chat)),removeGroup,resetDialogs]);
   return left?ok():Response.json({method:'leaveChat',chat_id:chat});
  }
  await audit('owner-added',String(chat)).run();
  return ok();
 }
 if(from.is_bot||m?.sender_chat&&!cb)return ok();
 if(cb)await bot(env,'answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>false);
 const input=cb?cb.data:m.text;
 if(typeof input!=='string'||(cb&&new TextEncoder().encode(input).length>64))return ok();
 const rawText=input.trim().replace(/^(\/\w+)@\w+(?=\s|$)/,'$1');
 const aid=group?actor+':'+chat:actor;
 if(group){
  if(!cb&&!rawText.startsWith('/')&&!m.reply_to_message?.from?.is_bot)return ok();
  if(!cb&&/^\/(connect|disconnect|buttons)(?:\s|$)/.test(rawText)&&!isOwner)return ok();
  if((cb||!isOwner||rawText!=='/connect')&&!await db.prepare('SELECT 1 FROM tg_admin_groups WHERE chat_id=? AND connected_by=?').bind(String(chat),owner).first())return ok();
 }
 if(await db.prepare('SELECT 1 FROM admin_audit WHERE update_id=?').bind(rev).first())return ok();
 let editMessage=!!cb;
 const screen=(text:string,rows:Button[][],html=false)=>Response.json({
  method:editMessage?'editMessageText':'sendMessage',chat_id:chat,...(editMessage?{message_id:m.message_id}:{}),
  text:text.slice(0,4000),...(html?{parse_mode:'HTML'}:{}),reply_markup:{inline_keyboard:rows}
 });
 let saved=await db.prepare('SELECT state FROM admin_dialogs WHERE admin_id=? AND expires_at>?').bind(aid,now).first<string>('state');
 let s:Dialog=saved?JSON.parse(saved):{};
 const action=cb?input.split('|')[0]:'';
 const hook=new URL('/tg/webhook',req.url).href;
 const next=(text:string,key:string)=>btn(text,key+'|'+rev);
 const forget=db.prepare('DELETE FROM admin_dialogs WHERE admin_id=?').bind(aid);
 async function page(text:string,rows:Button[][],state?:Dialog,detail='',extra:D1PreparedStatement[]=[]){
  const save=state?db.prepare('INSERT OR REPLACE INTO admin_dialogs VALUES(?,?,?)').bind(aid,JSON.stringify({...state,rev}),now+600000):forget;
  await db.batch([audit(action||state?.step||s.step||'menu',detail,state?.uid??null),save,...extra]);
  return screen(group&&state?text+'\nОтветьте боту или напишите /input текст':text,rows);
 }
 if(group&&!cb&&/^\/input\s+\//.test(rawText))return ok();
 const text=group&&!cb?rawText.replace(/^\/input\s+/,''):rawText;
 if(group&&isOwner&&!cb&&(text==='/connect'||text==='/disconnect')){
  const enable=text==='/connect';
  await db.batch([audit(text,String(chat)),enable
    ?db.prepare('INSERT OR REPLACE INTO tg_admin_groups VALUES(?,?,?)').bind(String(chat),actor,now)
    :db.prepare('DELETE FROM tg_admin_groups WHERE chat_id=?').bind(String(chat)),
    db.prepare("DELETE FROM admin_dialogs WHERE admin_id LIKE ?").bind('%:'+chat)]);
  return screen(enable?'Панель подключена. Ответы видны всей группе. Для ввода отвечайте на сообщение бота или используйте /input текст. Отключение — /disconnect.':'Панель отключена.',enable?main:[]);
 }
 if(action==='nickname'||!cb&&text==='/nick')return page('Введите ник администратора. Его увидят заблокированные пользователи.',[cancel],{step:'nickname'});
 if(!cb&&(/^\/nick\s+/.test(text)||s.step==='nickname'&&!text.startsWith('/'))){
  const nick=text.replace(/^\/nick\s+/,'').normalize('NFKC').trim();
  if(!/^[\p{L}\p{N}_-]{2,24}$/u.test(nick))return page('Ник должен содержать 2–24 буквы, цифры, дефис или подчёркивание.',[cancel],{step:'nickname'});
  const [change]=await db.batch([db.prepare('INSERT OR IGNORE INTO tg_admin_names VALUES(?,?,?) ON CONFLICT(admin_id) DO UPDATE SET nickname=excluded.nickname,normalized=excluded.normalized WHERE NOT EXISTS(SELECT 1 FROM tg_admin_names WHERE normalized=excluded.normalized AND admin_id!=excluded.admin_id)').bind(actor,nick,nick.toLowerCase()),audit('/nick',nick),forget]);
  return screen(change.meta.changes?'Ваш ник — '+nick:'Ник занят. Выберите другой через /nick.',main);
 }
 if(group&&!await db.prepare('SELECT 1 FROM tg_admin_names WHERE admin_id=?').bind(actor).first()){
  editMessage=false;
  return page('Сначала задайте свой ник администратора командой /nick ВашНик. Он будет показан при блокировке.',[[btn('Мой ник','nickname')]],{step:'nickname'});
 }
 // A visible group button belongs to the group, but subsequent text belongs to the clicker.
 if(group&&cb&&input.includes('|')&&String(s.rev)!==input.split('|')[1]){
  const source=await db.prepare("SELECT admin_id,state FROM admin_dialogs WHERE admin_id LIKE ? AND expires_at>? AND json_extract(state,'$.rev')=?").bind('%:'+chat,now,Number(input.split('|')[1])).first<{admin_id:string,state:string}>();
  if(!source)return screen('Эта кнопка устарела. Откройте /menu.',main);
  const moved=await db.prepare('UPDATE OR REPLACE admin_dialogs SET admin_id=? WHERE admin_id=? AND state=?').bind(aid,source.admin_id,source.state).run();
  if(!moved.meta.changes)return ok();
  saved=source.state;s=JSON.parse(saved);
 }
 if(action==='plate'&&s.uid&&s.step==='card'){
  return page('Отправьте текст бейджа до 24 символов или восстановите бейдж роли.',[[next('По роли','resetPlate')],cancel],{step:'plate',uid:s.uid,username:s.username});
 }
 let command=cb?'':text;
 if(s.step==='plate'&&s.uid&&(action==='resetPlate'||!cb&&!text.startsWith('/')))command='/plate '+s.username+' '+(cb?'-':text);
 if(cb&&input.includes('|')&&String(s.rev)!==input.split('|')[1])return group?ok():page('Этот шаг устарел. Откройте меню заново.',main);
 if(action==='menu'||/^\/(menu|start)(@\w+)?( |$)/.test(command)){
  const verified=!isOwner||await checkButtons(env,hook).catch(()=>false);
  return page(verified?'meoWWave · Управление':'meoWWave · Управление\nЕсли кнопки не отвечают, отправьте /buttons, затем /menu.',main);
 }
 // Telegram can execute one method directly from its authenticated webhook response.
 if(!cb&&isOwner&&command==='/buttons'&&hook.startsWith('https://')){
  await audit('/buttons').run();
  return Response.json({method:'setWebhook',url:hook,secret_token:header,allowed_updates:['message','callback_query','my_chat_member'],drop_pending_updates:false},{headers:{'Cache-Control':'no-store'}});
 }
 if(action==='access'||text==='/access'){
  const p=await policy(db);
  return page('Обязательная версия · '+(p?.minimum_version||'нет')+
    (isOwner?'\nПосле публикации релиза — /required 3.5.1. Снять ограничение — /required off.':''),[back]);
 }
 if(!cb&&/^\/required(?:\s|$)/.test(text)){
  if(!isOwner)return page('Обязательную версию устанавливает только владелец.',[back]);
  const v=text.slice(9).trim().replace(/^v/,'');
  if(v!=='off'&&!await published(v).catch(()=>false))return page('Нужна версия последнего опубликованного релиза GitHub с установщиком и SHA-256. Ограничение не изменено.',[back]);
  await db.batch([audit('/required',v),db.prepare('UPDATE app_access SET minimum_version=? WHERE id=1').bind(v==='off'?'':v),forget]);
  return screen(v==='off'?'Ограничение версии снято.':'Минимальная версия meoWWave — '+v,main);
 }
 if(action==='log'){
  const {results}=await db.prepare('SELECT admin_id,command,details,created_at FROM admin_audit ORDER BY created_at DESC LIMIT 10').all<any>();
  return page('Последние действия\n'+results.map(x=>new Date(x.created_at).toISOString().slice(0,16)+' UTC · '+x.admin_id+' · '+x.command+' '+x.details).join('\n'),[back]);
 }
 if(action==='users')return page('Введите @юзернейм пользователя',[cancel],{step:'user'});
 if(action==='promo')return page('Промокоды',promo);
 if(action==='stats'){
  const {results}=await db.prepare(`SELECT batch_id,kind,value,count(*) total,sum(redeemed_by IS NULL) available,min(expires_at) deadline
    FROM promo_codes WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at>?) GROUP BY batch_id ORDER BY max(created_at) DESC LIMIT 20`).bind(now).all<any>();
  return page('Последние партии · доступно / всего (без просроченных)\n'+(results.map(x=>x.batch_id+' · '+x.kind+' '+x.value+' · '+x.available+'/'+x.total+' · '+(x.deadline?new Date(x.deadline).toISOString().slice(0,10):'без срока')).join('\n')||'Нет кодов'),promo);
 }
 if(action==='revokeBatch')return page('Введите batch_id партии для отзыва',[cancel],{step:'revoke'});
 if(!cb&&!text.startsWith('/')&&s.step==='revoke'){
  const batch=text.toUpperCase();
  if(!/^[A-F0-9]{16}$/.test(batch))return page('Нужен ID из 16 символов',[cancel],s);
  const [,r]=await db.batch([audit('revokeBatch',batch),db.prepare('UPDATE promo_codes SET revoked_at=? WHERE batch_id=? AND redeemed_by IS NULL AND revoked_at IS NULL').bind(now,batch),forget]);
  return screen('Отозвано кодов: '+r.meta.changes,promo);
 }
 if(action==='single'||action==='bulk'||action==='award'&&s.uid){
  const direct=action==='award';
  return page('Выберите награду',[[next('Значок','kind:badge'),next('Предмет','kind:item')],[next('Клуб','kind:club'),next('Роль','kind:role')],cancel],
   {step:'kind',username:direct?s.username:undefined,uid:direct?s.uid:undefined,count:action==='single'?1:undefined});
 }
 if(action.startsWith('kind:')||action.startsWith('list:')){
  const kind=action.startsWith('kind:')?action.slice(5):s.kind||'';
  s.kind=kind;
  if(kind==='club'){
   if(s.uid)command='/grant '+s.username+' club';
   else return page('Срок Клуба после активации',[[7,30,90,365].map(n=>next(n+' д','days:'+n)),[next('Навсегда','days:0')],cancel],{...s,step:'days',value:'active'});
  }else{
   const list=values(kind),start=action.startsWith('list:')?Number(action.slice(5)):0;
   if(!list.length||!Number.isInteger(start)||start<0||start>=list.length)return page('Выберите тип заново',promo);
   // Keep stable callback indices when a group member clicks another admin's menu.
   const rows=list.slice(start,start+8).flatMap((v,i)=>kind==='role'&&((v==='creator'&&!isOwner)||(v==='user'&&!s.uid))?[]:[[next(label(kind,v),'pick:'+(start+i))]]);
   const nav=[];
   if(start>0)nav.push(next('‹','list:'+(start-8)));
   if(start+8<list.length)nav.push(next('›','list:'+(start+8)));
   if(nav.length)rows.push(nav);
   return page('Выберите награду или отправьте её ID текстом',[...rows,cancel],{...s,step:'pick'});
  }
 }
 if(s.step==='pick'&&(action.startsWith('pick:')||!cb&&!text.startsWith('/'))){
  const list=values(s.kind);
  s.value=cb?list[Number(action.slice(5))]:text;
  if(!list.includes(s.value))return page('Нет такого ID. Повторите ввод.',[cancel],{...s,value:undefined});
  if(s.uid)command='/grant '+s.username+' '+s.kind+' '+s.value;
 }
 if(s.kind==='role'&&s.value==='creator'&&!isOwner)return page('Только владелец бота может выдавать роль Креатор.',main);
 if(s.kind==='role'&&s.value==='user'&&!s.uid)return page('Роль Юзер назначается в карточке пользователя.',main);
 if(s.step==='days'&&action.startsWith('days:'))s.days=Number(action.slice(5));
 if(!s.uid&&s.value&&(s.step==='pick'||s.step==='days'&&[0,7,30,90,365].includes(s.days!))){
  return page('Срок активации · '+s.value,[[1,7,30].map(n=>next(n+' д','ttl:'+n)),[next('Без срока','ttl:0')],cancel],{...s,step:'ttl'});
 }
 if(s.step==='ttl'&&action.startsWith('ttl:')){
  s.ttl=Number(action.slice(4));
  if(!s.count)return page('Выберите количество или введите число от 1 до 1000',[[1,10,50,100,500].map(n=>next(String(n),'qty:'+n)),cancel],{...s,step:'qty'});
 }
 if(s.step==='qty'&&(action.startsWith('qty:')||!cb&&!text.startsWith('/'))){
  const amount=cb?action.slice(4):text;
  if(!/^\d{1,4}$/.test(amount)||+amount<1||+amount>1000)return page('Введите число от 1 до 1000',[cancel],s);
  s.count=+amount;
 }
 if(s.count&&s.kind&&s.value&&[0,1,7,30].includes(s.ttl!)&&['qty','ttl'].includes(s.step!)){
  const batch=crypto.randomUUID().replaceAll('-','').slice(0,16).toUpperCase();
  const expires=s.ttl?now+s.ttl*day:null;
  const caption='batch_id '+batch+' · '+s.kind+' '+s.value+(s.days?' на '+s.days+' д':'')+' · '+(expires?'до '+new Date(expires).toISOString():'без срока')+' · '+s.count+' шт.';
  const codes=await makeCodes(s.count);
  // One JSON parameter per 100 codes keeps even 1000 codes within the D1 query budget.
  const chunks=[];
  for(let i=0;i<codes.length;i+=100){
   const rows=codes.slice(i,i+100).map(c=>[c.hash,c.preview]);
   chunks.push(db.prepare(`INSERT INTO promo_codes(code_hash,code_preview,batch_id,kind,value,duration_days,created_by,created_at,expires_at)
    SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),?,?,?,?,?,?,? FROM json_each(?)
    WHERE EXISTS(SELECT 1 FROM admin_dialogs WHERE admin_id=? AND state=? AND expires_at>?)`)
    .bind(batch,s.kind,s.value,s.days||null,actor,now,expires,JSON.stringify(rows),aid,saved,now));
  }
  const done=await db.batch([...chunks,audit('generate',caption),db.prepare('DELETE FROM admin_dialogs WHERE admin_id=? AND state=?').bind(aid,saved)]);
  if(!done[0].meta.changes)return screen('Этот шаг уже завершён.',promo);
  const lines=codes.map(c=>c.code).join('\n');
  if(s.count<=20)return screen(caption+'\n<pre>'+lines+'</pre>',promo,true);
  const form=new FormData();
  form.set('chat_id',String(chat));form.set('caption',caption);
  form.set('document',new Blob([lines+'\n'],{type:'text/plain'}),batch+'.txt');
  if(!await bot(env,'sendDocument',form).catch(()=>false)){
   await db.batch([db.prepare('UPDATE promo_codes SET revoked_at=? WHERE batch_id=? AND redeemed_by IS NULL').bind(Date.now(),batch),
    db.prepare("UPDATE admin_audit SET details=details||' · отменено при отправке' WHERE update_id=?").bind(rev)]);
   return screen('Файл не отправлен. Партия отозвана.',promo);
  }
  return screen('Файл отправлен. '+caption,promo);
 }
 if(!cb&&!text.startsWith('/')&&s.step==='user')command='/user '+text.replace(/^@/,'');
 if(s.uid&&s.step==='card'){
  if(action==='club')command='/grant '+s.username+' club';
  if(action==='unban')command='/unban '+s.username;
  if(['1d','7d','forever'].includes(action))return page('Введите причину блокировки @'+s.username+' (до 240 символов). Пользователь увидит этот текст.',[cancel],{...s,step:'banReason',duration:action});
 }
 if(s.step==='banReason'&&!cb&&!text.startsWith('/')){
  if(!text||text.length>240)return page('Укажите причину от 1 до 240 символов.',[cancel],s);
  command='/ban '+s.username+' '+s.duration+' '+text;
 }
 const [raw,login,...args]=command.split(/\s+/),cmd=raw.split('@')[0];
 const respond=(message:string)=>page(message,main);
 const help='/plate @юзернейм текст (или - для сброса)\n/user @юзернейм\n/grant @юзернейм badge tester\n/grant @юзернейм role user\n/grant @юзернейм club\n/grant @юзернейм item fur:gold\n/revoke @юзернейм badge tester\n/ban @юзернейм 7d причина (или 30m, 12h, forever)\n/unban @юзернейм';
 if(!['/plate','/user','/grant','/revoke','/ban','/unban'].includes(cmd)||!login)return respond(help);
 const username=login.replace(/^@/,'').toLowerCase();
 if(!/^[a-z0-9_]{3,32}$/.test(username))return respond(help);
 const u=await db.prepare('SELECT id,login,reason,banned_until FROM users WHERE login=? COLLATE NOCASE').bind(username).first<User>();
 if(!u)return respond('Пользователь не найден');
 if((cb||!text.startsWith('/'))&&cmd!=='/user'&&(!s.username||s.uid!==u.id))return respond('Откройте карточку заново');
 const id=u.id;
 const unprotected=" AND NOT EXISTS(SELECT 1 FROM user_grants WHERE user_id=? AND kind='role' AND value='creator' AND (expires_at IS NULL OR expires_at>?))";
 if(cmd==='/ban'||(!isOwner&&args[0]==='role'&&(cmd==='/grant'||cmd==='/revoke'))){
  if((await rights(db,id)).role==='creator')return respond(cmd==='/ban'?'Креатора нельзя заблокировать.':'Только владелец бота может изменить роль Креатора.');
 }
 const batch=[audit(cmd,args.join(' '),id),db.prepare('INSERT OR REPLACE INTO admin_dialogs VALUES(?,?,?)').bind(aid,JSON.stringify({step:'card',username:u.login,uid:id,rev}),now+600000)];
 if(cmd==='/plate'){
  const value=args.join(' ').normalize('NFC');
  if(!value||value.length>24||/:\/\/|oauth |bearer |y0_/i.test(value)||/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value))return respond('Введите от 1 до 24 символов.');
  batch.push(db.prepare('UPDATE users SET nameplate=? WHERE id=?').bind(value==='-'?'':value,id));
 }
 if(cmd==='/grant'||cmd==='/revoke'){
  const [kind,v]=args,value=kind==='club'?'active':v;
  if(!(kind==='role'&&roles.includes(value)||kind==='club'||kind==='badge'&&Object.hasOwn(catalog.badges,value)||kind==='item'&&catalog.items.includes(value)))return respond(help);
  if(kind==='role'){
   if(!isOwner&&value==='creator')return respond('Только владелец бота может выдавать или снимать роль Креатор.');
   const guard=isOwner?'':unprotected;
   if(cmd==='/grant'&&value!=='user'){
    batch.push(db.prepare('INSERT OR REPLACE INTO user_grants(user_id,kind,value) SELECT ?,?,? WHERE 1'+guard).bind(id,kind,value,...(isOwner?[]:[id,now])));
   }else{
    // No role grant is the default user role. Keep independent gifts and custom nameplates.
    const reset=cmd==='/grant';
    batch.push(db.prepare("DELETE FROM user_grants WHERE user_id=? AND kind='role'"+(reset?'':' AND value=?')+guard)
     .bind(id,...(reset?[]:[value]),...(isOwner?[]:[id,now])));
   }
  }else batch.push(db.prepare(cmd==='/grant'?'INSERT OR REPLACE INTO user_grants(user_id,kind,value) VALUES(?,?,?)':'DELETE FROM user_grants WHERE user_id=? AND kind=? AND value=?').bind(id,kind,value));
 }
 if(cmd==='/ban'||cmd==='/unban'){
  const duration=/^(\d{1,6})([mhd])$/.exec(args[0]);
  const until=cmd==='/unban'?0:args[0]==='forever'?253402300799000:duration?now+Number(duration[1])*({m:60000,h:3600000,d:86400000}[duration[2]]||0):0;
  const reason=args.slice(1).join(' ').trim();
  if(cmd==='/ban'&&(until<=now||!/[\p{L}\p{N}]/u.test(reason)||reason.length>240))return respond('Укажите срок и причину блокировки (до 240 символов). Пример: /ban @username 7d Спам в чате');
  const from=cb?cb.from:m.from;
  const nickname=until?(await db.prepare('SELECT nickname FROM tg_admin_names WHERE admin_id=?').bind(actor).first<string>('nickname')
    ||(from.username?'@'+from.username:String(from.first_name||'Администрация').slice(0,40))):'';
  batch.push(db.prepare('UPDATE users SET banned_until=?,reason=?,banned_by=? WHERE id=?'+(until?unprotected:'')).bind(until,until?reason:'',nickname,id,...(until?[id,now]:[])));
  // Disable normal access immediately. A bounded retry can only rotate after unblocking.
  if(until)batch.push(
   db.prepare("DELETE FROM sessions WHERE user_id=? AND kind='ticket'"+unprotected).bind(id,id,now),
   db.prepare("UPDATE sessions SET kind='retry',revoked_at=?,expires=min(expires,?) WHERE user_id=? AND kind='session'"+unprotected).bind(now,now+86400000,id,id,now)
  );
 }
 const changes=await db.batch(batch);
 if(cmd==='/ban'&&!changes[2].meta.changes)return screen('Креатора нельзя заблокировать.',main);
 if(cmd!=='/user')await notify(env,id);
 const grants=await rights(db,id);
 const status=await db.prepare('SELECT banned_until,reason,banned_by,EXISTS(SELECT 1 FROM oauth_links WHERE user_id=users.id) linked FROM users WHERE id=?').bind(id).first<any>();
 return screen(['@'+u.login,'Роль: '+(roleNames[grants.role]||grants.role),'Бейдж: '+(grants.nameplate||'—'),'Клуб: '+(grants.club?'да':'нет'),'Яндекс: '+(status.linked?'да':'нет'),...(grants.role!=='user'&&roles.includes(grants.role)?['Все награды открыты']:['Значки: '+grants.badges.join(', '),'Предметы: '+grants.items.join(', ')]),status.banned_until>now?'Бан до '+new Date(status.banned_until).toISOString()+' '+status.reason+' · '+status.banned_by:'Без блокировки'].join('\n'),[
  [next('Бейдж рядом с ником','plate')],
  [next('Выдать награду','award'),next('Выдать Клуб','club')],
  ...(grants.role==='creator'?[]:[[next('Бан 1д','1d'),next('Бан 7д','7d'),next('Навсегда','forever')]]),
  [next('Разбанить','unban'),btn('Назад','users')]
 ]);
}

