// Adapter for the standard Yandex Cloud Functions HTTP event (Node.js 22+).
export async function handler(event) {
  const requestHeaders=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
  // Cloud Functions strips Authorization before the HTTP event reaches us.
  if(requestHeaders['x-meow-authorization']){
    requestHeaders.authorization=requestHeaders['x-meow-authorization'];
    delete requestHeaders['x-meow-authorization'];
  }
  const params=new URLSearchParams();
  for(const [k,v] of Object.entries({...event.queryStringParameters,...event.multiValueQueryStringParameters}))
    for(const entry of [v].flat())params.append(k,entry);
  const path=event.path||event.requestContext?.path||'';
  const routed=/^\/(?:stats|rooms|media)(?:\/|$)/.test(path);
  const req={method:event.httpMethod||event.requestContext?.httpMethod||'GET',
    url:(routed?path:'/api/proxy')+'?'+params,headers:requestHeaders,
    body:event.body==null?undefined:Buffer.from(event.body,event.isBase64Encoded?'base64':'utf8')};
  const headers={};
  let body='';
  const res={statusCode:200,setHeader(k,v){
    if(k!=='vercel-cdn-cache-control'&&k!=='content-length')headers[k]=v;
  },end(chunk){body=chunk?Buffer.from(chunk).toString('base64'):''}};
  await proxy(req,res);
  return {statusCode:res.statusCode,headers,body,isBase64Encoded:true};
}
