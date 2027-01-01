import ts from 'typescript';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const sql=new DatabaseSync(':memory:');
for(const file of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())sql.exec(readFileSync('migrations/'+file,'utf8'));
const DB={batch:rows=>Promise.all(rows.map(row=>row.run())),prepare(text){return {first(key){return this.bind().first(key)},bind(...values){
 const s=sql.prepare(text);
 return {first:key=>key?s.get(...values)?.[key]:s.get(...values),all:()=>({results:s.all(...values)}),run:async()=>({meta:s.run(...values)})};
}}}};
const mod={};
const js=ts.transpileModule(readFileSync('src/account.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
const oauth=crypto.randomUUID(),session=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
let mode="music";
const mock=async(url,{headers})=>{
 if(mode==='invalid')return Response.json({result:{account:{uid:0,anonymous:true}}});
 if(mode==='html')return new Response('<html></html>');
 if(url==='https://api.music.yandex.net/account/status'){
  if(mode==='fallback')return new Response(null,{status:401});
  return Response.json({result:{account:{uid:123456}}});
 }
 assert.equal(url,'https://login.yandex.ru/info?format=json');
 assert.ok(headers.Authorization==='OAuth '+oauth);
 return Response.json({id:'123456'});
};
const access={},require=createRequire(new URL('./src/account.ts',import.meta.url));
new Function('exports','require','fetch',ts.transpileModule(readFileSync('src/access.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(access,require,mock);
new Function('exports','require','fetch',js)(mod,p=>p==='./access'?access:require(p),mock);
const env={DB,OAUTH_ENC_KEY:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
sql.exec("INSERT INTO users(id,login,salt,password_hash,created_at) VALUES('u','test','-','-',0)");
sql.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').run(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(session))).toString('base64'),'u',Date.now()+60000);
const link=async method=>mod.account(new Request('https://localhost/account/yandex/link',{method,headers:{Authorization:'Bearer '+session},body:JSON.stringify({token:oauth,club:true,role:'creator',badges:['creator']})}),env);
let previous='';
for(let n=0;n<2;n++){
 mode=n?'fallback':'music';
 const data=await (await link('POST')).json();
 assert.equal(data.error,undefined);
 assert.ok(data.linked&&!data.club&&!data.badges.length&&data.role==='user'&&!JSON.stringify(data).includes(oauth));
 const {iv,ciphertext}=sql.prepare('SELECT * FROM oauth_links').get();
 assert.ok(iv!==previous&&Buffer.from(iv,'base64').length===12&&!ciphertext.includes(oauth));
 const key=await crypto.subtle.importKey('raw',Buffer.from(env.OAUTH_ENC_KEY,'base64'),'AES-GCM',false,['decrypt']);
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(iv,'base64'),additionalData:new TextEncoder().encode('u:123456')},key,Buffer.from(ciphertext,'base64'));
 assert.ok(new TextDecoder().decode(raw)===oauth);
 previous=iv;
 assert.equal((await link('POST')).status,409);
 assert.equal((await (await link('DELETE')).json()).linked,false);
 assert.equal((await link('POST')).status,401);
 sql.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').run(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(session))).toString('base64'),'u',Date.now()+60000);
}
mode='invalid';assert.equal((await link('POST')).status,400);
mode='html';assert.equal((await (await link('POST')).json()).error,'YANDEX_RESPONSE');
mode='music';
assert.equal((await link('POST')).status,200);
const logout=await mod.account(new Request('https://local/account/logout',{method:'POST',headers:{Authorization:'Bearer '+session}}),env);
assert.equal(logout.status,200);
assert.equal(sql.prepare('SELECT count(*) n FROM oauth_links').get().n,1);
assert.equal(sql.prepare('SELECT count(*) n FROM sessions WHERE revoked_at IS NULL').get().n,0);
const again=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
sql.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').run(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(again))).toString('base64'),'u',Date.now()+60000);
const restored=await mod.account(new Request('https://localhost/account/yandex/session',{method:'POST',headers:{Authorization:'Bearer '+again}}),env);
assert.ok((await restored.json()).yandexToken===oauth);
console.log('OAuth mock, AES-GCM, distinct IVs, unlink and grant isolation OK');
