"use client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { sharedSportsCacheEnabled, readPublicLiveBoard, publicResult } from "@/lib/group-sports/public-cache-client";
import { deriveScheduledMatchPhase, type ScheduledMatchPhase } from "@/lib/group-sports/scheduled-match-phase";
import { summarizeMatchScope } from "@/lib/group-sports/match-scope-summary";
import GalleryPreview from "@/components/group-sports/GalleryPreview";
import "./sports-games-home.css";
import "./score-report.css";
import SchoolEmblem, { schoolEmblemPath } from "@/components/group-sports/SchoolEmblem";

type School = { id: string; name: string };
type Event = { id: string; sport_name: string; event_type: string; event_code?: string | null; status?: string; venue_name?: string | null };
type Match = {
  id: string; event_id: string; round_name: string; group_name?: string | null;
  school_a_id?: string | null; school_b_id?: string | null;
  scheduled_at?: string | null; venue_name?: string | null; status: string;
  display_team_a?:string; display_team_b?:string; score_a?:number|null;score_b?:number|null;
  special_source?:"football"|"esports"|"boxing"|"athletics";
  special_code?:string|null; special_number?:string|null;
  is_session?:boolean; status_label?:string;
  sport_name?:string; scheduled_day?:string|null; scheduled_time?:string|null;
  winner_school?:string|null; updated_at?:string|null; can_manage?:boolean; operator?:boolean;
  live_version?:string|null; fixture_version?:string|null;
};
type Result = { match_id: string; score_a: number; score_b: number };
type Medal = { school_id: string; event_id: string; medal_type: "gold" | "silver" | "bronze" };
type Entry = { athlete_count?: number };
type EventResult = { id: string; event_id: string; school_id: string; rank?: number | null; entry_name: string; performance_value?: number | null; performance_unit?: string | null };
type News = { id: string; title: string; details: string; published_at?: string | null };
type Dest = "schedule" | "matches" | "medals" | "schools" | "events" | "entries" | "announcements" | "school_info";

export type SportsGamesHomeProps = {
  schools: School[]; events: Event[]; matches: Match[]; results: Result[];
  medals: Medal[]; entries: Entry[]; eventResults: EventResult[];
  specialMatches: Match[];
  announcements: News[]; athleteCount: number | null;
  onNavigate: (destination: Dest) => void;
};

// Intl constructors are expensive (especially inside Array.sort). Reuse them.
const thaiDateFormatter=new Intl.DateTimeFormat("th-TH", {timeZone:"Asia/Bangkok",day:"numeric",month:"short",year:"numeric"});
const thaiTimeFormatter=new Intl.DateTimeFormat("th-TH", {timeZone:"Asia/Bangkok",hour:"2-digit",minute:"2-digit",hour12:false});
const bangkokKeyFormatter=new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"});
function dateParts(value?: string | null) {
  if (!value) return { date: "รอกำหนด", time: "--:--", key: "" };
  const d = new Date(value);
  if (Number.isNaN(d.valueOf())) return { date: "รอกำหนด", time: "--:--", key: "" };
  return {date:thaiDateFormatter.format(d),time:thaiTimeFormatter.format(d),key:bangkokKeyFormatter.format(d)};
}

function sportGlyph(sport: string) {
  if (/ฟุตบอล|ฟุตซอล/i.test(sport)) return "⚽";
  if (/กรีฑา|วิ่ง|กระโดด|ขว้าง/i.test(sport)) return "🏃";
  if (/วอลเลย์|เซปักตะกร้อ|ตะกร้อ/i.test(sport)) return "🏐";
  if (/บาสเกต/i.test(sport)) return "🏀";
  if (/มวย/i.test(sport)) return "🥊";
  if (/เทเบิลเทนนิส|ปิงปอง/i.test(sport)) return "🏓";
  if (/เปตอง/i.test(sport)) return "🎯";
  if (/RoV|E-Sport|อีสปอร์ต/i.test(sport)) return "🎮";
  if (/แบดมินตัน/i.test(sport)) return "🏸";
  return "🏅";
}

function sportGroup(value: string) {
  const name = value.trim();
  if (/RoV|E-Sport|อีสปอร์ต/i.test(name)) return "E-Sport (RoV)";
  if (/ฟุตซอล/i.test(name)) return "ฟุตซอล";
  if (/ฟุตบอล/i.test(name)) return "ฟุตบอล";
  if (/บาสเกต/i.test(name)) return "บาสเกตบอล";
  if (/วอลเลย์บอล/i.test(name)) return "วอลเลย์บอล";
  if (/เซปักตะกร้อ|ตะกร้อ/i.test(name)) return "เซปักตะกร้อ";
  if (/เปตอง/i.test(name)) return "เปตอง";
  if (/เทเบิลเทนนิส|ปิงปอง/i.test(name)) return "เทเบิลเทนนิส";
  if (/มวย/i.test(name)) return "มวยสากลสมัครเล่น";
  if (/กรีฑา|วิ่ง|กระโดด|ขว้าง/i.test(name)) return "กรีฑา";
  const fragment = name.split(/\s+(?:รุ่น|ประเภท|ชาย|หญิง|ไม่จำกัด|อายุ|คู่|เดี่ยว|ม\.)/)[0];
  return fragment || name;
}

const SPORT_ORDER = ["E-Sport (RoV)","ฟุตบอล","ฟุตซอล","บาสเกตบอล","วอลเลย์บอล","เซปักตะกร้อ","เปตอง","เทเบิลเทนนิส","มวยสากลสมัครเล่น","กรีฑา"];
const isLiveMatch = (match: Match) => match.status === "live" || match.status === "in_progress";

// Cache date/time per fixture object; sorting no longer re-formats the same timestamp repeatedly.
const fixtureClockCache = new WeakMap<Match,{at:Match["scheduled_at"];day:Match["scheduled_day"];time:Match["scheduled_time"];dayKey:string;timeKey:string}>();
function fixtureClock(m:Match) {
  const cached=fixtureClockCache.get(m);
  if(cached && cached.at===m.scheduled_at && cached.day===m.scheduled_day && cached.time===m.scheduled_time)return cached;
  const d=m.scheduled_at?new Date(m.scheduled_at):null;
  const valid=d!==null&&!Number.isNaN(d.valueOf());
  const value={at:m.scheduled_at,day:m.scheduled_day,time:m.scheduled_time,
    dayKey:m.scheduled_day||(valid&&d?bangkokKeyFormatter.format(d):""),
    timeKey:m.scheduled_time?m.scheduled_time.slice(0,5):valid&&d?thaiTimeFormatter.format(d):"--:--"};
  fixtureClockCache.set(m,value);return value;
}
function matchDay(m:Match) {return fixtureClock(m).dayKey;}
function matchTime(m:Match) {return fixtureClock(m).timeKey;}
function matchDate(m:Match) { return m.scheduled_day ? dateParts(`${m.scheduled_day}T12:00:00+07:00`).date : dateParts(m.scheduled_at).date; }
function orderMatches(a:Match,b:Match) { return (matchDay(a)||"9999-12-31").localeCompare(matchDay(b)||"9999-12-31") || (matchTime(a)==="--:--"?"99:99":matchTime(a)).localeCompare(matchTime(b)==="--:--"?"99:99":matchTime(b)) || a.id.localeCompare(b.id); }
// Score Report Cards v4: scheduled start uses Bangkok time; official results always win.
function scheduledStart(m:Match):number {
  const day=matchDay(m),time=matchTime(m);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^\d{2}:\d{2}$/.test(time))return NaN;
  const fullTime=m.scheduled_time&&/^\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(m.scheduled_time)?m.scheduled_time:`${time}:00`;
  return Date.parse(`${day}T${fullTime}+07:00`);
}
function earlyLive(m:Match,now:number):boolean {
  if(m.is_session||m.special_source==="athletics"||(!isLiveMatch(m)&&m.status!=="awaiting_result"))return false;
  const start=scheduledStart(m),changed=m.live_version?Date.parse(m.live_version):NaN;
  return !Number.isFinite(start)||now<start||(Number.isFinite(changed)&&changed<start);
}
function safeReportMatch(m:Match,now:number):Match {
  return earlyLive(m,now)?{...m,status:"scheduled",status_label:undefined,score_a:null,score_b:null}:m;
}
function matchLabel(m:Match) { return m.status_label || (isLiveMatch(m)?"กำลังแข่งขัน":m.status==="awaiting_result"?"รอผลทางการ":m.status==="completed"?"จบการแข่งขัน":"รอแข่งขัน"); }
// Score Report Cards v1: shared visual treatment for official and live scores.
// Score Report Cards v2: existing school emblems.
function scoreEmblemName(name:string,registeredName?:string):string {
  if(registeredName) return registeredName;
  if(schoolEmblemPath(name)) return name;
  // Only exact known aliases, no substring/fuzzy matching for unresolved bracket slots.
  const key=name.normalize("NFKC").trim().replace(/^โรงเรียน\s*/u, "").replace(/\s+/gu, "");
  if(key==="เฉลิมพระเกียรติ"||key==="เฉลิมพระเกียรติฯ") return "โรงเรียนเฉลิมพระเกียรติสมเด็จพระศรีนครินทร์ พะเยา";
  return name;
}
function ReportScorePair({home,away,homeSchool,awaySchool,score,noScoreLabel="VS"}:{home:string;away:string;homeSchool?:string;awaySchool?:string;noScoreLabel?:string;score?:{score_a:number;score_b:number}|null}) {
  const hasScore=score!=null&&Number.isFinite(score.score_a)&&Number.isFinite(score.score_b);
  return <div className="phg-score-pair">
    {[home,away].map((name,index)=><div className="phg-score-team" key={index} style={{gridColumn:index===0?1:3,gridRow:1}}>
      {(() => { const emblemName=scoreEmblemName(name,index===0?homeSchool:awaySchool); return schoolEmblemPath(emblemName) ? <div className="phg-score-emblem"><SchoolEmblem schoolName={emblemName}/></div> : <span className="phg-score-emblem-empty" aria-hidden="true">—</span>; })()}
      <strong>{name}</strong>
    </div>)}
    <div className={`phg-score-number ${hasScore?"":"is-no-score"}`} style={{gridColumn:2,gridRow:1}} aria-label={hasScore?`คะแนน ${score.score_a} ต่อ ${score.score_b}`:noScoreLabel==="VS"?"ยังไม่มีคะแนน":noScoreLabel}>{hasScore?`${score.score_a} : ${score.score_b}`:noScoreLabel}</div>
  </div>;
}

// Only official head-to-head results; never include temporary live scores or sessions.
function latestTickerMatches(matches:Match[],scoreFor:(m:Match)=>{score_a:number;score_b:number}|null):Match[] {
  const seen=new Set<string>();
  return matches.filter(m=>{
    if(m.status!=="completed"||m.is_session)return false;
    const score=scoreFor(m);
    return (score!=null&&Number.isFinite(score.score_a)&&Number.isFinite(score.score_b))||!!m.winner_school?.trim();
  }).sort((a,b)=>(Date.parse(b.updated_at||b.scheduled_at||"")||0)-(Date.parse(a.updated_at||a.scheduled_at||"")||0)||orderMatches(b,a)).filter(m=>{
    if(seen.has(m.id))return false;
    seen.add(m.id);return true;
  }).slice(0,12);
}

function StatGlyph({kind}:{kind:"schools"|"events"|"athletes"|"live"}) {
  const common = {viewBox:"0 0 24 24",width:42,height:42,fill:"none",stroke:"currentColor",strokeWidth:2.2,strokeLinecap:"round" as const,strokeLinejoin:"round" as const,"aria-hidden":true as const};
  if (kind === "schools") return <svg {...common}><circle cx="8" cy="8" r="3"/><circle cx="17" cy="8" r="2.5"/><path d="M2 20v-2c0-3 2.7-5 6-5s6 2 6 5v2H2Zm13-7c3.3 0 7 1.6 7 5v2h-5"/><path d="M11 6c.6-1 1.6-1.7 3-1.7"/></svg>;
  if (kind === "events") return <svg {...common}><circle cx="16" cy="3.5" r="2"/><path d="m13 8 4 2 4-2M11 13l4-5-4-2-5 5m7-1 1 5 4 5M11 13l-5 4-4 1m9-5 2-1"/></svg>;
  if (kind === "athletes") return <svg {...common}><circle cx="10" cy="7" r="3.5"/><path d="M3 21v-2.5C3 15 5.5 13 10 13s7 2 7 5.5V21H3ZM17.3 8.5l2.2 2.3L23 6.5"/></svg>;
  return <svg {...common}><circle cx="12" cy="13" r="8.5"/><path d="M12 8v5l3.5 2.5M9 1h6M12 1v3M18.5 5l1.8-1.5"/></svg>;
}

// ย่อเฉพาะการแสดงผลบนตารางเหรียญ ไม่เปลี่ยนชื่อโรงเรียนในฐานข้อมูล
function medalSchoolLabel(name:string) {
  if (/เฉลิมพระเกียรติ/i.test(name)) return "เฉลิมพระเกียรติฯ";
  return name.replace(/^โรงเรียน\s*/, "");
}

const fmt = (value: number) => value.toLocaleString("th-TH");

function SportsGamesHome({
  schools, events, matches, results, medals, entries, eventResults, specialMatches, announcements, athleteCount, onNavigate,
}: SportsGamesHomeProps) {
  const [statsOpen,setStatsOpen]=useState(false);
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [sportFilter, setSportFilter] = useState("all");
  const [liveSportFilter, setLiveSportFilter] = useState("all");
  const [schoolFilter, setSchoolFilter] = useState("all");
  // One selector controls the summary, status counts and visible fixtures.
  const [matchDateScope,setMatchDateScope]=useState("today");
  const [activeId,setActiveId]=useState("");
  const [reportStatus,setReportStatus]=useState("all");
  const [tickerPaused,setTickerPaused]=useState(false);
  const [clockNow,setClockNow]=useState(0);
  const [allLimit,setAllLimit]=useState(4);
  const [liveLimit,setLiveLimit]=useState(4);
  const [pendingLimit,setPendingLimit]=useState(4);
  const [upcomingLimit,setUpcomingLimit]=useState(4);
  const [finalLimit,setFinalLimit]=useState(4);
  const resetReport=()=>{setActiveId("");setReportStatus("all");setAllLimit(4);setLiveLimit(4);setPendingLimit(4);setUpcomingLimit(4);setFinalLimit(4);};
  const [board,setBoard]=useState<Match[]|null>(null);
  const [boardError,setBoardError]=useState(false);
  const requestRef=useRef(0);
  const boardInFlight=useRef(false);
  const lastBoardAttempt=useRef(0);
  const refreshBoard=useCallback(async()=>{
    if(document.hidden || boardInFlight.current)return;
    lastBoardAttempt.current=Date.now();
    const revision=++requestRef.current;
    boardInFlight.current=true;
    try {
      // The pulse RPC hashes the entire board, so a separate pulse doubles
      // server work when data changes. Read the board directly once per minute.
      const {data:localSession,error:sessionError}=await supabase.auth.getSession();
      const cached=sharedSportsCacheEnabled && !localSession.session && !sessionError
        ? await readPublicLiveBoard() : null;
      const r=cached ? publicResult(cached.rows) : await supabase.rpc("sports_live_board_v1");
      if(revision!==requestRef.current)return;
      if(r.error||!Array.isArray(r.data)) {setBoardError(true);return;}
      setBoard(r.data as Match[]);setBoardError(false);return r.data as Match[];
    } catch {if(revision===requestRef.current)setBoardError(true);}
    finally {if(revision===requestRef.current)boardInFlight.current=false;}
  },[]);
  // Recalculate schedule labels locally, even if referees never touch LIVE.
  // Polling the official board stays independent; this interval does not hit Supabase.
  useEffect(()=>{
    const clock=()=>setClockNow(Date.now());
    clock();
    const tick=window.setInterval(clock,30_000);
    const visible=()=>{if(!document.hidden)clock();};
    document.addEventListener("visibilitychange",visible);
    return()=>{window.clearInterval(tick);document.removeEventListener("visibilitychange",visible);};
  },[]);
  useEffect(()=>{
    void refreshBoard();
    const timer=window.setInterval(()=>void refreshBoard(),60_000);
    const visible=()=>{if(!document.hidden && Date.now()-lastBoardAttempt.current>=60_000)void refreshBoard();};
    document.addEventListener("visibilitychange",visible);
    let authTimer:number|undefined;
    let lastUser:string|undefined;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      const uid=session?.user?.id||"";
      if(event==="INITIAL_SESSION" && lastUser===undefined){lastUser=uid;return;}
      if(lastUser===uid)return;
      lastUser=uid;setBoard(null);requestRef.current++;boardInFlight.current=false;lastBoardAttempt.current=0;
      window.clearTimeout(authTimer);authTimer=window.setTimeout(()=>void refreshBoard(),0);
    });
    return()=>{requestRef.current++;boardInFlight.current=false;lastBoardAttempt.current=0;window.clearInterval(timer);document.removeEventListener("visibilitychange",visible);window.clearTimeout(authTimer);subscription.unsubscribe();};
  },[refreshBoard]);
  const schoolById = useMemo(() => new Map(schools.map(s => [s.id, s.name])), [schools]);
  const eventById = useMemo(() => new Map(events.map(e => [e.id, e])), [events]);
  const resultByMatch = useMemo(() => new Map(results.map(r => [r.match_id, r])), [results]);
  const allGroups = useMemo(() => [...new Set(events.map(e => sportGroup(e.sport_name)))].sort((a,b)=>a.localeCompare(b,"th")), [events]);
  const medalsFiltered = useMemo(() => sportFilter === "all" ? medals : medals.filter(m => {
    const e = eventById.get(m.event_id);
    return e && sportGroup(e.sport_name) === sportFilter;
  }), [medals,sportFilter,eventById]);
  const medalRows = useMemo(() => schools.map(s => {
    const mine = medalsFiltered.filter(m => m.school_id === s.id);
    const gold = mine.filter(m => m.medal_type === "gold").length;
    const silver = mine.filter(m => m.medal_type === "silver").length;
    const bronze = mine.filter(m => m.medal_type === "bronze").length;
    return { id: s.id, name: s.name, gold, silver, bronze, total: mine.length };
  }).sort((a,b) => b.gold-a.gold || b.silver-a.silver || b.bronze-a.bronze || a.name.localeCompare(b.name,"th")), [schools,medalsFiltered]);
  const getSchool = (id?: string | null) => (id ? schoolById.get(id) : null) || "รอระบุโรงเรียน";
  const boardEventNames=useMemo(()=>{const names=new Map<string,string|undefined>();for(const m of board||[])if(!names.has(m.event_id))names.set(m.event_id,m.sport_name);return names;},[board]);
  const getEvent = (id: string) => eventById.get(id)?.sport_name || boardEventNames.get(id) || "รายการแข่งขัน";
  const rawMatches = useMemo(()=>board === null ? [...matches, ...specialMatches.filter(m=>m.special_source!=="athletics")] : [...matches.filter(m=>!eventById.get(m.event_id)?.event_code?.startsWith("GS3-")), ...board],[board,matches,specialMatches,eventById]);
  const allMatches=useMemo(()=>rawMatches.map(m=>safeReportMatch(m,clockNow)),[rawMatches,clockNow]);
  const goMatch = (m: Match) => {
    if (m.special_source === "football") window.location.assign(getEvent(m.event_id).includes("เทเบิลเทนนิส") ? "/group-sports/table-tennis" : getEvent(m.event_id).includes("เปตอง") ? "/group-sports/petanque" : getEvent(m.event_id).includes("เซปักตะกร้อ") ? "/group-sports/takraw" : getEvent(m.event_id).includes("วอลเลย์บอล") ? "/group-sports/volleyball" : getEvent(m.event_id).includes("บาสเกตบอล") ? "/group-sports/basketball" : getEvent(m.event_id).includes("ฟุตซอล") ? "/group-sports/futsal" : "/group-sports/football");
    else if (m.special_source === "boxing") window.location.assign("/group-sports/boxing");
    else if (m.special_source === "esports") window.location.assign("/group-sports/esports");
    else if (m.special_source === "athletics") window.location.assign(`/group-sports/athletics${m.special_code ? `?code=${encodeURIComponent(m.special_code)}` : ""}`);
    else onNavigate("matches");
  };
  const displaySchoolA = (m:Match) => m.display_team_a || getSchool(m.school_a_id);
  const displaySchoolB = (m:Match) => m.display_team_b || getSchool(m.school_b_id);
  const matchScore = (m:Match) => m.special_source
    ? (m.score_a == null || m.score_b == null ? null : { score_a:m.score_a, score_b:m.score_b })
    : resultByMatch.get(m.id) || null;
  const todayKey=bangkokKeyFormatter.format(new Date(clockNow));
  // One computation per fixture/tick: avoids repeated timezone parsing in filters.
  const phaseById=useMemo(()=>new Map(allMatches.map(m=>[m.id,deriveScheduledMatchPhase({
    status:m.status, startMs:scheduledStart(m), nowMs:clockNow,
    sportName:eventById.get(m.event_id)?.sport_name||boardEventNames.get(m.event_id)||m.sport_name||"",
    isSession:m.is_session,
    teamA:m.display_team_a||(m.school_a_id?schoolById.get(m.school_a_id):undefined),
    teamB:m.display_team_b||(m.school_b_id?schoolById.get(m.school_b_id):undefined),
  })] as const)),[allMatches,clockNow,eventById,boardEventNames,schoolById]);
  const phaseOf=(m:Match):ScheduledMatchPhase=>phaseById.get(m.id)||"upcoming";
  const liveBoardMatches=allMatches.filter(m=>!(["excluded","finished"] as ScheduledMatchPhase[]).includes(phaseOf(m))&&
    (!!matchDay(m)||isLiveMatch(m)||m.status==="awaiting_result")&&eventById.get(m.event_id)?.status!=="draft");
  const completedBoardMatches=allMatches.filter(m=>m.status==="completed"&&eventById.get(m.event_id)?.status!=="draft");
  const reportMatches=[...liveBoardMatches,...completedBoardMatches];
  const liveSportGroups=[...new Set([...SPORT_ORDER,...events.filter(e=>e.status!=="draft").map(e=>sportGroup(e.sport_name)),...reportMatches.map(m=>sportGroup(getEvent(m.event_id)))])];
  const sportMatches=reportMatches.filter(m=>liveSportFilter==="all"||sportGroup(getEvent(m.event_id))===liveSportFilter);
  // All dates includes published undated fixtures; a selected day counts only that
  // Bangkok day. Never infer "finished" from a passed scheduled start time.
  const dayKey=matchDateScope==="today"?todayKey:matchDateScope;
  const dailyDates=useMemo(()=>[...new Set(reportMatches.map(matchDay).filter(day=>/^\d{4}-\d{2}-\d{2}$/.test(day)))].sort(),[reportMatches]);
  const scopeRows=useMemo(()=>sportMatches.map(m=>({
    id:m.id,dayKey:matchDay(m),status:m.status,isSession:!!m.is_session,
    isAthletics:m.special_source==="athletics",
    teamA:m.display_team_a||undefined,teamB:m.display_team_b||undefined,
    hasOfficialResult:!!matchScore(m)||!!m.winner_school?.trim(),
  })),[sportMatches,resultByMatch]);
  const scopeOverview=useMemo(()=>summarizeMatchScope(scopeRows,dayKey),[scopeRows,dayKey]);
  const dailyCountsReady=clockNow>0&&(board!==null||(!boardError&&allMatches.length>0));
  const dailyDateLabel=(key:string)=>dateParts(`${key}T12:00:00+07:00`).date;
  const fixtureOptions=sportMatches.filter(m=>dayKey==="all"||matchDay(m)===dayKey).sort(orderMatches);
  const chosenFixture=fixtureOptions.find(m=>m.id===activeId);
  const fixtureOptionLabel=(m:Match)=>[getEvent(m.event_id),m.special_number?`${m.is_session?"ช่วง":"คู่"} ${m.special_number}`:"",m.is_session?m.round_name:`${displaySchoolA(m)} พบ ${displaySchoolB(m)}`,matchDate(m),matchTime(m)==="--:--"?"":matchTime(m)].filter(Boolean).join(" · ");
  // "time_window" is only an estimate from the published timetable.
  const ongoing=liveBoardMatches.filter(m=>phaseOf(m)==="time_window");
  const reportRows=chosenFixture?[chosenFixture]:fixtureOptions;
  const running=reportRows.filter(m=>phaseOf(m)==="time_window").sort(orderMatches);
  const pending=reportRows.filter(m=>phaseOf(m)==="awaiting_result").sort((a,b)=>(scheduledStart(b)||0)-(scheduledStart(a)||0)||orderMatches(a,b));
  const upcoming=reportRows.filter(m=>["upcoming","session"].includes(phaseOf(m))).sort(orderMatches);
  const finished=reportRows.filter(m=>m.status==="completed").sort((a,b)=>(Date.parse(b.updated_at||b.scheduled_at||"")||0)-(Date.parse(a.updated_at||a.scheduled_at||"")||0)||orderMatches(b,a));
  const reportSections=[
    {key:"live",label:"ช่วงแข่งขันตามโปรแกรม",items:running,limit:liveLimit},
    {key:"pending",label:"รอรายงานผล",items:pending,limit:pendingLimit},
    {key:"completed",label:"จบการแข่งขัน",items:finished,limit:finalLimit},
    {key:"upcoming",label:"รอแข่งขัน",items:upcoming,limit:upcomingLimit},
  ];
  // หน้าแรกแสดงการ์ดแถวเดียวเมื่อเลือก “ทั้งหมด”; แท็บอื่นยังกรองได้ตามเดิม
  const visibleSections=reportStatus==="all"
    ? [{key:"all",label:"ภาพรวมการแข่งขัน",items:[...running,...pending,...upcoming,...finished],limit:allLimit}].filter(g=>g.items.length>0)
    : reportSections.filter(g=>g.key===reportStatus&&g.items.length>0);
  // Score Report Cards v4.1: official results ticker, independent of scoreboard filters.
  const tickerMatches=latestTickerMatches(completedBoardMatches,matchScore);
  const tickerMoves=tickerMatches.length>1;
  const recentIndividual=eventResults.filter(r=>r.rank===1).slice(0,3);
  const soon=liveBoardMatches.filter(m=>["upcoming","time_window"].includes(phaseOf(m))&&matchDay(m)>=todayKey).sort(orderMatches);
  const chosenSchoolName=schoolFilter==="all"?"":(schoolById.get(schoolFilter)||"");
  const schoolSchedule=soon.filter(m=>schoolFilter==="all"||m.school_a_id===schoolFilter||m.school_b_id===schoolFilter||(chosenSchoolName.length>0&&[m.display_team_a,m.display_team_b].some(label=>!!label&&(label.includes(chosenSchoolName)||chosenSchoolName.includes(label)))));
  const todayMatches=schoolSchedule.filter(m=>matchDay(m)===todayKey);
  const displayedSchedule=(todayMatches.length?todayMatches:schoolSchedule).slice(0,5);
  const scheduleHeading=todayMatches.length?"โปรแกรมวันนี้":"โปรแกรมการแข่งขันถัดไป";
  const registrations = athleteCount ?? (entries.length ? entries.reduce((n,e)=>n+(e.athlete_count||0),0) : null);

  return <div className="phg-home" id="phayao-games-home">
    <button type="button" className="phg-mobile-toggle" aria-expanded={statsOpen} aria-controls="phg-summary" onClick={()=>setStatsOpen(open=>!open)}><span aria-hidden="true">☰</span> สถิติการแข่งขัน</button>
    <section id="phg-summary" data-open={statsOpen} className="phg-stats" aria-label="สถิติการแข่งขัน">
      {[
        { icon:"schools" as const, label:"โรงเรียนที่เข้าร่วม", number:fmt(schools.length), sub:"ดูรายชื่อโรงเรียน", gradient:"blue", target:"schools" as Dest },
        { icon:"events" as const, label:"รายการแข่งขัน", number:fmt(events.length), sub:"ดูรายละเอียดการแข่งขัน", gradient:"green", target:"events" as Dest },
        { icon:"athletes" as const, label:"นักกีฬาที่ลงทะเบียน", number:registrations === null ? "—" : fmt(registrations), sub:registrations === null ? "รอสถิติทะเบียนนักกีฬา" : "ดูข้อมูลนักกีฬา", gradient:"purple", target:"entries" as Dest },
        { icon:"live" as const, label:"ช่วงแข่งขันตามโปรแกรม", number:fmt(ongoing.length), sub:"อ้างอิงเวลาในโปรแกรม", gradient:"orange", target:"matches" as Dest },
      ].map(stat=><button type="button" key={stat.label} className="phg-stat" onClick={()=>onNavigate(stat.target)}>
        <span className={`phg-stat-icon phg-${stat.gradient}`} aria-hidden="true"><StatGlyph kind={stat.icon}/></span>
        <span className="phg-stat-copy"><strong>{stat.label}</strong><b>{stat.number}</b><small>{stat.sub} <span aria-hidden="true">→</span></small></span>
      </button>)}
    </section>

    <section className="phg-result-ticker" aria-label="ผลการแข่งขันล่าสุด">
      <div className="phg-ticker-heading">
        <h2>⚡ ผลการแข่งขันล่าสุด</h2>
        <div className="phg-ticker-tools">
          {tickerMoves&&<button type="button" className="phg-ticker-pause" onClick={()=>setTickerPaused(v=>!v)}>{tickerPaused?"▶ เลื่อนต่อ":"Ⅱ หยุดเลื่อน"}</button>}
          <button type="button" className="phg-ticker-all" onClick={()=>onNavigate("matches")}>ดูผลทั้งหมด →</button>
        </div>
      </div>
      {boardError&&<small className="phg-ticker-message">แสดงข้อมูลล่าสุดที่มี</small>}
      {tickerMatches.length>0?<div className={`phg-ticker-viewport ${tickerMoves&&!tickerPaused?"is-moving":"is-static"}`}>
        <div className="phg-ticker-track" style={{animationDuration:`${Math.max(24,tickerMatches.length*8)}s`}}>
          {Array.from({length:tickerMoves?2:1},(_,copy)=><div className={`phg-ticker-group ${copy===1?"is-copy":""}`} key={copy} aria-hidden={copy===1?true:undefined}>
            {tickerMatches.map(m=>{
              const score=matchScore(m),hasScore=score!=null&&Number.isFinite(score.score_a)&&Number.isFinite(score.score_b);
              return <button type="button" className="phg-ticker-item" key={m.id} tabIndex={copy===1?-1:undefined} onClick={()=>goMatch(m)} aria-label={`${getEvent(m.event_id)} ${displaySchoolA(m)} พบ ${displaySchoolB(m)} ${hasScore?`${score.score_a} ต่อ ${score.score_b}`:`ผู้ชนะ ${m.winner_school||""}`} ดูรายละเอียด`}>
                <span className="phg-ticker-sport">{sportGlyph(getEvent(m.event_id))} {getEvent(m.event_id)} <small>จบการแข่งขัน</small></span>
                <ReportScorePair home={displaySchoolA(m)} away={displaySchoolB(m)} homeSchool={m.school_a_id?schoolById.get(m.school_a_id):undefined} awaySchool={m.school_b_id?schoolById.get(m.school_b_id):undefined} score={score} noScoreLabel="ผลตัดสิน"/>
                {!hasScore&&m.winner_school&&<span className="phg-ticker-winner">ผู้ชนะ: {m.winner_school}</span>}
              </button>;
            })}
          </div>)}
        </div>
      </div>:<div className="phg-ticker-message">{board===null&&!boardError?"กำลังโหลดผลการแข่งขัน…":"ยังไม่มีผลการแข่งขันที่ประกาศแล้ว"}</div>}
    </section>

    <div className="phg-board">
      <div className="phg-left">
        <section className="phg-panel phg-live-panel" data-filters-open={filtersOpen}>
          <div className="phg-panel-heading phg-live-heading">
            <div><h2>ศูนย์ติดตามการแข่งขัน</h2></div>
            <button type="button" className="phg-mobile-toggle" aria-expanded={filtersOpen} aria-controls="phg-sport-tools phg-fixture-tools phg-status-tools" onClick={()=>setFiltersOpen(open=>!open)}><span aria-hidden="true">☷</span> ตัวกรอง</button>
            <div id="phg-sport-tools" className="phg-live-tools">
              <label className="phg-live-filter"><span>ประเภทกีฬา</span>
                <select aria-label="เลือกประเภทกีฬาในศูนย์ติดตามการแข่งขัน" value={liveSportFilter} onChange={e=>{setLiveSportFilter(e.target.value);resetReport();}}>
                  <option value="all">ทุกประเภทกีฬา</option>
                  {liveSportGroups.map(group=>{
                    return <option value={group} key={group}>{group}</option>;
                  })}
                </select>
              </label>
              <button className="phg-inline-link" type="button" onClick={()=>onNavigate("schedule")}>โปรแกรมทั้งหมด →</button>
            </div>
          </div>
          <div id="phg-fixture-tools" className="phg-live-filterbar">
            <label className="phg-fixture-filter">คู่แข่งขัน <select aria-label="เลือกคู่แข่งขันหรือช่วงกรีฑา" value={chosenFixture?.id||""} onChange={e=>{setActiveId(e.target.value);setReportStatus("all");setAllLimit(4);setLiveLimit(4);setPendingLimit(4);setUpcomingLimit(4);setFinalLimit(4);}}><option value="">ทุกคู่แข่งขัน</option>{fixtureOptions.map(m=><option key={m.id} value={m.id}>{fixtureOptionLabel(m)}</option>)}</select></label>
            <button type="button" className="phg-inline-link" onClick={()=>void refreshBoard()}>↻ รีเฟรช</button>
          </div>
          {boardError?<div className="phg-live-error" role="status">เชื่อมข้อมูลสดไม่ได้ · แสดงข้อมูลล่าสุดที่มี</div>:board===null?<small>กำลังโหลดโปรแกรม…</small>:null}
          <div className="phg-daily-summary" role="group" aria-label="สรุปการแข่งขันตามวันที่เลือก">
            <div className="phg-daily-heading">
              <label className="phg-daily-date">
                <span className="phg-sr-only">วันที่แข่งขัน</span>
                <select aria-label="เลือกวันที่แข่งขันหรือทุกวัน" value={matchDateScope} onChange={e=>{setMatchDateScope(e.target.value);resetReport();setFiltersOpen(false);}}>
                  <option value="today">วันนี้ · {dailyDateLabel(todayKey)}</option>
                  <option value="all">ทุกวัน · ภาพรวมทั้งหมด</option>
                  {dailyDates.filter(d=>d!==todayKey).map(d=><option value={d} key={d}>{dailyDateLabel(d)}</option>)}
                </select>
              </label>
              <span className="phg-daily-range" aria-hidden="true">{matchDateScope==="all"?"ตลอดการแข่งขัน":"เฉพาะวันที่เลือก"}</span>
            </div>
            <div className="phg-daily-totals" aria-live="polite">
              <span className="phg-daily-total" title="จำนวนแมตช์ในโปรแกรมที่เผยแพร่ ไม่รวม BYE / ยกเลิก / รายงานตัวกรีฑา"><small>ทั้งหมด</small><strong>{dailyCountsReady?fmt(scopeOverview.total):"—"}</strong></span>
              <span className="phg-daily-finished" title="นับเฉพาะแมตช์ที่มีสถานะจบการแข่งขัน ไม่ใช่คู่ที่เพียงเลยเวลาแข่งขัน"><small>ยืนยันจบ</small><strong>{dailyCountsReady?fmt(scopeOverview.finished):"—"}</strong></span>
              <span className="phg-daily-reported" title="แมตช์ที่จบและมีผลทางการบันทึกไว้แล้ว"><small>รายงานผล</small><strong>{dailyCountsReady?fmt(scopeOverview.reported):"—"}</strong></span>
              <span className="phg-daily-remaining" title="แมตช์ที่ยังไม่ได้ยืนยันว่าจบ ซึ่งอาจรวมคู่ที่แข่งแล้วแต่รอการบันทึกสถานะ"><small>คงเหลือ</small><strong>{dailyCountsReady?fmt(scopeOverview.remaining):"—"}</strong></span>
            </div>
          </div>
          <div id="phg-status-tools" className="phg-report-tabs" aria-label="กรองสถานะการแข่งขัน">
            {[{key:"all",label:"ทุกสถานะ",items:reportRows},...reportSections].map(g=><button type="button" key={g.key} title={g.label} aria-label={`${g.label} ${g.items.length} รายการ`} aria-pressed={reportStatus===g.key} onClick={()=>{setReportStatus(g.key);setAllLimit(4);setLiveLimit(4);setPendingLimit(4);setUpcomingLimit(4);setFinalLimit(4);}}>{({all:"ทั้งหมด",live:"ตามโปรแกรม",pending:"รอผล",completed:"จบแล้ว",upcoming:"รอแข่ง"} as Record<string,string>)[g.key]||g.label} <span>{g.items.length}</span></button>)}
          </div>
          {visibleSections.map(g=><section key={g.key} className={`phg-report-section is-${g.key}`}>
            <h3>{g.label}</h3>
            <div className="phg-report-multi-grid">{g.items.slice(0,g.limit).map(m=>{
              const phase=phaseOf(m),final=phase==="finished",inWindow=phase==="time_window";
              // Never show a provisional score as an official result.
              const score=final?matchScore(m):null;
              const label=final?"● จบการแข่งขัน":inWindow?"◷ ช่วงแข่งขันตามโปรแกรม":phase==="awaiting_result"?"รอรายงานผล":phase==="session"?matchLabel(m):"รอแข่งขัน";
              return <article key={m.id} className={`phg-score-card ${final?"is-final":inWindow?"is-running":""}`}>
                <div className="phg-score-card-top"><span>{sportGlyph(getEvent(m.event_id))} {getEvent(m.event_id)}</span><span className={`phg-score-card-status ${final?"is-final":inWindow?"is-running":""}`} title={inWindow?"สถานะคาดการณ์จากเวลาในโปรแกรม ไม่ใช่การยืนยันว่าเริ่มแข่งขันจริง":undefined}>{label}</span></div>
                {m.is_session?<div className="phg-session-feature"><strong>{m.round_name}</strong><span>ช่วงที่ {m.special_number||"-"}</span><small>{matchDate(m)} · {matchTime(m)}</small></div>:<ReportScorePair home={displaySchoolA(m)} away={displaySchoolB(m)} homeSchool={m.school_a_id?schoolById.get(m.school_a_id):undefined} awaySchool={m.school_b_id?schoolById.get(m.school_b_id):undefined} score={score} noScoreLabel={final?(m.winner_school?"ผลตัดสิน":"—"):"VS"}/>}
                {final&&m.winner_school&&<div className="phg-score-card-winner">ผู้ชนะ: {m.winner_school}</div>}
                <div className={`phg-score-card-foot ${final?"is-final":""}`}><span>{m.is_session?"สถานะรายงานตัว":final?"✓ ผลทางการ":`${matchDate(m)} · ${matchTime(m)==="--:--"?"รอเวลา":matchTime(m)+" น."}`}</span><button type="button" className="phg-inline-link" onClick={()=>goMatch(m)}>ดูรายละเอียด →</button></div>
              </article>;
            })}</div>
            {g.items.length>g.limit&&<button type="button" className="phg-inline-link phg-report-more" onClick={()=>g.key==="all"?setAllLimit(n=>n+4):g.key==="live"?setLiveLimit(n=>n+4):g.key==="pending"?setPendingLimit(n=>n+4):g.key==="completed"?setFinalLimit(n=>n+4):setUpcomingLimit(n=>n+4)}>แสดงเพิ่ม ({g.items.length-g.limit}) →</button>}
          </section>)}
          {!visibleSections.length&&<div className="phg-empty">ยังไม่มีรายการในเงื่อนไขที่เลือก</div>}
        </section>
        {recentIndividual.length>0&&<section className="phg-panel phg-results-panel"><div className="phg-panel-heading"><h2>ผลการแข่งขันประเภทบุคคล</h2><button type="button" className="phg-inline-link" onClick={()=>onNavigate("matches")}>ดูทั้งหมด →</button></div><div className="phg-score-report-grid">{recentIndividual.map(r=><button key={r.id} type="button" onClick={()=>onNavigate("matches")} className="phg-result-tile"><strong>{sportGlyph(getEvent(r.event_id))} {getEvent(r.event_id)}</strong><span>{getSchool(r.school_id)}</span><small>อันดับ 1 · {r.performance_value??""} {r.performance_unit||""}</small></button>)}</div></section>}


      </div>

      <GalleryPreview />

      <aside className="phg-panel phg-medals-panel">
        <div className="phg-medal-title"><span aria-hidden="true">🏆</span><h2>สรุปเหรียญรางวัล</h2></div>
        <div className="phg-medal-filter"><strong className="phg-sr-only">ประเภทกีฬา</strong><select aria-label="เลือกประเภทกีฬาเพื่อกรองเหรียญ" value={sportFilter} onChange={e=>setSportFilter(e.target.value)}><option value="all">ทุกประเภทกีฬา</option>{allGroups.map(g=><option value={g} key={g}>{g}</option>)}</select></div>
        <div className="phg-medal-scroll" role="region" aria-label="ตารางเหรียญรางวัลทุกโรงเรียน" tabIndex={0}>
          <table className="phg-medal-table"><thead><tr><th scope="col">อันดับ</th><th scope="col">โรงเรียน</th><th scope="col" className="phg-gold-col" title="เหรียญทอง" aria-label="เหรียญทอง">🥇</th><th scope="col" className="phg-silver-col" title="เหรียญเงิน" aria-label="เหรียญเงิน">🥈</th><th scope="col" className="phg-bronze-col" title="เหรียญทองแดง" aria-label="เหรียญทองแดง">🥉</th><th scope="col">รวม</th></tr></thead>
            <tbody>{medalRows.map((r,i)=><tr key={r.id}><td><span className={`phg-rank ${i<3?"phg-rank-top":""}`}>{i+1}</span></td><td title={r.name}><span className="phg-medal-school-label">{medalSchoolLabel(r.name)}</span></td><td>{r.gold}</td><td>{r.silver}</td><td>{r.bronze}</td><td><b>{r.total}</b></td></tr>)}</tbody>
          </table>
          {!medalRows.length && <div className="phg-empty">ยังไม่มีข้อมูลโรงเรียน</div>}
        </div>
        <button type="button" className="phg-medal-all" onClick={()=>onNavigate("medals")}>ดูตารางเหรียญรางวัลทั้งหมด →</button>
      </aside>
    </div>
    <div className="phg-bottom-panels">
          <section className="phg-panel phg-schedule-panel">
            <div className="phg-panel-heading"><h2>🗓 {scheduleHeading}</h2><select aria-label="เลือกโรงเรียน" value={schoolFilter} onChange={e=>setSchoolFilter(e.target.value)}><option value="all">ทุกโรงเรียน</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div className="phg-schedule-list">{displayedSchedule.length ? displayedSchedule.map(m=><button type="button" className="phg-schedule-row" onClick={()=>goMatch(m)} key={m.id}>
              <b>{matchDate(m)}<br/>{matchTime(m)==="--:--"?"รอเวลา":matchTime(m)+" น."}</b><strong>{sportGlyph(getEvent(m.event_id))} {getEvent(m.event_id)}</strong><span>{m.is_session ? `${m.round_name} · ช่วง ${m.special_number || "-"}` : `${displaySchoolA(m)} / ${displaySchoolB(m)}`}</span><small>📍 {m.venue_name||"รอสนาม"}</small>
            </button>) : <div className="phg-empty">ยังไม่มีโปรแกรมในเงื่อนไขที่เลือก</div>}</div>
          </section>
          <section className="phg-panel phg-news-panel">
            <div className="phg-panel-heading"><h2>📣 ข่าวและประกาศ</h2><button type="button" className="phg-inline-link" onClick={()=>onNavigate("announcements")}>ดูทั้งหมด →</button></div>
            <div className="phg-news-list">{announcements.length ? announcements.slice(0,3).map(a=><button type="button" key={a.id} className="phg-news-item" onClick={()=>onNavigate("announcements")}><span aria-hidden="true">📄</span><span><strong>{a.title}</strong><small>{a.details.slice(0,92)}{a.details.length>92?"…":""}</small><em>{a.published_at?dateParts(a.published_at).date:"ประกาศล่าสุด"}</em></span></button>) : <div className="phg-empty">ยังไม่มีประกาศ</div>}</div>
          </section>
    </div>
  </div>;
}

export default memo(SportsGamesHome);
