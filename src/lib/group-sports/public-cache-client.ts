// Only fixed same-origin, anonymous read endpoints; no user data or auth headers.
export const sharedSportsCacheEnabled = process.env.NEXT_PUBLIC_SPORTS_SHARED_CACHE !== 'off'
  && Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
type PublicSnapshot = {
  version: number; generatedAt:string; competition:unknown; schools:unknown; events:unknown; matches:unknown; medals:unknown; matchResults:unknown;
  athleteCount:number|null; football:unknown; esports:unknown; teams:unknown; boxing:unknown; athletics:unknown;
};
async function readPublic<T>(path:string):Promise<T|null> {
  const r = await fetch(path,{credentials:'omit',signal:AbortSignal.timeout(20_000)});
  if(r.status===404) return null; // rolling deployment only; do not fan out on overload
  if(!r.ok) throw new Error('ไม่สามารถโหลดข้อมูลสาธารณะได้ กรุณาลองใหม่');
  const body=await r.json();
  if(body?.version!==1) throw new Error('Public cache version mismatch');
  return body as T;
}
export const readPublicSnapshot=()=>readPublic<PublicSnapshot>('/api/group-sports/public-snapshot');
export const readPublicLiveBoard=()=>readPublic<{version:number; rows:unknown}>('/api/group-sports/public-live-board');
export function publicResult(data:unknown) {return {data,error:data===null?{code:'CACHE_OPTIONAL',message:'Public data unavailable'}:null};}

export const readPublicStandings=(id:string)=>readPublic<{version:number; generatedAt:string; groups:import("./central-standings").StandingGroup[]}>(`/api/group-sports/public-standings/${encodeURIComponent(id)}`);
