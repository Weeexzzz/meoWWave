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
