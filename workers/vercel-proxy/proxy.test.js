import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {readFileSync} from 'node:fs';
import proxy, {target} from './api/proxy.js';

test('rewrites, nested routes and reserved query fields',()=>{
  const {rewrites}=JSON.parse(readFileSync(new URL('./vercel.json',import.meta.url)));
  assert.deepEqual(rewrites.map(r=>r.source),['/stats','/stats/:path*','/rooms','/rooms/:path*','/media']);
  assert.equal(target({url:'/stats'}).href,'https://meowwave-stats.a63468366.workers.dev/');
  assert.equal(target({url:'/api/proxy?route=rooms&path=account%2Fme&x=a%2Bb&x=2'}).href,
    'https://meowwave.a63468366.workers.dev/account/me?x=a%2Bb&x=2');
  assert.equal(target({url:'/rooms/a/b?route=stats&path=c&x=1'}).pathname,'/a/b');
  assert.equal(target({url:'/api/proxy?route=other'}),null);
  assert.equal(target({url:'/api/proxy?route=stats&path=//example.org'}).host,'meowwave-stats.a63468366.workers.dev');
});

test('binary, JSON and text, credentials, CORS and upstream status',async t=>{
  const data=Buffer.from([0,255,1,128]);
  let sent;
  t.mock.method(globalThis,'fetch',async(url,params)=>{
    sent=params;
    return new Response(data,{status:409,headers:{'content-type':'application/octet-stream',
      'access-control-allow-origin':'*','set-cookie':'no'}});
  });
  for(const [method,payload,type] of [['PUT',data,'application/octet-stream'],['POST','Мяу','text/plain'],['DELETE','{"id":4}','application/json']]){
    const req=Object.assign(Readable.from([payload]),{method,url:'/rooms/nested/track',
      headers:{'content-type':type,authorization:'Bearer test','x-meow-version':'1','x-revoke':'abc',cookie:'no','x-forwarded-for':'no'}});
    const headers=new Headers();
    const res={setHeader:(k,v)=>headers.set(k,v),end:buf=>res.buf=buf};
    await proxy(req,res);
    assert.deepEqual(sent.body,Buffer.from(payload));
    assert.equal(sent.method,method);
    assert.equal(sent.headers.get('authorization'),'Bearer test');
    assert.equal(sent.headers.get('x-revoke'),'abc');
    assert.equal(sent.headers.get('content-type'),type);
    assert(!sent.headers.has('cookie')&&!sent.headers.has('x-forwarded-for'));
    assert.equal(res.statusCode,409);
    assert.deepEqual(res.buf,data);
    assert.equal(headers.get('access-control-allow-origin'),'*');
    assert.equal(headers.get('content-type'),'application/octet-stream');
    assert(!headers.has('set-cookie'));
  }
});

test('transport errors contain no request data',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw new Error('test')});
  const res={setHeader(){},end(data){assert.equal(data,undefined)}};
  await proxy({method:'GET',url:'/stats/ping?id=abc',headers:{}},res);
  assert.equal(res.statusCode,502);
});

test('rewrite nested JSON, preserve opaque fields and binary data', async t=>{
  const {rewriteJSON,proxy:p}=globalThis.meowRoutes;
  const obj={links:['https://meowwave-stats.a63468366.workers.dev/ping?x=3','/profiles/test'],
    profile:{photo:'/media/id',avatar:'https://avatars.yandex.net/get-yapic/0/0-0',bio:'текст',badge:'data:image/png;base64,QQ=='}};
  const json=JSON.stringify(obj);
  const expected=rewriteJSON(obj);
  assert.deepEqual(expected.links,[p+'/stats/ping?x=3',p+'/rooms/profiles/test']);
  assert.equal(expected.profile.photo,p+'/rooms/media/id');
  assert.equal(expected.profile.avatar,p+'/media?url=https%3A%2F%2Favatars.yandex.net%2Fget-yapic%2F0%2F0-0');
  assert.equal(expected.profile.badge,'data:image/png;base64,QQ==');
  assert.equal(JSON.stringify(rewriteJSON(expected)),JSON.stringify(expected));
  t.mock.method(globalThis,'fetch',async()=>new Response(json,{headers:{'content-type':'application/json;charset=utf-8'}}));
  const res={setHeader(){},end(data){this.bytes=data}};
  await proxy({method:'GET',url:'/rooms/account/me',headers:{}},res);
  assert.deepEqual(JSON.parse(res.bytes),expected);
});
test('public media is strictly scoped and never receives credentials',async t=>{
  const url=v=>'/media?url='+encodeURIComponent(v);
  for(const s of ['http://avatars.yandex.net/get-yapic/1','https://avatars.yandex.net:8080/get-yapic/1',
    'https://avatars.yandex.net@localhost/get-yapic/1','https://example.r2.dev/test',
    'https://avatars.yandex.net/get-yapic/1?url=bad','https://avatars.yandex.net/secret'])
    assert.equal(target({url:url(s)}),null);
  const data=Buffer.from([0,255,1,128]);
  let sent;
  t.mock.method(globalThis,'fetch',async(_,opts)=>{
    sent=opts;
    return new Response(data,{headers:{'content-type':'image/png'}});
  });
  const headers=new Headers(),res={setHeader:(k,v)=>headers.set(k,v),end(buf){this.buf=buf}};
  await proxy({method:'GET',url:url('https://avatars.yandex.net/get-yapic/0/0-0'),
    headers:{authorization:'Bearer test','x-account-ticket':'no'}},res);
  assert.deepEqual(res.buf,data);
  assert.equal(headers.get('cache-control'),'public, max-age=86400');
  assert.equal(sent.redirect,'manual');
  assert.equal([...sent.headers].length,0);
  await proxy({method:'GET',url:'/rooms/media/abc',headers:{authorization:'Bearer test'}},res);
  assert.equal(sent.headers.get('authorization'),'Bearer test');
  assert.equal(headers.get('cache-control'),'private, no-store');
});

test('desktop and deployed URL rules match when run from the monorepo',t=>{
  const client=new URL('../../web/modules/proxy-urls.js',import.meta.url);
  let desktop;
  try { desktop=readFileSync(client,'utf8') } catch(e) { if(e.code==='ENOENT')return t.skip('isolated Vercel project');throw e }
  assert.equal(desktop.replaceAll('\r',''),readFileSync(new URL('./lib/urls.js',import.meta.url),'utf8').replaceAll('\r',''));
});

test('binary Range, If-Range, unsatisfiable and native 206 on both runtimes',async t=>{
  const {handler}=await import('../yandex-proxy/index.mjs');
  const bytes=Buffer.alloc(27001);
  for(let i=0;i<bytes.length;i++)bytes[i]=i%251;
  let native=false;
  t.mock.method(globalThis,'fetch',async(u,o)=>{
    assert.equal(o.headers.get('authorization'),'Bearer mock');
    assert.equal(u.pathname,'/media/id');
    return native?new Response(bytes.subarray(12288,24576),{status:206,headers:{'content-type':'image/webp','content-range':'bytes 12288-24575/27001'}})
      :new Response(bytes,{headers:{'content-type':'image/webp'}});
  });
  const call=async(range,tag)=>{
    const headers={authorization:'Bearer mock',range};
    if(tag)headers['if-range']=tag;
    const res={h:{},setHeader(k,v){this.h[k]=v},end(b){this.bytes=b||Buffer.alloc(0)}};
    await proxy({url:'/rooms/media/id',method:'GET',headers},res);
    const y=await handler({httpMethod:'GET',queryStringParameters:{route:'rooms',path:'media/id'},headers:{...headers,authorization:undefined,'X-Meow-Authorization':'Bearer mock'}});
    assert.equal(y.statusCode,res.statusCode);
    assert.deepEqual(Buffer.from(y.body,'base64'),res.bytes);
    assert.equal(y.headers['content-range'],res.h['content-range']);
    return res;
  };
  const a=await call('bytes=0-12287');
  assert.equal(a.statusCode,206);
  assert.equal(a.h['content-range'],'bytes 0-12287/27001');
  const b=await call('bytes=12288-24575',a.h.etag);
  const c=await call('bytes=24576-36863',a.h.etag);
  assert.deepEqual(Buffer.concat([a.bytes,b.bytes,c.bytes]),bytes);
  assert.equal((await call('bytes=28000-')).statusCode,416);
  assert.equal((await call('bytes=10-20','"stale"')).statusCode,200);
  native=true;
  assert.deepEqual((await call('bytes=12288-24575')).bytes,b.bytes);
});
test('JSON is rewritten before slicing even inside multibyte text',async t=>{
  const json=JSON.stringify({name:'Мяу'.repeat(5000),url:'/media/a'});
  t.mock.method(globalThis,'fetch',async()=>new Response(json,{headers:{'content-type':'application/json'}}));
  const parts=[];
  for(let start=0;start<Buffer.byteLength(json);start+=12288){
    const res={setHeader(){},end(b){parts.push(b)}};
    await proxy({method:'GET',url:'/rooms/account/me',headers:{range:'bytes='+start+'-'+(start+12287)}},res);
    assert.equal(res.statusCode,206);
  }
  assert.deepEqual(JSON.parse(Buffer.concat(parts)),globalThis.meowRoutes.rewriteJSON(JSON.parse(json)));
});
