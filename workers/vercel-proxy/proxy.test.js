import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {readFileSync} from 'node:fs';
import proxy, {target} from './api/proxy.js';

test('rewrites, nested routes and reserved query fields',()=>{
  const {rewrites}=JSON.parse(readFileSync(new URL('./vercel.json',import.meta.url)));
  assert.deepEqual(rewrites.map(r=>r.source),['/stats','/stats/:path*','/rooms','/rooms/:path*']);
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
