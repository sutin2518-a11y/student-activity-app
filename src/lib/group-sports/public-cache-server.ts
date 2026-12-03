import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { createPublicCache } from './public-cache-core';
import { groupStandings, esportsStandings, type EsGroup, type EsTeam, type EsMatch, type Team, type GroupMatch } from './central-standings';

// Dedicated anonymous client. Never use a service-role key, cookies, request headers,
// user JWT, or the browser's Supabase singleton on this public endpoint.
function publicDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing public Supabase configuration');
  // Reject accidentally configured privileged keys. Current project uses a legacy anon JWT.
  if (!key.startsWith('sb_publishable_')) {
    const payload = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString('utf8'));
    if (payload.role !== 'anon') throw new Error('Public cache requires an anon key');
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
const slug = 'phayao-secondary-group-sports-2569';
type QueryResult = { data: unknown; error: unknown };
function take(result: QueryResult) {
  if (result.error || result.data === null || result.data === undefined) throw new Error('Public read failed');
  return result.data;
}
function pickRows(data: unknown, fields: string[]) {
  if (!Array.isArray(data)) throw new Error('Invalid public rows');
  return data.map(row => {
    if (!row || typeof row !== 'object') throw new Error('Invalid public row');
    return Object.fromEntries(fields.filter(k => Object.prototype.hasOwnProperty.call(row, k) && (row[k] === null || ['string','number','boolean'].includes(typeof row[k]))).map(k => [k, row[k]]));
  });
}
const optionalRows = (r: QueryResult, fields: string[]) => r.error ? null : pickRows(r.data, fields);
async function loadSnapshot() {
  const db = publicDb();
  const comp = await db.from('sports_competitions').select('id,name,academic_year,status,start_date,end_date').eq('slug',slug).maybeSingle();
  const competition = take(comp) as {id:string};
  const id = competition.id;
  if (!id) throw new Error('Competition missing');
  const [schools,events,matches,medals,counts,football,esports,teams,boxing,athletics] = await Promise.all([
    db.from('sports_schools').select('id,school_code,name,director_name,district,province,status').order('name'),
    db.from('sports_events').select('id,competition_id,event_code,stage3_source,sport_name,event_type,gender_rule,level_rule,competition_format,max_athletes_per_entry,points_win,points_draw,points_loss,venue_name,status').eq('competition_id',id).neq('status','draft').order('sport_name'),
    db.from('sports_matches').select('id,competition_id,event_id,match_number,group_name,round_name,school_a_id,school_b_id,scheduled_at,venue_name,status').eq('competition_id',id).neq('status','draft').order('scheduled_at',{ascending:true}),
    db.from('sports_medals').select('id,competition_id,event_id,school_id,medal_type').eq('competition_id',id),
    db.rpc('sports_public_overview_counts',{p_comp:id}),
    db.from('sports_football_matches').select('id,event_id,stage,group_code,team1_name,team2_name,scheduled_date,start_time,venue_name,status,score1,score2').eq('competition_id',id).in('status',['published','completed']).limit(500),
    db.from('sports_esports_matches').select('id,event_id,stage,team1_id,team2_id,scheduled_date,start_time,venue_name,match_status,score1,score2').eq('competition_id',id).in('match_status',['scheduled','completed']).limit(500),
    db.from('sports_esports_group_teams').select('id,school_name').eq('competition_id',id).limit(600),
    db.rpc('sports_boxing_public',{p_comp:id}),
    db.rpc('sports_ath_public',{p_comp:id}),
  ]);
  const eventRows = take(events) as {id:string}[];
  const eventIds = new Set(eventRows.map(r=>r.id));
  const matchRows = (take(matches) as {id:string;event_id:string}[]).filter(r=>eventIds.has(r.event_id));
  const medalRows = (take(medals) as {event_id:string}[]).filter(r=>eventIds.has(r.event_id));
  const matchResults: unknown[] = [];
  for(let i=0;i<matchRows.length;i+=100) {
    const result = await db.from('sports_match_results').select('id,match_id,score_a,score_b,winner_school_id').in('match_id',matchRows.slice(i,i+100).map(m=>m.id));
    if (result.error && result.error.code==='PGRST205') continue; // original optional table behavior
    matchResults.push(...take(result) as unknown[]);
  }
  const count = counts.error ? null : Number((counts.data as {athletes?:unknown}|null)?.athletes);
  const filterEvents = (rows: Record<string,unknown>[] | null) => rows?.filter(r=>eventIds.has(String(r.event_id))) ?? null;
  return {
    version: 1, generatedAt: new Date().toISOString(), competition, schools: take(schools), events: eventRows,
    matches: matchRows, medals: medalRows, matchResults,
    athleteCount: count !== null && Number.isFinite(count) ? count : null,
    football: filterEvents(optionalRows(football,['id','event_id','stage','group_code','team1_name','team2_name','scheduled_date','start_time','venue_name','status','score1','score2'])),
    esports: filterEvents(optionalRows(esports,['id','event_id','stage','team1_id','team2_id','scheduled_date','start_time','venue_name','match_status','score1','score2'])),
    teams: optionalRows(teams,['id','school_name']),
    boxing: filterEvents(optionalRows(boxing,['id','event_id','round_name','scheduled_date','start_time','venue_name','status','red_school','blue_school','winner_school'])),
    athletics: filterEvents(optionalRows(athletics,['id','event_id','code','label','no','day','report','start','round','kind','phase','state','status']))?.filter(r=>r.status==='published') ?? null,
  };
}
async function loadLiveBoard() {
  const db = publicDb();
  const r = await db.rpc('sports_live_board_v1');
  const rows = pickRows(take(r),['id','event_id','special_source','special_code','special_number','sport_name','round_name','scheduled_day','scheduled_time','scheduled_at','venue_name','status','display_team_a','display_team_b','score_a','score_b','winner_school','is_session','status_label','updated_at']);
  // Even if the RPC changes, permission/fixture write tokens never enter the cache.
  return {version:1,generatedAt:new Date().toISOString(),rows:rows.map(row=>({...row,operator:false,can_manage:false}))};
}
export const getPublicSnapshot = createPublicCache(loadSnapshot);
export const getPublicLiveBoard = createPublicCache(loadLiveBoard);
export const publicHeaders = {'Cache-Control':'public, max-age=0, must-revalidate','Vercel-CDN-Cache-Control':'public, s-maxage=30'};
export const failureHeaders = {'Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store'};

// Standings are computed with the existing pure functions, never a new scoring rule.
async function pages<T>(get:(from:number,to:number)=>PromiseLike<QueryResult>):Promise<T[]> {
  const rows:T[]=[];
  for(let from=0;from<20000;from+=200) {
    const data=take(await get(from,from+199));
    if(!Array.isArray(data)) throw new Error('Invalid public rows');
    rows.push(...data as T[]);
    if(data.length<200) return rows;
  }
  throw new Error('Public standings exceed row limit');
}
async function loadStandings(comp:string,id:string,code:string) {
  const db=publicDb();
  // Fresh permission/publication check on each cache fill. The supplied id never
  // selects a different competition or an unpublished event.
  const event=take(await db.from('sports_events').select('id,event_code,status').eq('competition_id',comp).eq('id',id).neq('status','draft').maybeSingle()) as {event_code:string};
  if(event.event_code?.split('-')[1]!==code)throw new Error('Public division unavailable');
  if(code==='ES') {
    const [groups,teams,matches]=await Promise.all([
      pages<EsGroup>((a,b)=>db.from('sports_esports_groups').select('id,group_code,sort_order').eq('competition_id',comp).eq('event_id',id).order('id').range(a,b)),
      pages<EsTeam>((a,b)=>db.from('sports_esports_group_teams').select('id,group_id,school_name,seed_order').eq('competition_id',comp).eq('event_id',id).order('id').range(a,b)),
      pages<EsMatch>((a,b)=>db.from('sports_esports_matches').select('id,group_id,stage,match_status,team1_id,team2_id,score1,score2,duration_minutes,team1_kills,team2_kills').eq('competition_id',comp).eq('event_id',id).eq('stage','group').eq('match_status','completed').order('id').range(a,b)),
    ]);
    if(matches.some(m=>!groups.some(g=>g.id===m.group_id)))throw new Error('Invalid group');
    return {version:1,generatedAt:new Date().toISOString(),groups:esportsStandings(groups,teams,matches)};
  }
  if(code!=='FB'&&code!=='FS'&&code!=='BB'&&code!=='VB'&&code!=='ST')throw new Error('Unsupported sport');
  const [teams,matches]=await Promise.all([
    pages<Team>((a,b)=>db.from('sports_football_group_teams').select('id,group_code,school_name,seed_order').eq('competition_id',comp).eq('event_id',id).order('id').range(a,b)),
    pages<GroupMatch>((a,b)=>db.from('sports_football_matches').select('id,group_code,stage,status,team1_name,team2_name,score1,score2,penalty1,penalty2,volleyball_forfeit,takraw_forfeit').eq('competition_id',comp).eq('event_id',id).eq('stage','group').eq('status','completed').order('id').range(a,b)),
  ]);
  if(matches.some(m=>!m.group_code))throw new Error('Invalid group');
  return {version:1,generatedAt:new Date().toISOString(),groups:groupStandings(code,teams.sort((a,b)=>a.seed_order-b.seed_order),matches)};
}
const standingsCaches=new Map<string,()=>ReturnType<typeof loadStandings>>();
export async function getPublicStandings(id:string) {
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return null;
  const snapshot=await getPublicSnapshot();
  const event=(snapshot.events as {id:string;event_code?:string;status?:string}[]).find(e=>e.id===id&&e.status!=='draft');
  const code=event?.event_code?.split('-')[1]||'';
  if(!['FB','FS','BB','VB','ST','ES'].includes(code))return null;
  const key=`${snapshot.competition.id}:${id}:${code}`;
  let cached=standingsCaches.get(key);
  if(!cached){
    if(standingsCaches.size>=128){const first=standingsCaches.keys().next().value;if(first)standingsCaches.delete(first);}
    cached=createPublicCache(()=>loadStandings(snapshot.competition.id,id,code));standingsCaches.set(key,cached);
  }
  return cached();
}
