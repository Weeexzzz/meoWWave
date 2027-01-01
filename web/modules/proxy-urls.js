// Same module in the desktop app and the independently deployed Vercel root.
(()=>{
  const proxy='https://vercel-proxy-zeta-dun.vercel.app';
  const services=new Map([
    ['meowwave.a63468366.workers.dev','rooms'],
    ['meowwave-stats.a63468366.workers.dev','stats']
  ]);
  const publicHosts=new Set(['avatars.yandex.net','avatars.mds.yandex.net','avatars.yandex.ru','avatars.mds.yandex.ru']);
  function publicImage(value){
    try{
      const u=new URL(value);
      return u.protocol==='https:' && !u.username && !u.password && !u.port &&
        publicHosts.has(u.hostname) && /^\/get-(?:yapic|music-content|music-artist-pics|music-playlist|music-user-playlist)\/[a-zA-Z0-9._/-]+$/.test(u.pathname) && !u.search && !u.hash;
    }catch{return false}
  }
  function rewriteToProxy(value,service='rooms',host=proxy,key=''){
    if(typeof value!=='string'||value.length>8192)return value;
    if(/^\/(?![\/\\])/.test(value)){
      if(/^\/(?:rooms|stats)(?:\/|$)/.test(value))return host+value;
      if(/^\/(?:media|profiles?|account|auth|invite|rewards|assets|plus|ping|badge)(?:[/?#]|$)/.test(value)
        || /(?:url|uri|src|avatar|photo|cover|banner|image|file|link|invite)$/i.test(key))
        return host+'/'+service+value;
      return value;
    }
    if(!/^(?:https?:)?\/\//i.test(value))return value;
    try{
      const u=new URL(value,'https://localhost');
      if(u.port||u.username||u.password)return value;
      const route=services.get(u.hostname);
      if(route)return host+'/'+route+u.pathname+u.search+u.hash;
      if(publicImage(u.href))return host+'/media?url='+encodeURIComponent(u.href);
    }catch{}
    return value;
  }
  function rewriteJSON(data,service='rooms',host=proxy,key=''){
    if(!data||typeof data!=='object')return rewriteToProxy(data,service,host,key);
    for(const k of Object.keys(data))data[k]=rewriteJSON(data[k],service,host,Array.isArray(data)?key:k);
    return data;
  }
  globalThis.meowRoutes={rewriteToProxy,rewriteJSON,publicImage,proxy};
})();
