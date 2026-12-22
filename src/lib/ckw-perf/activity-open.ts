// Browser only. Never persist attendance, credentials or approvals.
const ttl = 15000;
const day = () => new Intl.DateTimeFormat("en-CA", {
  timeZone:"Asia/Bangkok", year:"numeric", month:"2-digit", day:"2-digit"
}).format(new Date());
export const teacherCatalog = "/api/sa43-volunteer?scope=teacher&catalog=1";
async function read(token:string, path:string) {
  const response = await fetch(path, {
    headers:{Authorization:"Bearer "+token}, cache:"no-store"
  });
  return {response:{ok:response.ok,status:response.status},data:await response.json().catch(()=>null)};
}
type Entry = {promise:ReturnType<typeof read>, expires:number};
const entries = new Map<string,Entry>();
export function resetActivityReads(){ entries.clear(); }
export async function activityWrite<T>(run:()=>Promise<T>){
  resetActivityReads();
  try {return await run()} finally {resetActivityReads()}
}
export function openActivity(token:string,path:string,fresh=false){
  if(fresh) resetActivityReads();
  if(typeof window==="undefined" || !location.pathname.startsWith("/ckw-activity") || fresh || location.search.includes("request="))
    return read(token,path);
  const key=JSON.stringify([token,day(),path]);
  const existing=entries.get(key);
  if(existing && existing.expires>Date.now()) return existing.promise;
  if(entries.size>=3) entries.delete(entries.keys().next().value!);
  const entry:Entry={promise:read(token,path),expires:Infinity};
  entries.set(key,entry);
  const drop=()=>{if(entries.get(key)===entry)entries.delete(key)};
  entry.promise.then(({response,data})=>{
    if(!response.ok || !data || data.error || data.items===null){drop();return}
    entry.expires=Date.now()+ttl;
    setTimeout(drop,ttl);
  },drop);
  return entry.promise;
}
export function initialPath(href:string){
  switch(href){
    case "/ckw-activity/work/club": return "/api/teacher/club-attendance?initial=1";
    case "/ckw-activity/work/uniform": return "/api/teacher/uniform-attendance?initial=1&date="+encodeURIComponent(day());
    case "/ckw-activity/work/volunteer": return teacherCatalog;
  }
}
