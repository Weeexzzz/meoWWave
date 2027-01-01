import ts from 'typescript';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const sql=new DatabaseSync(':memory:');
for(const file of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())sql.exec(readFileSync('migrations/'+file,'utf8'));
sql.exec("INSERT INTO tg_panel_owner VALUES(1,'123')");
const DB={batch:rows=>Promise.all(rows.map(row=>row.run())),prepare(text){return {first(key){return this.bind().first(key)},all(){return this.bind().all()},bind(...values){
 const s=sql.prepare(text);
 return {first:key=>key?s.get(...values)?.[key]:s.get(...values),all:()=>({results:s.all(...values)}),run:async()=>({meta:s.run(...values)})};
}}}};
const mod={},require=createRequire(new URL('./src/account.ts',import.meta.url));
crypto.subtle.timingSafeEqual??=require('node:crypto').timingSafeEqual;
let configured=false,answers=0,docs=0,callbacks=0;
async function mock(url,{body}){
 if(url.endsWith('/getWebhookInfo'))return Response.json({ok:true,result:{url:'https://local/tg/webhook',allowed_updates:configured?['message','callback_query']:['message']}});
 if(url.endsWith('/setWebhook')){
  const data=JSON.parse(body);
  assert.ok(data.allowed_updates.includes('callback_query')&&!data.drop_pending_updates);
  configured=true;return Response.json({ok:true,result:true});
 }
 if(url.endsWith('/answerCallbackQuery'))answers++;
 else{
  assert.ok(url.endsWith('/sendDocument'));
  const codes=(await body.get('document').text()).trim().split('\n');
  assert.equal(new Set(codes).size,1000);
  assert.ok(codes.every(code=>/^MEOW(-[A-HJ-NP-Z2-9]{4}){3}$/.test(code)));
  docs++;
 }
 return Response.json({ok:true,result:true});
}
for(const name of ['access','account','telegram']){
 const js=ts.transpileModule(readFileSync('src/'+name+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 new Function('exports','require','fetch',js)(mod[name]={},p=>mod[p.slice(2)]??require(p),mock);
}
const env={DB,TG_WEBHOOK_SECRET:crypto.randomUUID(),ADMIN_TG_IDS:'123',TG_BOT_TOKEN:'123:mock'};
let seq=0,buttons=[];
async function send(input,cb=false,id=123){
 const msg={message_id:4,chat:{type:'private',id},from:{id},text:input};
 const update=cb?{callback_query:{id:String(seq),from:{id},message:{...msg,from:{id:999}},data:input}}:{message:msg};
 const r=await mod.telegram.telegram(new Request('https://local/tg/webhook',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':env.TG_WEBHOOK_SECRET},body:JSON.stringify({...update,update_id:++seq})}),env);
 if(id!==123)return assert.equal(await r.text(),'OK');
 const result=await r.json();
 assert.equal(result.method,cb?'editMessageText':'sendMessage');
 buttons=result.reply_markup.inline_keyboard.flat();
 assert.ok(buttons.every(x=>Buffer.byteLength(x.callback_data)<=64));
 return result.text;
}
function click(label){
 const b=buttons.find(b=>b.text===label);
 assert.ok(b,'missing button '+label);callbacks++;
 return send(b.callback_data,true);
}
await send('promo',true,456);await send('/start',false,456);
await send('/start');assert.ok(configured);await click('Обязательные обновления');assert.deepEqual(buttons.map(b=>b.text),['Назад']);await click('Назад');await click('Промокоды');await click('Массовая генерация');await click('Клуб');await click('30 д');await click('7 д');
await send('1000');
assert.equal(docs,1);
assert.equal(sql.prepare('SELECT count(*) n FROM promo_codes WHERE duration_days=30 AND expires_at-created_at=604800000').get().n,1000);
const {batch_id}=sql.prepare('SELECT batch_id FROM promo_codes').get();
await click('Отозвать партию');await send(batch_id);
assert.equal(sql.prepare('SELECT count(*) n FROM promo_codes WHERE revoked_at IS NULL').get().n,0);
await click('Создать 1 шт');await click('Значок');await send('tester');
const result=await click('Без срока');
const code=result.match(/<pre>(.+)<\/pre>/)[1];
const hash=await mod.account.digest(code.replaceAll('-',''));
assert.equal(sql.prepare('SELECT value FROM promo_codes WHERE code_hash=?').get(hash).value,'tester');
assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM promo_codes').all()).includes(code));
sql.exec("INSERT INTO users(id,login,salt,password_hash,created_at) VALUES('u','qa_user','-','-',0)");
await send('/menu');await click('Пользователи');await send('qa_user');await click('Выдать награду');await click('Предмет');await send('ride:bike');
assert.equal(sql.prepare('SELECT value FROM user_grants').get().value,'ride:bike');
await click('Бан 1д');await send('QA reason');await click('Разбанить');await click('Выдать Клуб');
await send('/menu');await click('Журнал');
assert.equal(answers,callbacks);
assert.equal(sql.prepare('SELECT count(*) n FROM admin_audit').get().n,seq-2);
console.log('Telegram admin, permissions, callbacks, batch 1000, expiry, revoke, grants, audit OK');

