export type Policy={minimum_version:string};
export const policy=(db:D1Database)=>db.prepare('SELECT minimum_version FROM app_access WHERE id=1').first<Policy>();
const version=/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export function satisfies(actual:string,minimum:string){
 if(!version.test(actual)||!version.test(minimum))return false;
 const a=actual.split('.').map(Number),b=minimum.split('.').map(Number);
 for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];
 return true;
}
export async function gate(db:D1Database,req:Request){
 const p=await policy(db);
 if(!p)throw Error('Missing access policy');
 if(p.minimum_version&&!satisfies(req.headers.get('X-Meow-Version')||'',p.minimum_version))
  return Response.json({ok:false,error:'UPDATE_REQUIRED',minimum:p.minimum_version},{status:426,headers:{'Cache-Control':'no-store'}});
}
export async function published(tag:string){
 if(!version.test(tag))return false;
 const response=await fetch('https://api.github.com/repos/Weeexzzz/meoWWave/releases/latest',{
  headers:{'User-Agent':'meoWWave-release-check','Accept':'application/vnd.github+json'},signal:AbortSignal.timeout(6000)
 });
 if(!response.ok)return false;
 const r:any=await response.json();
 return !r.draft&&!r.prerelease&&[tag,'v'+tag].includes(r.tag_name)&&r.assets?.some((a:any)=>
   /setup.*\.exe$/i.test(a.name)&&a.size>0&&a.size<=268435456&&/^sha256:[a-f0-9]{64}$/i.test(a.digest)&&
   a.browser_download_url?.startsWith('https://github.com/Weeexzzz/meoWWave/releases/download/'+r.tag_name+'/'));
}
