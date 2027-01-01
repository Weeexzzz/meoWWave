import {createHash} from 'node:crypto';
import '../lib/urls.js';
const {publicImage,rewriteJSON,rewriteToProxy}=globalThis.meowRoutes;
// Use the original request stream, including non-UTF8 uploads.
export const config = { api: { bodyParser: false } };
const origins = new Map([
  ['stats', 'https://meowwave-stats.a63468366.workers.dev'],
  ['rooms', 'https://meowwave.a63468366.workers.dev']
]);

export function target(req) {
  const url = new URL(req.url, 'https://proxy.invalid');
  const match = /^\/(rooms|stats)(?:\/(.*))?$/.exec(url.pathname);
  const route = match?.[1] ?? url.searchParams.get('route') ?? req.query?.route;
  const path = match ? match[2] || '' : url.searchParams.get('path') ?? req.query?.path ?? '';
  if(url.pathname==='/media'||route==='media'){
    const src=url.searchParams.get('url')??req.query?.url;
    return typeof src==='string' && publicImage(src)?new URL(src):null;
  }
  const origin = origins.get(route);
  if (!origin || typeof path !== 'string') return null;
  const upstream = new URL(origin);
  upstream.pathname = '/' + path.replace(/^\/+/, '');
  const params = url.searchParams;
  if (!params.size && req.query) {
    for (const [k,v] of Object.entries(req.query))
      for (const item of [v].flat()) params.append(k,item);
  }
  for (const [k,v] of params)
    if (k !== 'route' && k !== 'path') upstream.searchParams.append(k,v);
  return upstream;
}

async function body(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  if (req[Symbol.asyncIterator] && !req.readableEnded) {
    const chunks = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    if (chunks.length) return Buffer.concat(chunks);
  }
  const value = req.body;
  return value == null || typeof value === 'string' || value instanceof Uint8Array
    ? value : JSON.stringify(value);
}

// Range coordinates always refer to the final, uncompressed representation.
function serveBytes(req,res,upstream,data,range) {
  if(upstream.status===206 || upstream.status===416){
    for(const k of ['content-range','accept-ranges','etag','last-modified']){
      const value=upstream.headers.get(k);
      if(value)res.setHeader(k,value);
    }
  }else if(upstream.status===200 && req.method==='GET'){
    const tag='"'+createHash('sha256').update(data).digest('hex')+'"';
    res.setHeader('etag',tag);
    res.setHeader('accept-ranges','bytes');
    if(range && (!req.headers['if-range'] || req.headers['if-range']===tag)){
      const match=/^bytes=(\d*)-(\d*)$/i.exec(range);
      const n=data.length;
      const start=match?.[1]?Number(match[1]):Math.max(0,n-Number(match?.[2]));
      const end=match?.[1]&&match[2]?Math.min(n-1,Number(match[2])):n-1;
      if(!match||!Number.isSafeInteger(start)||start<0||start>end||start>=n){
        res.statusCode=416;
        res.setHeader('content-range','bytes */'+n);
        return res.end();
      }
      res.statusCode=206;
      res.setHeader('content-range','bytes '+start+'-'+end+'/'+n);
      data=data.subarray(start,end+1);
    }
  }
  if(req.method!=='HEAD' && ![204,304].includes(res.statusCode))res.setHeader('content-length',String(data.length));
  return res.end(data);
}

export default async function proxy(req, res) {
  res.setHeader('cache-control','private, no-store');
  const url = target(req);
  if (!url) { res.statusCode = 400; return res.end(); }
  const image=publicImage(url.href);
  if(image && !['GET','HEAD'].includes(req.method)){res.statusCode=405;return res.end()}
  const headers = new Headers();
  if(!image) for (const [key,value] of Object.entries(req.headers)) {
    const name = key.toLowerCase();
    if (['content-type','authorization','accept','origin','access-control-request-method',
         'access-control-request-headers'].includes(name) ||
        (name.startsWith('x-') && !/^x-(vercel|forwarded|real-ip|middleware|internal)/.test(name)))
      headers.set(name,value);
  }
  const range=req.method==='GET'?req.headers.range:null;
  if(range){
    res.setHeader('access-control-expose-headers','Content-Range, ETag, Accept-Ranges');
    // JSON is rewritten before slicing. Only immutable image paths can pass
    // ranges upstream without changing byte offsets.
    if(image || url.pathname.startsWith('/media/')){
      if(!/^bytes=(?:\d+-\d*|-\d+)$/i.test(range)){res.statusCode=416;return res.end()}
      headers.set('range',range);
      headers.set('accept-encoding','identity');
      if(req.headers['if-range'])headers.set('if-range',req.headers['if-range']);
    }
  }
  try {
    const response = await fetch(url, {
      method:req.method, headers, body:await body(req),
      redirect:'manual', signal:AbortSignal.timeout(10000)
    });
    let data = Buffer.from(await response.arrayBuffer());
    const type=response.headers.get('content-type')||'';
    const route=url.origin===origins.get('stats')?'stats':'rooms';
    if(image && response.status!==416){
      if(!response.ok||!/^image\/(?:png|webp|jpeg|gif|avif)(?:;|$)/i.test(type)){
        res.statusCode=response.status===404?404:502;return res.end();
      }
      res.setHeader('access-control-allow-origin','*');
      if(!range)res.setHeader('cache-control','public, max-age=86400');
      if(!range)res.setHeader('vercel-cdn-cache-control','public, s-maxage=86400');
    }else if(response.status!==206 && data.length && /^application\/json\b/i.test(type)){
      const json=JSON.parse(data.toString('utf8'));
      data=Buffer.from(JSON.stringify(rewriteJSON(json,route)));
    }else if(url.pathname==='/profile' && type.startsWith('text/html')){
      data=Buffer.from(data.toString('utf8').replace("fetch('/profiles/","fetch('/rooms/profiles/").replace("import('/rewards/","import('/rooms/rewards/"));
    }
    res.setHeader('x-content-type-options','nosniff');
    res.statusCode = response.status;
    for (const [key,value] of response.headers)
      if (key.startsWith('access-control-') ||
          ['content-type','content-disposition','retry-after','location','vary','www-authenticate'].includes(key))
        res.setHeader(key,key==='location'?rewriteToProxy(value,route):value);
    serveBytes(req,res,response,data,range);
  } catch (error) {
    res.statusCode = error.name === 'TimeoutError' ? 504 : 502;
    res.setHeader('x-meow-proxy-error','transport');
    res.setHeader('access-control-allow-origin','*');
    res.end();
  }
}
