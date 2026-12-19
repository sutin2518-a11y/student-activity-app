'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
process.chdir(__dirname);
if (JSON.parse(fs.readFileSync('package.json','utf8')).name!=='student-activity-app')throw Error('STOP: Wrong project');
const hash=s=>crypto.createHash('sha256').update(s.trim()).digest('hex');
const manifest=[
 [
  "src/app/group-sports/esports/page.tsx",
  "0d46fff5e10ccd4e5aef41dcebd4cc4781927d54f6991bbfa44eeaefd2a37abb",
  [
   [
    "a17320f2e396185969bcb3dc45bccf5294508cbe78d7e8f68f81a1e2df3a933c",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      920,
      921,
      "      {tab === \"registration\" && <Registration sport=\"ES\" eventId={currentEvent?.id}><SportRegistrationEmbed sport=\"esports\" title=\"E-Sport (RoV)\" /></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/app/group-sports/officials/my/athletes/page.tsx",
  "6b57546a70e91c1e017efd6d731e50a134d3368b6214708b49a32c2282555b11",
  [
   [
    "c300e9348542edda84beae74f67366cef6a2a6e76b9843dbaae2e04ad3847e2c",
    null
   ],
   [
    "e211cd692f079c96f2de4a486b45c32f4a60d2904237f28504b0cafaa2b828b9",
    null
   ]
  ],
  "import { redirect } from \"next/navigation\";\nexport default function LegacyRoster() {\n  redirect(\"/group-sports?section=registration\");\n}\n"
 ],
 [
  "src/app/group-sports/officials/my/page.tsx",
  "fe11f7e39f0028df3240f5a2d44d838dd0706a33fed6d0664b38dce283a64320",
  [
   [
    "b9a9f8017c9dae7664f4eb3b4a6290559f91399ab568ea3155cb60b5eebbe940",
    [
     [
      65,
      66,
      "  <header className=\"rounded-2xl bg-gradient-to-r from-[#07123d] to-[#0755ce] p-5 text-white sm:p-7\"><Link href=\"/group-sports\" className=\"text-sm font-bold underline\">← กลับหน้าหลัก</Link><p className=\"mt-3 text-xs font-bold tracking-wider text-amber-200\">PHULANGKA GAMES 2026</p><h1 className=\"text-2xl font-black sm:text-3xl\">ศูนย์ปฏิบัติงานกรรมการกีฬา</h1><p className=\"mt-2 text-sm text-blue-100\">เลือกกีฬาและรุ่น · บันทึกผล หรือประกาศอันดับ · เหรียญและเกียรติบัตร</p>{email&&<p className=\"mt-2 text-xs text-white\">{email}</p>}<div className=\"mt-4\" data-menu=\"personnel-menu-594l92\"><Link prefetch={false} href=\"/group-sports?section=registration\" className=\"mr-2 mb-2 inline-flex rounded-xl bg-orange-700 px-4 py-3 text-sm font-bold text-white hover:bg-orange-800\">ลงทะเบียนนักกีฬา</Link><Link prefetch={false} href=\"/group-sports/officials/my/personnel\" className=\"mr-2 inline-flex rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white\">ลงทะเบียนกรรมการทั้ง 2 ชุด</Link><Link href=\"/group-sports/certificates/personnel\" className=\"inline-flex rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white\">ทะเบียนผู้ปฏิบัติหน้าที่ / เกียรติบัตร</Link></div></header>\n"
     ]
    ]
   ],
   [
    "772da116e2d4ee34d137b1e8c9a2e563be0622e2b32105ad267d73596ece3470",
    [
     [
      65,
      66,
      "  <header className=\"rounded-2xl bg-gradient-to-r from-[#07123d] to-[#0755ce] p-5 text-white sm:p-7\"><Link href=\"/group-sports\" className=\"text-sm font-bold underline\">← กลับหน้าหลัก</Link><p className=\"mt-3 text-xs font-bold tracking-wider text-amber-200\">PHULANGKA GAMES 2026</p><h1 className=\"text-2xl font-black sm:text-3xl\">ศูนย์ปฏิบัติงานกรรมการกีฬา</h1><p className=\"mt-2 text-sm text-blue-100\">เลือกกีฬาและรุ่น · บันทึกผล หรือประกาศอันดับ · เหรียญและเกียรติบัตร</p>{email&&<p className=\"mt-2 text-xs text-white\">{email}</p>}<div className=\"mt-4\" data-menu=\"personnel-menu-594l92\"><Link prefetch={false} href=\"/group-sports?section=registration\" className=\"mr-2 mb-2 inline-flex rounded-xl bg-orange-700 px-4 py-3 text-sm font-bold text-white hover:bg-orange-800\">ลงทะเบียนนักกีฬา</Link><Link prefetch={false} href=\"/group-sports/officials/my/personnel\" className=\"mr-2 inline-flex rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white\">ลงทะเบียนกรรมการทั้ง 2 ชุด</Link><Link href=\"/group-sports/certificates/personnel\" className=\"inline-flex rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white\">ทะเบียนผู้ปฏิบัติหน้าที่ / เกียรติบัตร</Link></div></header>\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/AthleticsDashboard.tsx",
  "8ff224bae56fea3e653db59e41449856b8927e585fd3a8fd89a7475625deb8ec",
  [
   [
    "5660619f30e0a2190b0671b9169f45e443e4776277bc01a008519bc770a96fe5",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      300,
      301,
      "   ? <Registration sport=\"AT\" ><SportRegistrationEmbed sport=\"athletics\" title=\"กรีฑา\" savedReceipt={registrationReceipt} onDismissReceipt={()=>setRegistrationReceipt(null)} onOpenAthleticsSheet={()=>{setRegistrationReceipt(null);setRegistrationView('multi');}} /></Registration>\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/BasketballDashboard.tsx",
  "cac142332d4c7924e3c76f353acc42ba300a2774fc85ba12545a56281ff776aa",
  [
   [
    "76ae87c88df25aa8c779af343b0436e36112da8d0f5b0e89441669610d93975b",
    null
   ],
   [
    "5223831d17b59da78eeb475717b36c773901b48469d76d1c40f0f7a9c30dab04",
    null
   ]
  ],
  "\"use client\";\nimport Registration, {AthleteFields} from \"@/components/group-sports/Registration\";\nimport RegisteredSchoolsList from \"@/components/group-sports/RegisteredSchoolsList\";\nimport {RegistrationEntrySearch,useRegistrationEntrySearch,readRegistrationEntries} from \"@/components/group-sports/RegistrationEntrySearch\";\nimport SchoolLateRosterAppend from \"@/components/group-sports/SchoolLateRosterAppend\";\nimport { Fragment as InlineMatchFragment } from \"react\";\nimport { sportsConfirm } from \"@/lib/group-sports/sports-dialog\";\n\nimport Link from \"next/link\";\nimport { calculateBasketballScore } from \"@/lib/group-sports/basketball-score\";\nimport { useCallback, useEffect, useMemo, useState, type FormEvent } from \"react\";\nimport { supabase } from \"@/lib/supabase\";\nimport AthletePhotoManager from \"@/components/group-sports/AthletePhotoManager\";\nimport FootballStaffPhotoManager from \"@/components/group-sports/FootballStaffPhotoManager\";\nimport FootballPhotoPicker from \"@/components/group-sports/FootballPhotoPicker\";\nimport { uploadAthletePhoto } from \"@/lib/group-sports/rov-photos\";\nimport { footballStaffSlots } from \"@/lib/group-sports/football-staff\";\nimport { downloadBasketballRosterTemplate, importBasketballRosterExcel, type ImportedBasketballPlayer } from \"@/lib/group-sports/basketball-roster-excel\";\nimport { BASKETBALL_CODES, BASKETBALL_CONFIG, FOOTBALL_NAME_PREFIXES, matchSchool, formatThaiFootballDate, type BasketballCode, type FootballTab } from \"@/lib/group-sports/basketball-config\";\n\nconst SLUG = \"phayao-secondary-group-sports-2569\";\nconst panel = \"rounded-2xl border border-[#c4d7fa] bg-white p-4 shadow-[0_4px_14px_rgba(20,64,150,0.08)] sm:p-5\";\nconst control = \"w-full min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200\";\nconst primaryButton = \"rounded-lg bg-[#0755ce] px-4 py-2 text-sm font-bold text-white hover:bg-[#10388d] disabled:cursor-not-allowed disabled:opacity-50\";\nconst ghostButton = \"rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-[#123c91] hover:bg-blue-50 disabled:opacity-50\";\n\ntype BasketballEvent = { id: string; competition_id: string; event_code: BasketballCode; sport_name: string; status: string };\ntype Team = { id: string; event_id: string; group_code: string; seed_order: number; school_name: string };\ntype Match = { id: string; event_id: string; match_no: number; stage: \"group\"|\"quarter\"|\"semifinal\"|\"final\"; group_code: string|null; team1_name: string; team2_name: string; scheduled_date: string|null; start_time: string|null; venue_name: string; status: \"draft\"|\"published\"|\"completed\"|\"cancelled\"; score1: number|null; score2: number|null; penalty1: number|null; penalty2: number|null; notes: string; basketball_end_time: string|null; basketball_periods: number[][]|null; basketball_review_note: string; basketball_reviewed: boolean; updated_at: string };\ntype School = { id: string; name: string; director_name?: string|null; status?: string };\ntype Role = { role: string; school_id: string|null; competition_id: string|null };\ntype Player = { photo?:File; prefix: string; name: string; student_code: string; grade_level: string; birth_date: string; jersey_number: string; player_role: string; player_note: string };\ntype Coach = { photo?:File; name: string; phone: string; manager_name?: string; manager_phone?: string };\ntype SavedEntry = { id: string; school_id: string; school_name: string; athlete_count: number; status: string };\ntype RosterDetails = { id:string;event_id:string;school_id:string;school_name:string;sport_name:string;director_name?:string|null;players: {full_name:string;student_code:string|null;grade_level:string|null;birth_date:string|null;jersey_number:number|null;player_role:string;player_note:string}[];coaches:Coach[] };\ntype History = { id:number; changed_at:string; before_data:Record<string,unknown>; after_data:Record<string,unknown>; changed_by:string|null };\nconst newPlayer = (): Player => ({ prefix: \"\", name: \"\", student_code: \"\", grade_level:\"\", birth_date: \"\", jersey_number: \"\", player_role: \"\", player_note: \"\" });\nconst hasPlayerData = (p: Player) => Boolean(p.prefix.trim() || p.name.trim() || p.student_code?.trim() || p.grade_level || p.birth_date || String(p.jersey_number ?? \"\").trim() || p.player_role || p.player_note?.trim() || p.photo);\nconst newCoach = (): Coach => ({ name: \"\", phone: \"\" });\nconst stageNames: Record<Match[\"stage\"],string> = { group: \"รอบแบ่งกลุ่ม\", quarter: \"รอบ 8 ทีม\", semifinal: \"รอบรองชนะเลิศ\", final: \"รอบชิงชนะเลิศ\" };\nconst statusNames: Record<Match[\"status\"],string> = { draft: \"ฉบับร่าง\", published: \"เผยแพร่แล้ว\", completed: \"แข่งขันเสร็จสิ้น\", cancelled: \"ยกเลิก\" };\nconst tabs: { key:FootballTab; label:string }[] = [\n {key:\"schedule\",label:\"โปรแกรม / ผล\"},{key:\"groups\",label:\"แบ่งสาย\"},\n {key:\"registration\",label:\"ลงทะเบียนนักกีฬา\"},{key:\"standings\",label:\"ตารางคะแนน\"},\n {key:\"knockout\",label:\"รอบน็อกเอาต์\"},{key:\"rules\",label:\"ระเบียบ / เอกสาร\"},\n {key:\"history\",label:\"ประวัติแก้ไข\"}\n];\nfunction errorText(err: unknown) { return err instanceof Error ? err.message : typeof err === \"object\" && err && \"message\" in err ? String((err as {message:unknown}).message) : \"ไม่สามารถดำเนินการได้\"; }\nfunction parseDisplayName(full: string): Player { const prefix=FOOTBALL_NAME_PREFIXES.find(p=>full.startsWith(p))||\"\"; return {...newPlayer(),prefix,name:full.slice(prefix.length)}; }\nfunction winner(match: Match): string|null { if (match.status!==\"completed\" || match.score1==null || match.score2==null) return null; if(match.score1>match.score2)return match.team1_name; if(match.score2>match.score1)return match.team2_name; return null; }\n\ntype Standing = { school:string; played:number; win:number; loss:number; scored:number; conceded:number; points:number };\nfunction makeStandings(teams:Team[], matches:Match[], group:string):Standing[] {\n const rows=teams.filter(t=>t.group_code===group).map(t=>({school:t.school_name,played:0,win:0,loss:0,scored:0,conceded:0,points:0}));\n for(const m of matches.filter(x=>x.stage===\"group\"&&x.group_code===group&&x.status===\"completed\"&&x.score1!=null&&x.score2!=null)) {\n  const a=rows.find(r=>matchSchool(m.team1_name,r.school)); const b=rows.find(r=>matchSchool(m.team2_name,r.school)); if(!a||!b)continue;\n  a.played++;b.played++;a.scored+=m.score1!;a.conceded+=m.score2!;b.scored+=m.score2!;b.conceded+=m.score1!;\n  const isA=m.score1!>m.score2!;\n  const isB=m.score2!>m.score1!;\n  if(isA){a.win++;b.loss++;a.points+=2;} else if(isB){b.win++;a.loss++;b.points+=2;}\n }\n return rows.sort((a,b)=>b.points-a.points||(b.scored-b.conceded)-(a.scored-a.conceded)||b.scored-a.scored||a.conceded-b.conceded);\n}\nfunction signedScore(match:Match){ if(match.status!==\"completed\"||match.score1==null)return \"—\"; return `${match.score1} : ${match.score2}${(match.basketball_periods?.length||0)>4?\" (OT)\":\"\"}`; }\n\nexport default function BasketballDashboard(){\n const [code,setCode]=useState<BasketballCode>(\"GS3-BB-15M\");\n const [tab,setTab]=useState<FootballTab>(\"schedule\");\n const [events,setEvents]=useState<BasketballEvent[]>([]);\n const [teams,setTeams]=useState<Team[]>([]);\n const [matches,setMatches]=useState<Match[]>([]);\n const [schools,setSchools]=useState<School[]>([]);\n const [assigned,setAssigned]=useState<string[]>([]);\n const [roles,setRoles]=useState<Role[]>([]);\n const [competitionId,setCompetitionId]=useState(\"\");\n const [email,setEmail]=useState(\"\");\n const [loading,setLoading]=useState(true);\n const [busy,setBusy]=useState(false);\n const [error,setError]=useState(\"\");\n const [message,setMessage]=useState(\"\");\n const [schoolId,setSchoolId]=useState(\"\");\n const [players,setPlayers]=useState<Player[]>(()=>Array.from({length:7},newPlayer));\n const [coaches,setCoaches]=useState<Coach[]>([newCoach(),newCoach()]);\n const [managerName,setManagerName]=useState(\"\");\n const [managerPhone,setManagerPhone]=useState(\"\");\n const [managerPhoto,setManagerPhoto]=useState<File|undefined>();\n const [selectedEntry,setSelectedEntry]=useState<RosterDetails|null>(null);\n const [importPreview,setImportPreview]=useState<ImportedBasketballPlayer[]|null>(null);\n const [editMatch,setEditMatch]=useState<Match|null>(null);\n const [history,setHistory]=useState<History[]>([]);\n const selectedEvent=events.find(x=>x.event_code===code);\n const config=BASKETBALL_CONFIG[code];\n const isAdmin=roles.some(r=>r.role===\"competition_admin\"&&r.competition_id===competitionId||r.role===\"super_admin\"&&(!r.competition_id||r.competition_id===competitionId));\n const canScore=Boolean(selectedEvent && (isAdmin || assigned.includes(selectedEvent.id)));\n const eligibleSchools=schools.filter(s=>teams.some(t=>t.event_id===selectedEvent?.id&&t.school_name===s.name)&&(isAdmin||roles.some(r=>r.role===\"school_manager\"&&r.school_id===s.id&&(!r.competition_id||r.competition_id===competitionId))));\n const canRegister=Boolean(selectedEvent?.id&&(selectedEntry ? selectedEvent.status===\"registration\" : [\"scheduled\",\"registration\",\"closed\"].includes(selectedEvent.status))&&eligibleSchools.length);\n const eventMatches=matches.filter(x=>x.event_id===selectedEvent?.id).sort((a,b)=>a.scheduled_date?.localeCompare(b.scheduled_date||\"\")||0||a.start_time?.localeCompare(b.start_time||\"\")||0||a.match_no-b.match_no);\n const eventTeams=teams.filter(x=>x.event_id===selectedEvent?.id);\n const groupCodes=[...new Set(eventTeams.map(t=>t.group_code))].sort();\n const completed=eventMatches.filter(m=>m.status===\"completed\").length;\n const published=eventMatches.filter(m=>[\"published\",\"completed\"].includes(m.status)).length;\n const collisionMatchIds=new Set(matches.filter(a=>a.status!==\"cancelled\"&&a.scheduled_date&&a.start_time&&matches.some(b=>\n   b.id!==a.id&&b.status!==\"cancelled\"&&b.venue_name===a.venue_name&&b.scheduled_date===a.scheduled_date&&Boolean(b.start_time&&a.basketball_end_time&&b.basketball_end_time&&a.start_time! < b.basketball_end_time&&b.start_time<a.basketball_end_time)\n )).map(m=>m.id));\n const isScheduleChecked=eventMatches.length===config.matches&&eventMatches.every(m=>m.scheduled_date&&m.start_time&&m.basketball_end_time&&m.basketball_reviewed&&m.venue_name&&m.team1_name&&m.team2_name&&!collisionMatchIds.has(m.id));\n const refresh=useCallback(async()=>{\n  setLoading(true);setError(\"\");\n  try{\n   const auth=await supabase.auth.getUser();const user=auth.data.user;\n   setEmail(user?.app_metadata?.sports_school_account?\"บัญชีโรงเรียน\":user?.email||\"\");\n   const comp=await supabase.from(\"sports_competitions\").select(\"id\").eq(\"slug\",SLUG).maybeSingle();\n   if(comp.error)throw comp.error;\n   if(!comp.data?.id)throw new Error(\"ไม่พบการแข่งขัน กรุณาตรวจสอบการติดตั้ง Stage 3\");\n   setCompetitionId(comp.data.id);\n   const [ev,grp,m,s,r,ref]=await Promise.all([\n    supabase.from(\"sports_events\").select(\"id,competition_id,event_code,sport_name,status\").eq(\"competition_id\",comp.data.id).in(\"event_code\",[...BASKETBALL_CODES]),\n    supabase.from(\"sports_football_group_teams\").select(\"*\").eq(\"competition_id\",comp.data.id).order(\"seed_order\"),\n    supabase.from(\"sports_football_matches\").select(\"*\").eq(\"competition_id\",comp.data.id).order(\"match_no\"),\n    supabase.from(\"sports_schools\").select(\"id,name,director_name,status\").order(\"name\"),\n    user?supabase.from(\"sports_user_roles\").select(\"role,school_id,competition_id\").eq(\"user_id\",user.id).eq(\"is_active\",true):Promise.resolve({data:[],error:null}),\n    user?supabase.rpc(\"sports_event_referee_my_events\"):Promise.resolve({data:[],error:null})\n   ]);\n   for(const result of [ev,grp,m,s,r])if(result.error)throw new Error(result.error.message);\n   const ids=new Set((ev.data||[]).map((e:{id:string})=>e.id));\n   setAssigned(ref.error?[]:((ref.data||[]) as {id:string}[]).map(e=>e.id));\n   setEvents((ev.data||[]) as BasketballEvent[]);setTeams(((grp.data||[]) as Team[]).filter(t=>ids.has(t.event_id)));\n   setMatches(((m.data||[]) as Match[]).filter(t=>ids.has(t.event_id)));setSchools((s.data||[]).filter((x:School)=>x.status!==\"inactive\") as School[]);\n   setRoles((r.data||[]) as Role[]);\n  }catch(cause){setError(`${errorText(cause)} — หากยังไม่ได้ติดตั้ง SQL 041 โปรดรัน Migration ก่อน`);}\n  finally{setLoading(false);}\n },[]);\n useEffect(()=>{void refresh(); const params=new URLSearchParams(window.location.search); const requested=params.get(\"code\"); if(BASKETBALL_CODES.includes(requested as BasketballCode))setCode(requested as BasketballCode);if(params.get(\"tab\")===\"registration\")setTab(\"registration\");},[refresh]);\n useEffect(()=>{const timer=window.setInterval(()=>{if(!document.hidden && !editMatch && tab!==\"registration\")void refresh();},45000);return()=>window.clearInterval(timer);},[refresh,editMatch,tab]);\n useEffect(()=>{setMessage(\"\");setError(\"\");setSelectedEntry(null);setPlayers(Array.from({length:7},newPlayer));setCoaches([newCoach(),newCoach()]);setManagerName(\"\");setManagerPhone(\"\");setManagerPhoto(undefined);setImportPreview(null);setEditMatch(null);setHistory([]);},[code]);\n useEffect(()=>{if(eligibleSchools.length&&!eligibleSchools.some(s=>s.id===schoolId))setSchoolId(eligibleSchools[0].id);},[schoolId,eligibleSchools]);\n const registrationSearch=useRegistrationEntrySearch(selectedEvent?.id||\"\",eligibleSchools,tab===\"registration\"&&!!email,true,true);\n const savedEntries=registrationSearch.visible;\n const loadEntries=async()=>{registrationSearch.refresh();};\n const standings=useMemo(()=>groupCodes.map(group=>({group,rows:makeStandings(eventTeams,eventMatches,group)})),[groupCodes.join(\"|\"),teams,matches,selectedEvent?.id]);\n // Group qualification suggestions appear only when every group match has a result.\n const groupMatches=eventMatches.filter(m=>m.stage===\"group\");\n const allGroupDone=groupMatches.length===config.matches-(config.groupCount===4?7:1) && groupMatches.every(m=>m.status===\"completed\");\n const matchByNo=new Map(eventMatches.map(m=>[m.match_no,m]));\n const resolvedName=(value:string):string=>{\n  if(!allGroupDone)return value;\n  const groupRank=value.match(/^ที่\\s*([12])\\s*สาย\\s*([A-D])$/);\n  if(groupRank){const list=standings.find(s=>s.group===groupRank[2])?.rows;const idx=Number(groupRank[1])-1;\n   const tie=list?.[idx] && list.some((row,i)=>i!==idx && row.points===list[idx].points);\n   return list?.[idx]&&!tie?list[idx].school:value;\n  }\n  const matchWinner=value.match(/ชนะคู่ที่\\s*(\\d+)/);\n  if(matchWinner){const origin=matchByNo.get(Number(matchWinner[1]));return origin?winner(origin)||value:value;}\n  return value;\n };\n const refreshList=async()=>{await refresh();await loadEntries();};\n async function activatePublicView(){\n  if(!selectedEvent||!isAdmin||selectedEvent.status!==\"draft\")return;\n  if(!(await sportsConfirm(`เปิดแสดงประเภท ${config.title} ให้โรงเรียนเห็นรายชื่อสายได้ โดยยังไม่เปิดรับสมัครนักกีฬาใช่หรือไม่?`)))return;\n  setBusy(true);setError(\"\");try{\n   const r=await supabase.from(\"sports_events\").update({status:\"scheduled\"}).eq(\"id\",selectedEvent.id).eq(\"competition_id\",competitionId).eq(\"status\",\"draft\");\n   if(r.error)throw r.error;\n   setMessage(\"เปิดแสดงรายการและสายแล้ว แต่ยังไม่เปิดรับสมัครหรือเผยแพร่คู่แข่งขัน กรุณาตรวจและกดเผยแพร่โปรแกรมเมื่อพร้อม\");await refresh();\n  }catch(e){setError(errorText(e));}finally{setBusy(false);}\n }\n async function activateRegistration(){if(!selectedEvent||!isAdmin)return;\n  if(!(await sportsConfirm(`ยืนยันเปิดรับสมัครนักกีฬา ${config.title} ให้โรงเรียนกรอกข้อมูลได้หรือไม่?`)))return;\n  setBusy(true);try{const r=await supabase.from(\"sports_events\").update({status:\"registration\"}).eq(\"id\",selectedEvent.id).eq(\"competition_id\",competitionId);if(r.error)throw r.error;\n   setMessage(\"เปิดรับสมัครเรียบร้อยแล้ว\");await refresh();}catch(e){setError(errorText(e));}finally{setBusy(false);}\n }\n async function publish(){if(!isAdmin||!selectedEvent)return;\n  if(!isScheduleChecked){setError(\"ตรวจโปรแกรมไม่ครบ กรุณาตรวจวัน เวลา สถานที่ และจำนวนคู่ก่อนเผยแพร่\");return;}\n  if(selectedEvent.status===\"draft\"){setError(\"กรุณากด เปิดแสดงรายการ ก่อน แล้วจึงเผยแพร่โปรแกรมได้ โดยไม่จำเป็นต้องเปิดรับสมัคร\");return;}\n  const drafts=eventMatches.filter(m=>m.status===\"draft\");if(!drafts.length){setMessage(\"ไม่มีคู่ฉบับร่างที่ต้องเผยแพร่\");return;}\n  if(!(await sportsConfirm(`ยืนยันเผยแพร่โปรแกรม ${config.compact} จำนวน ${drafts.length} คู่?`)))return;\n  setBusy(true);setError(\"\");try{const r=await supabase.rpc(\"sports_basketball_publish\",{p_event:selectedEvent.id});\n   if(r.error)throw r.error;setMessage(\"เผยแพร่โปรแกรมเรียบร้อยแล้ว\");await refresh();}catch(e){setError(errorText(e));}finally{setBusy(false);}\n }\n function editPlayer(i:number,field:Exclude<keyof Player,\"photo\">,value:string){setPlayers(prev=>prev.map((p,index)=>index===i?{...p,...((field===\"name\"||field===\"prefix\")&&p[field]!==value?{student_code:\"\",grade_level:\"\",birth_date:\"\",player_role:\"\",player_note:\"\"}:{}),[field]:value}:p));}\n function editCoach(i:number,field:Exclude<keyof Coach,\"photo\">,value:string){setCoaches(prev=>prev.map((p,index)=>index===i?{...p,[field]:value}:p));}\n async function loadRoster(id:string){setBusy(true);setError(\"\");try{\n  const r=await supabase.rpc(\"sports_basketball_roster_details\",{p_entry:id});if(r.error)throw r.error;\n  const details=r.data as RosterDetails;setSelectedEntry(details);setSchoolId(details.school_id);\n  setPlayers(details.players.map(p=>({...parseDisplayName(p.full_name),student_code:p.student_code||\"\",grade_level:p.grade_level||\"\",birth_date:p.birth_date||\"\",jersey_number:p.jersey_number==null?\"\":String(p.jersey_number),player_role:p.player_role||\"\",player_note:p.player_note||\"\"})));\n  setCoaches(Array.from({length:2},(_,i)=>({name:details.coaches?.[i]?.name||\"\",phone:details.coaches?.[i]?.phone||\"\"})));\n  setManagerName(details.coaches?.[0]?.manager_name||\"\");setManagerPhone(details.coaches?.[0]?.manager_phone||\"\");setManagerPhoto(undefined);setImportPreview(null);setTab(\"registration\");\n }catch(e){setError(errorText(e));}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy||!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId))return;\n  const submittedPlayers=players.filter((p,i)=>i<7||hasPlayerData(p));\n  if(submittedPlayers.length<7 || submittedPlayers.length>12){setError(\"ต้องลงทะเบียนนักกีฬา 7–12 คนต่อทีม\");return;}\n  if(importPreview){setError(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(submittedPlayers.some(p=>!p.prefix||!p.name.trim()||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){setError(\"กรุณาระบุคำนำหน้า ชื่อ–สกุล และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const numbers=submittedPlayers.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){setError(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(coaches.length!==2||!coaches[0]?.name.trim()||coaches.some(c=>(c.name.trim()||c.phone.trim()||c.photo)&&(!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\"))))){setError(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ผู้ฝึกสอนอย่างน้อย 1 คน และกรอกข้อมูลผู้ช่วยให้ครบเฉพาะกรณีที่มี\");return;}\n  if((managerName.trim()||managerPhone.trim()||managerPhoto)&&(!managerName.trim()||!/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\")))){setError(\"หากระบุผู้จัดการทีม กรุณากรอกชื่อและเบอร์โทรศัพท์ให้ครบ\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){setError(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n   if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){setError(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไข\");return;}\n   if((players.some(p=>p.photo)||coaches.some(c=>c.photo)||managerPhoto)&&!(await sportsConfirm(\"ยืนยันว่ารูปที่เลือกตรงกับชื่อของแต่ละคนก่อนส่งใบสมัคร?\")))return;\n   setBusy(true);setError(\"\");try{\n    const existing=await readRegistrationEntries(selectedEvent.id,eligibleSchools,[schoolId],{excludeWithdrawn:true});\n    if(existing.length>1||(!selectedEntry&&existing.length)||(selectedEntry&&(existing.length!==1||existing[0].id!==selectedEntry.id)))throw new Error(\"ข้อมูลใบสมัครเปลี่ยนไป กรุณารีเฟรชและเปิดใบสมัครเดิม\");\n    const roster=submittedPlayers.map(p=>({full_name:p.prefix+p.name.trim(),student_code:p.student_code.trim()||null,grade_level:p.grade_level||null,birth_date:p.birth_date||null,jersey_number:p.jersey_number,player_role:p.player_role,player_note:p.player_note}));\n    const staff=coaches.map((c,i)=>({name:c.name.trim(),phone:c.phone.trim(),...(i===0?{manager_name:managerName.trim(),manager_phone:managerPhone.trim()}: {})}));\n    const result=selectedEntry&&!isAdmin?await supabase.rpc(\"sports_school_edit_team_v1\",{p_entry:selectedEntry.id,p_event:selectedEvent.id,p_school:schoolId,p_players:roster,p_coaches:staff,p_sport:\"basketball\"}):await supabase.rpc(\"sports_basketball_register\",{p_event:selectedEvent.id,p_school:schoolId,p_players:roster,p_coaches:staff});\n    if(result.error)throw result.error;\n    const entryId=result.data as string;\n    setMessage(\"บันทึกใบสมัครแล้ว กำลังแนบรูปที่เลือก…\");\n    const check=await supabase.rpc(\"sports_basketball_roster_details\",{p_entry:entryId});\n    const saved=check.data as RosterDetails|null;\n    if(check.error||!saved||saved.id!==entryId||saved.event_id!==selectedEvent.id||saved.school_id!==schoolId){setMessage(\"บันทึกใบสมัครแล้ว แต่ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิม ไม่ต้องสมัครใหม่\");await loadEntries();return;}\n    const failures:string[]=[];\n    for(let i=0;i<submittedPlayers.length;i++){\n      const file=submittedPlayers[i].photo;if(!file)continue;\n      const actual=saved.players[i],expected=roster[i];\n      if(!actual||actual.full_name.trim()!==expected.full_name.trim()||(actual.student_code||\"\").trim()!==(expected.student_code||\"\").trim()||String(actual.jersey_number)!==expected.jersey_number){failures.push(`นักกีฬา ${i+1}: ข้อมูลไม่ตรง`);continue;}\n      try{await uploadAthletePhoto(entryId,i,actual,file);}catch(e){failures.push(`นักกีฬา ${i+1}: ${errorText(e)}`);}\n    }\n    const actualStaff=footballStaffSlots(saved.coaches||[]);\n    for(const slot of footballStaffSlots(staff).filter(x=>x.name)){\n      const file=slot.key===\"manager\"?managerPhoto:coaches[slot.photoIndex-110]?.photo;if(!file)continue;\n      const actual=actualStaff.find(x=>x.key===slot.key);\n      if(!actual||actual.name!==slot.name){failures.push(`${slot.title}: ชื่อไม่ตรง`);continue;}\n      try{await uploadAthletePhoto(entryId,actual.photoIndex,actual.identity,file);}catch(e){failures.push(`${slot.title}: ${errorText(e)}`);}\n    }\n    await loadEntries();await loadRoster(entryId);\n    setMessage(failures.length?\"บันทึกใบสมัครแล้ว แต่บางรูปไม่สำเร็จ กรุณาแนบจากใบสมัครเดิม\":\"บันทึกใบสมัครและรูปที่เลือกเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\");\n    if(failures.length)setError(failures.join(\" · \"));\n   }catch(cause){setError(errorText(cause));}finally{setBusy(false);}\n }\n async function saveMatch(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!canScore||!editMatch)return;\n  const data=new FormData(e.currentTarget), status=String(data.get(\"status\")) as Match[\"status\"];\n  let periods:number[][]|null=null;\n  if(status===\"completed\"){\n   const values=Array.from({length:4},(_,i)=>[String(data.get(`q${i+1}a`)||\"\"),String(data.get(`q${i+1}b`)||\"\")]);\n   const ot=String(data.get(\"ot\")||\"\").trim();\n   if(ot)values.push(...ot.split(/\\r?\\n/).map(line=>line.trim().split(/\\s*[: ,]\\s*/)));\n   let a:number,b:number;\n   try{const scored=calculateBasketballScore(values);periods=scored.periods;a=scored.totalA;b=scored.totalB;}catch(error){setError(errorText(error));return;}\n   if(!(await sportsConfirm(`ยืนยันบันทึกผลจริง ${a} : ${b} ?`)))return;\n  }\n  const payload={scheduled_date:String(data.get(\"date\")||\"\")||null,start_time:String(data.get(\"time\")||\"\")||null,end_time:String(data.get(\"end\")||\"\")||null,\n   reviewed: isAdmin?data.get(\"reviewed\")===\"on\":editMatch.basketball_reviewed,\n   venue_name:String(data.get(\"venue\")||\"\"),team1_name:String(data.get(\"team1\")||\"\"),team2_name:String(data.get(\"team2\")||\"\"),periods,\n   notes:String(data.get(\"notes\")||\"\"),status};\n  setBusy(true);setError(\"\");try{const r=await supabase.rpc(\"sports_basketball_save_match\",{p_match:editMatch.id,p_expected:editMatch.updated_at,p_data:payload});\n   if(r.error)throw r.error;setEditMatch(null);setMessage(\"บันทึกโปรแกรม/ผลการแข่งขันสำเร็จ\");await refresh();\n  }catch(e){setError(errorText(e));}finally{setBusy(false);}\n }\n async function loadHistory(){if(!isAdmin||!selectedEvent)return;\n  const result=await supabase.from(\"sports_football_match_history\").select(\"id,changed_at,changed_by,before_data,after_data\").eq(\"event_id\",selectedEvent.id).order(\"changed_at\",{ascending:false}).limit(150);\n  if(result.error)setError(result.error.message);else setHistory((result.data||[]) as History[]);\n }\n return <main className=\"min-h-screen bg-[#eaf5ed] pb-16 text-[#0b174b]\">\n  <header className=\"bg-[#07123d] px-4 pb-5 pt-4 text-white sm:px-6\">\n   <div className=\"mx-auto max-w-7xl\">\n    <div className=\"mb-3 flex flex-wrap justify-between gap-2 text-xs font-semibold text-blue-100\"><div className=\"flex flex-wrap gap-4\"><Link href=\"/group-sports?section=results\" className=\"hover:underline\">← กลับหน้าผลการแข่งขัน</Link><Link href=\"/group-sports\" className=\"hover:underline\">โปรแกรมกีฬาทั้งหมด</Link></div><span>{email||\"ผู้เข้าชม\"}</span></div>\n    <div className=\"rounded-xl border border-white/15 bg-gradient-to-r from-[#0b1a62] via-[#124bd3] to-[#078de9] px-5 py-4 shadow-lg sm:px-7\">\n     <p className=\"text-xs font-bold tracking-[.18em] text-[#efff00]\">PHULANGKA GAMES 2026 · BASKETBALL</p>\n     <h1 className=\"mt-1 text-xl font-black text-white sm:text-2xl\">ระบบจัดการแข่งขันบาสเกตบอล</h1>\n     <p className=\"mt-1 text-xs text-white/80\">กีฬากลุ่มโรงเรียนมัธยมศึกษาจังหวัดพะเยา ครั้งที่ 30 · ทั้ง 4 ประเภท</p>\n    </div>\n   </div>\n  </header>\n  <div className=\"mx-auto max-w-7xl space-y-4 px-4 pt-4 sm:px-6\">\n   {error&&<div role=\"alert\" className=\"rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900\">{error}</div>}\n   {message&&<div role=\"status\" className=\"rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900\">{message}</div>}\n   {loading&&<div className={panel}>กำลังโหลดข้อมูลบาสเกตบอล…</div>}\n   {!loading&&<>\n    <section className={panel}>\n     <h2 className=\"mb-3 font-extrabold text-[#0b174b]\">เลือกรุ่นการแข่งขันบาสเกตบอล (4 ประเภท)</h2>\n     <div className=\"grid gap-2 sm:grid-cols-2 lg:grid-cols-4\">{BASKETBALL_CODES.map(key=><button type=\"button\" key={key} disabled={busy} onClick={()=>setCode(key)}\n      className={`min-h-16 rounded-xl border px-3 py-2 text-left text-sm font-extrabold transition ${code===key?\"border-[#bfd400] bg-[#efff00] text-[#09143e] shadow-md ring-2 ring-blue-200\":\"border-blue-200 bg-white text-[#123c91] hover:bg-blue-50\"}`}>\n      {BASKETBALL_CONFIG[key].title}</button>)}</div>\n     <div className=\"mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600\"><p>{config.venue} · {config.dateRange}</p><span className=\"rounded-full bg-blue-50 px-3 py-1 font-bold text-[#0755ce]\">{config.matches} คู่ · {config.groupCount===1?\"พบกันหมด\":`${config.groupCount} สาย`}</span></div>\n    </section>\n    <div className=\"grid gap-3 sm:grid-cols-3\"><div className={panel}><p className=\"text-xs text-slate-500\">ทีมในสาย</p><p className=\"text-2xl font-black\">{selectedEvent?eventTeams.length:\"—\"}</p></div><div className={panel}><p className=\"text-xs text-slate-500\">คู่แข่งขันที่มองเห็น</p><p className=\"text-2xl font-black\">{selectedEvent?eventMatches.length:\"—\"} / {config.matches}</p></div><div className={panel}><p className=\"text-xs text-slate-500\">บันทึกผลแล้ว / เผยแพร่</p><p className=\"text-2xl font-black\">{selectedEvent?completed:\"—\"} / {selectedEvent?published:\"—\"}</p></div></div>\n    <nav className=\"flex flex-wrap items-center gap-2\" aria-label=\"เมนูบาสเกตบอล\">{tabs.map(t=><button key={t.key} type=\"button\" disabled={busy} onClick={()=>{setTab(t.key);setEditMatch(null);if(t.key===\"history\")void loadHistory();}}\n      className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-extrabold ${tab===t.key?\"border-[#bfd400] bg-[#efff00] text-[#09143e] shadow ring-2 ring-blue-200\":\"border-blue-200 bg-white text-[#123c91] hover:bg-blue-50\"}`}>{t.label}</button>)}\n      <button type=\"button\" disabled={busy} onClick={()=>void refresh()} className={`${ghostButton} ml-auto`}>รีเฟรชข้อมูล</button></nav>\n    {(!selectedEvent||eventMatches.length===0)&&<div className=\"rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900\">{!selectedEvent\n      ? \"รุ่นนี้ยังไม่เปิดแสดงต่อผู้ชมทั่วไป หรือรายการยังไม่ได้ติดตั้งในฐานข้อมูล — ตัวเลขจากเอกสารไม่ใช่ข้อมูลที่ดึงจากฐานข้อมูล\"\n      : \"รายการนี้เปิดแสดงแล้ว แต่ยังไม่มีคู่แข่งขันที่เผยแพร่ให้บัญชีนี้เห็น\"}\n      {isAdmin?\" · ตรวจการติดตั้ง SQL 041 และข้อมูลรายการใน Supabase\":\" · รอผู้ดูแลตรวจสอบและเผยแพร่โปรแกรม\"}</div>}\n    {tab===\"schedule\"&&<section className={panel}>\n     <div className=\"flex flex-wrap items-center justify-between gap-3\"><div><h2 className=\"text-lg font-black\">โปรแกรมและผลการแข่งขัน</h2><p className=\"text-sm text-slate-500\">ตารางตาม PDF ต้นฉบับ · วันเวลาแสดงจากฐานข้อมูลจริง</p></div>\n      {isAdmin&&selectedEvent&&<div className=\"flex flex-wrap gap-2\">\n       {selectedEvent.status===\"draft\"&&<button disabled={busy} onClick={()=>void activatePublicView()} className={ghostButton}>เปิดแสดงรุ่นนี้ (ยังไม่รับสมัคร)</button>}\n       {selectedEvent.status!==\"registration\"&&<button disabled={busy} onClick={()=>void activateRegistration()} className={ghostButton}>เปิดรับสมัครนักกีฬา</button>}\n       <button disabled={busy||selectedEvent.status===\"draft\"||!isScheduleChecked||!eventMatches.some(m=>m.status===\"draft\")} onClick={()=>void publish()} className={primaryButton}>เผยแพร่โปรแกรม ({eventMatches.filter(m=>m.status===\"draft\").length} คู่)</button>\n      </div>}\n     </div>\n     {isAdmin&&eventMatches.some(m=>!m.basketball_reviewed)&&<div className=\"mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900\"><b>โปรแกรมรอผู้จัดยืนยัน:</b>{eventMatches.filter(m=>!m.basketball_reviewed).map(m=><p key={m.id} className=\"mt-2\">คู่ {m.match_no}: {m.basketball_review_note}</p>)}</div>}\n     {isAdmin&&eventMatches.some(m=>collisionMatchIds.has(m.id))&&<p role=\"alert\" className=\"mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-900\">พบคู่บาสเกตบอลที่ใช้สนาม วัน และเวลาซ้อนกัน กรุณาแก้ไขก่อนเผยแพร่</p>}\n     {isAdmin&&<div className=\"mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-[#123c91]\">ขั้นตอน: 1) เปิดแสดงรุ่นให้เห็นสาย (ยังไม่เปิดรับสมัคร) 2) ตรวจคู่ วัน เวลา สนาม 3) เผยแพร่โปรแกรม · การเปิดรับสมัครนักกีฬาเป็นปุ่มแยกต่างหาก · โปรแกรมฉบับร่างยังไม่แสดงแก่ผู้ชมทั่วไป</div>}\n     <div className=\"mt-4 overflow-x-auto\"><table className=\"w-full min-w-[760px] text-left text-sm\"><thead className=\"bg-blue-50 text-[#0b174b]\"><tr><th className=\"p-3\">คู่ที่</th><th className=\"p-3\">วัน / เวลา</th><th className=\"p-3\">รอบ / สาย</th><th className=\"p-3\">คู่แข่งขัน</th><th className=\"p-3\">ผล</th><th className=\"p-3\">สถานะ</th>{canScore&&<th className=\"p-3\">จัดการ</th>}</tr></thead>\n      <tbody>{eventMatches.map(m=><InlineMatchFragment key={m.id}><tr key={m.id} className=\"border-b border-slate-100 last:border-0\"><td className=\"p-3 font-bold\">{m.match_no}</td><td className=\"p-3 whitespace-nowrap\">{formatThaiFootballDate(m.scheduled_date)}<br/><span className=\"font-bold text-[#123c91]\">{m.start_time?.slice(0,5)||\"รอยืนยัน\"}{m.basketball_end_time?`–${m.basketball_end_time.slice(0,5)}`:\"\"} น.</span></td>\n       <td className=\"p-3 whitespace-nowrap\">{stageNames[m.stage]}{m.group_code?` · สาย ${m.group_code}`:\"\"}</td>\n       <td className=\"p-3\"><strong>{resolvedName(m.team1_name)}</strong><span className=\"px-2 text-slate-400\">พบ</span><strong>{resolvedName(m.team2_name)}</strong></td>\n       <td className=\"p-3 whitespace-nowrap font-black text-[#123c91]\">{signedScore(m)}{m.basketball_periods&&<div className=\"mt-1 text-xs font-normal text-slate-500\">{m.basketball_periods.map((row,i)=>`${i<4?`Q${i+1}`:`OT${i-3}`} ${row[0]}:${row[1]}`).join(\" · \")}</div>}</td><td className=\"p-3 text-xs\">{statusNames[m.status]}{!m.basketball_reviewed&&<p className=\"mt-1 font-bold text-amber-800\">รอยืนยัน</p>}</td>\n       {canScore&&<td className=\"p-3\"><button disabled={!isAdmin&&m.status!==\"published\"&&m.status!==\"completed\"} type=\"button\" onClick={()=>{setEditMatch(m);setError(\"\");}} className=\"inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:border-[#10388d] hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-blue-300 disabled:bg-blue-300 disabled:opacity-60\">แก้ไข / บันทึกผล</button></td>}\n      </tr>{editMatch?.id===m.id&&(canScore&&editMatch)&&<tr className=\"bg-blue-50/40\"><td colSpan={7} className=\"p-2 sm:p-3\">{/* inline-match-editor-v1 */}<form onSubmit={e=>void saveMatch(e)} className=\"mt-5 space-y-3 rounded-2xl border border-blue-300 bg-[#f5f9ff] p-4\" key={editMatch.id}>\n      <div className=\"flex items-center justify-between gap-2\"><h3 className=\"font-black\">แก้ไขคู่ที่ {editMatch.match_no} · {config.compact}</h3><button type=\"button\" onClick={()=>setEditMatch(null)} className={ghostButton}>ปิด</button></div>\n      <div className=\"grid gap-3 sm:grid-cols-2 lg:grid-cols-4\"><label className=\"text-xs font-semibold\">วันที่<input type=\"date\" name=\"date\" readOnly={!isAdmin} defaultValue={editMatch.scheduled_date||\"\"} className={control} required/></label><label className=\"text-xs font-semibold\">เวลา<input type=\"time\" name=\"time\" readOnly={!isAdmin} defaultValue={editMatch.start_time?.slice(0,5)||\"\"} className={control} required/></label><label className=\"text-xs font-semibold\">เวลาสิ้นสุด<input type=\"time\" name=\"end\" readOnly={!isAdmin} defaultValue={editMatch.basketball_end_time?.slice(0,5)||\"\"} className={control} required/></label><label className=\"text-xs font-semibold sm:col-span-2\">สนาม<input name=\"venue\" readOnly={!isAdmin} defaultValue={editMatch.venue_name} className={control} required/></label></div>\n      <datalist id=\"basketball-team-names\">{eventTeams.map(t=><option key={t.id} value={t.school_name}/>)}</datalist><div className=\"grid gap-3 sm:grid-cols-2\"><label className=\"text-xs font-semibold\">ทีมแรก<input name=\"team1\" readOnly={editMatch.stage===\"group\"} list=\"basketball-team-names\" defaultValue={resolvedName(editMatch.team1_name)} className={control} required/></label><label className=\"text-xs font-semibold\">ทีมที่สอง<input name=\"team2\" readOnly={editMatch.stage===\"group\"} list=\"basketball-team-names\" defaultValue={resolvedName(editMatch.team2_name)} className={control} required/></label></div>\n      <div className=\"rounded-xl border border-blue-200 bg-white p-3\"><p className=\"mb-2 font-bold text-[#123c91]\">คะแนนรายควอเตอร์ (ระบบรวมคะแนนเอง)</p><div className=\"grid gap-2 sm:grid-cols-4\">{[1,2,3,4].map(q=><div key={q} className=\"rounded-lg bg-blue-50 p-2\"><b>Q{q}</b><label className=\"block text-xs\">ทีมแรก<input type=\"number\" min=\"0\" max=\"999\" name={`q${q}a`} defaultValue={editMatch.basketball_periods?.[q-1]?.[0]??\"\"} className={control}/></label><label className=\"block text-xs\">ทีมที่สอง<input type=\"number\" min=\"0\" max=\"999\" name={`q${q}b`} defaultValue={editMatch.basketball_periods?.[q-1]?.[1]??\"\"} className={control}/></label></div>)}</div><label className=\"mt-3 block text-xs font-semibold\">ต่อเวลา OT (ถ้าเสมอ) · หนึ่งบรรทัดต่อช่วง เช่น 8:6<textarea name=\"ot\" defaultValue={editMatch.basketball_periods?.slice(4).map(row=>row.join(\":\")).join(\"\\n\")||\"\"} className={control} rows={2}/></label></div>\n      <label className=\"block text-xs font-semibold\">สถานะ<select name=\"status\" defaultValue={editMatch.status} className={control}>{Object.entries(statusNames).filter(([key])=>editMatch.status===\"draft\"?key===\"draft\":key===\"published\"||key===\"completed\").map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>\n      {editMatch.basketball_review_note&&<div className=\"rounded-xl bg-amber-50 p-3 text-sm text-amber-900\">{editMatch.basketball_review_note}</div>}\n      {isAdmin&&<label className=\"flex items-center gap-2 text-sm font-bold\"><input type=\"checkbox\" name=\"reviewed\" defaultChecked={editMatch.basketball_reviewed}/>ยืนยันตรวจสอบข้อสังเกตและโปรแกรมกับผู้จัดแล้ว</label>}\n      <label className=\"block text-xs font-semibold\">หมายเหตุ<textarea name=\"notes\" defaultValue={editMatch.notes} className={control} rows={2}/></label>\n      <p className=\"text-xs text-slate-600\">ถ้าเสมอให้กรอกคะแนนช่วงต่อเวลา จนกว่าจะมีผู้ชนะ · บันทึกข้อมูลจริงใน Supabase</p>\n      <button type=\"submit\" disabled={busy} className=\"inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:border-[#10388d] hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-blue-300 disabled:bg-blue-300 disabled:opacity-60\">บันทึกโปรแกรม / ผล</button></form></td></tr>}</InlineMatchFragment>)}</tbody></table></div>\n     {!eventMatches.length&&<p className=\"mt-3 rounded-lg bg-slate-50 p-4 text-sm text-slate-500\">ยังไม่มีโปรแกรมที่เผยแพร่</p>}\n     \n    </section>}\n    {tab===\"groups\"&&<section className={panel}><h2 className=\"text-lg font-black\">รายชื่อทีมและการแบ่งสาย</h2><p className=\"mt-1 text-sm text-slate-500\">ยึดตามผังสายจาก PDF ต้นฉบับ</p>\n     <div className=\"mt-4 grid gap-3 md:grid-cols-2\">{groupCodes.map(g=><div key={g} className=\"rounded-xl border border-blue-200\"><div className=\"bg-blue-50 px-4 py-3 font-black text-[#123c91]\">สาย {g}</div><ol className=\"divide-y divide-slate-100\">{eventTeams.filter(t=>t.group_code===g).sort((a,b)=>a.seed_order-b.seed_order).map((team,i)=><li key={team.id} className=\"px-4 py-3 text-sm\"><span className=\"mr-3 text-slate-500\">{i+1}.</span>{team.school_name}</li>)}</ol></div>)}</div>\n     {!eventTeams.length&&<p className=\"mt-3 text-slate-500\">ยังไม่มีข้อมูลสายที่เผยแพร่</p>}\n    </section>}\n    {tab===\"standings\"&&<section className={panel}><h2 className=\"text-lg font-black\">ตารางคะแนน · {config.compact}</h2><p className=\"mt-1 text-sm text-slate-500\">ชนะ 2 คะแนน แพ้ 0 คะแนน · เสมอให้ต่อเวลา</p>\n     <div className=\"mt-4 space-y-4\">{standings.map(s=><div key={s.group} className=\"overflow-x-auto rounded-xl border border-slate-200\"><h3 className=\"bg-blue-50 px-4 py-3 font-black text-[#123c91]\">สาย {s.group}</h3><table className=\"w-full min-w-[600px] text-sm\"><thead className=\"bg-slate-50 text-slate-600\"><tr>{[\"อันดับ\",\"โรงเรียน\",\"แข่ง\",\"ชนะ\",\"แพ้\",\"ได้/เสีย\",\"ผลต่าง\",\"คะแนน\"].map(x=><th key={x} className=\"px-3 py-2 text-left\">{x}</th>)}</tr></thead><tbody>{s.rows.map((row,i)=><tr key={row.school} className=\"border-t\"><td className=\"p-3 font-bold\">{s.rows.some((other,j)=>j!==i&&other.points===row.points)?\"รอยืนยัน\":i+1}</td><td className=\"p-3 font-bold\">{row.school}</td><td className=\"p-3\">{row.played}</td><td className=\"p-3\">{row.win}</td><td className=\"p-3\">{row.loss}</td><td className=\"p-3\">{row.scored}/{row.conceded}</td><td className=\"p-3\">{row.scored-row.conceded}</td><td className=\"p-3 font-black text-[#0755ce]\">{row.points}</td></tr>)}</tbody></table></div>)}</div>\n     <p className=\"mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-900\">หากคะแนนเท่ากัน ระบบยังไม่สรุปผู้เข้ารอบอัตโนมัติ ให้กรรมการยืนยันตามเกณฑ์ที่คณะกรรมการตกลง (รุ่นชายไม่จำกัดอายุใช้การจับฉลาก; รุ่นอื่นให้ยืนยันตามระเบียบ) ผลต่างคะแนนเป็นข้อมูลประกอบเท่านั้น</p>\n    </section>}\n    {tab===\"knockout\"&&<section className={panel}><h2 className=\"text-lg font-black\">สายการแข่งขันรอบน็อกเอาต์</h2><p className=\"mt-1 text-sm text-slate-500\">รอบและเวลาอ้างอิง PDF · ทีมที่เข้ารอบจะแสดงตามผลจริงที่บันทึกแล้ว กรรมการยืนยันชื่อทีมตามผลรอบก่อนหน้า หากคะแนนเท่ากันให้ตรวจเกณฑ์กับคณะกรรมการก่อนบันทึก</p>\n     <div className=\"mt-4 grid gap-3 md:grid-cols-2\">{eventMatches.filter(x=>x.stage!==\"group\").map(m=><div key={m.id} className=\"rounded-xl border border-blue-200 bg-white p-4\"><div className=\"flex justify-between gap-2\"><span className=\"text-xs font-bold text-[#0755ce]\">{stageNames[m.stage]} · คู่ที่ {m.match_no}</span><span className=\"text-xs\">{formatThaiFootballDate(m.scheduled_date)} · {m.start_time?.slice(0,5)} น.</span></div><div className=\"mt-3 text-sm font-black\">{resolvedName(m.team1_name)} <span className=\"px-2 text-slate-400\">พบ</span> {resolvedName(m.team2_name)}</div><div className=\"mt-2 font-black text-[#123c91]\">{signedScore(m)}</div>{canScore&&<button onClick={()=>{setTab(\"schedule\");setEditMatch(m);}} className=\"inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:border-[#10388d] hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-blue-300 disabled:bg-blue-300 disabled:opacity-60 mt-3\">กำหนดทีม / บันทึกผล</button>}</div>)}</div>\n    </section>}\n    {tab===\"registration\"&&<Registration sport=\"BB\" code={code} eventId={selectedEvent?.id} completed={completed>0} officialExpected={canScore}><section className={panel}>\n      <div className=\"flex flex-wrap justify-between gap-2\"><div><h2 className=\"text-lg font-black\">ลงทะเบียนนักกีฬาบาสเกตบอล</h2><p className=\"mt-1 text-sm text-slate-500\">โรงเรียนละ 1 ทีมต่อประเภท · ข้อมูลรับทันที ตรวจตัวและระเบียบที่สนาม</p></div><span className=\"rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-[#0755ce]\">ใช้ร่วมกับระบบบัญชีโรงเรียนเดิม</span></div>\n      {!email&&<p className=\"mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900\">กรุณา <Link href=\"/group-sports/login\" className=\"font-bold underline\">เข้าสู่ระบบบัญชีโรงเรียน</Link> ก่อนลงทะเบียน</p>}\n      {selectedEvent?.status===\"draft\"&&<p className=\"mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900\">รายการนี้ยังไม่เปิดแสดงต่อโรงเรียน</p>}\n      {canRegister&&<form onSubmit={e=>void register(e)} className=\"mt-4 space-y-4\"><fieldset disabled={busy} className=\"min-w-0 space-y-4\">\n       <div className=\"grid gap-3 sm:grid-cols-2\"><label className=\"text-xs font-bold\">โรงเรียน<select disabled={Boolean(selectedEntry)} value={schoolId} onChange={e=>{setSchoolId(e.target.value);setSelectedEntry(null);setPlayers(Array.from({length:7},newPlayer));setCoaches([newCoach(),newCoach()]);setManagerName(\"\");setManagerPhone(\"\");setManagerPhoto(undefined);}} className={control}>{eligibleSchools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className=\"text-xs font-bold\">ประเภทการแข่งขัน<input disabled readOnly value={config.title} className={`${control} bg-slate-50`}/></label></div>\n       <div className=\"rounded-xl border border-slate-200 p-3\"><div className=\"mb-3 flex flex-wrap justify-between gap-2\"><h3 className=\"font-extrabold\">ครูผู้ควบคุมทีม</h3><span className=\"text-xs text-slate-600\">ผู้ฝึกสอน 1 คนก็ส่งใบสมัครได้</span></div>\n        <div className=\"mb-4 rounded-lg border border-blue-200 bg-blue-50/50 p-3\">\n        <h4 className=\"font-bold text-[#123c91]\">ผู้จัดการทีม</h4>\n        <p className=\"mt-1 text-xs text-slate-600\">ไม่บังคับ · หากมีผู้จัดการทีม ให้กรอกชื่อและเบอร์โทรศัพท์</p>\n        <div className=\"mt-2 grid gap-2 sm:grid-cols-2\">\n          <input className={control} aria-label=\"ชื่อผู้จัดการทีม\" placeholder=\"ชื่อ–สกุลผู้จัดการทีม\" value={managerName} onChange={e=>setManagerName(e.target.value)}/>\n          <input className={control} aria-label=\"เบอร์โทรศัพท์ผู้จัดการทีม\" inputMode=\"tel\" placeholder=\"เบอร์โทรศัพท์\" value={managerPhone} onChange={e=>setManagerPhone(e.target.value)}/>\n        </div>\n       </div>\n       <p className=\"mb-2 text-xs text-slate-600\">ครูผู้ควบคุมคนแรกแสดงเป็นผู้ฝึกสอน และคนถัดไปเป็นผู้ช่วยผู้ฝึกสอนในใบรายชื่อ · แผงรูปตามต้นฉบับแสดงเฉพาะนักกีฬา</p><div className=\"space-y-2\">{coaches.map((c,i)=><div key={i} className=\"rounded-lg border border-slate-200 p-2\"><p className=\"mb-1 text-xs font-bold\">{i===0?\"ผู้ฝึกสอน *\":\"ผู้ช่วยผู้ฝึกสอน (ไม่บังคับ)\"}</p><div className=\"grid items-center gap-2 sm:grid-cols-[1fr_1fr_auto]\"><input aria-label={`ชื่อครู ${i+1}`} required={i===0} className={control} placeholder=\"ชื่อ–สกุลครูผู้ควบคุม\" value={c.name} onChange={e=>editCoach(i,\"name\",e.target.value)}/><input aria-label={`โทรศัพท์ครู ${i+1}`} required={i===0} className={control} inputMode=\"tel\" placeholder=\"เบอร์โทรศัพท์\" value={c.phone} onChange={e=>editCoach(i,\"phone\",e.target.value)}/>{i===1&&<button type=\"button\" onClick={()=>setCoaches(prev=>prev.map((c,n)=>n===i?newCoach():c))} className={ghostButton}>ล้างช่อง</button>}</div></div>)}</div>\n       </div>\n       <div className=\"rounded-xl border border-emerald-200 bg-emerald-50/40 p-3\"><div className=\"flex flex-wrap items-center justify-between gap-3\"><div><h3 className=\"font-extrabold\">นำเข้ารายชื่อจาก Excel</h3><p className=\"text-xs text-slate-600\">ดาวน์โหลดแม่แบบเฉพาะรุ่น กรอกชื่อ–สกุลและหมายเลขเสื้อ 7–12 คน แล้วอัปโหลดตรวจรายชื่อก่อนใช้</p></div><button type=\"button\" className=\"rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white\" onClick={()=>void downloadBasketballRosterTemplate(code).catch(e=>setError(errorText(e)))}>↓ ดาวน์โหลด Excel</button></div>\n         <input type=\"file\" aria-label=\"นำเข้า Excel บาสเกตบอล\" accept=\".xlsx\" className=\"mt-3 block w-full text-xs\" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value=\"\";if(!file)return;\n          void importBasketballRosterExcel(file,code).then(rows=>{setImportPreview(rows);setError(\"\");}).catch(err=>{setError(errorText(err));setImportPreview(null);});}}/>\n         {importPreview&&<div className=\"mt-3 rounded-lg border border-emerald-300 bg-white p-3\"><p className=\"text-sm font-bold\">ตรวจพบ {importPreview.length} คน จาก Excel กรุณาตรวจชื่อและหมายเลขเสื้อก่อนนำมาใช้</p><div className=\"mt-2 max-h-40 overflow-y-auto text-xs\">{importPreview.map((p,i)=><p key={i}>{i+1}. {p.prefix}{p.name} · เสื้อ {p.jersey_number}</p>)}</div><div className=\"mt-3 flex gap-2\"><button type=\"button\" className={primaryButton} onClick={async ()=>{if(players.some(p=>p.photo)&&!(await sportsConfirm(\"การนำเข้า Excel จะแทนที่รายชื่อและรูปที่เลือกแต่ยังไม่บันทึก ยืนยันหรือไม่?\")))return;setPlayers(importPreview.map(p=>{const prior=players.find(x=>x.prefix===p.prefix&&x.name.trim()===p.name.trim());return {...p,student_code:prior?.student_code||\"\",grade_level:prior?.grade_level||\"\",birth_date:prior?.birth_date||\"\",player_role:prior?.player_role||\"\",player_note:prior?.player_note||\"\"};}));setImportPreview(null);}}>ใช้รายชื่อในฟอร์ม</button><button type=\"button\" className={ghostButton} onClick={()=>setImportPreview(null)}>ยกเลิก</button></div></div>}\n        </div>\n       <div className=\"rounded-xl border border-slate-200 p-3\"><div className=\"mb-3 flex flex-wrap justify-between gap-2\"><div><h3 className=\"font-extrabold\">รายชื่อนักกีฬา ({players.filter(hasPlayerData).length}/12)</h3><p className=\"text-xs text-slate-500\">กรอกชื่อ–สกุล หมายเลขเสื้อ อย่างน้อย 7 คน · เพิ่มได้อีก 0–5 คน (ไม่บังคับ) · แนบรูปตามจริง · รุ่น 15 ปี ตรวจคุณสมบัติจากสำเนาบัตรประชาชน ณ สนาม</p></div><button type=\"button\" disabled={players.length>=12} onClick={()=>setPlayers(prev=>[...prev,newPlayer()])} className={ghostButton}>+ เพิ่มนักกีฬา</button></div>\n        <div className=\"space-y-3\">{players.map((p,i)=><div key={i} className=\"rounded-lg border border-slate-200 bg-slate-50/50 p-3\"><div className=\"mb-2 flex items-center justify-between\"><span className=\"text-xs font-extrabold\">{i<7?`นักกีฬาคนที่ ${i+1} *`:`นักกีฬาเพิ่มเติมคนที่ ${i+1} (ไม่บังคับ)`}</span><button type=\"button\" disabled={players.length<=7} onClick={()=>setPlayers(prev=>prev.filter((_,n)=>n!==i))} className=\"text-xs font-bold text-red-800 disabled:text-slate-400\">ลบคนนี้</button></div>\n          <AthleteFields player={p} prefixes={FOOTBALL_NAME_PREFIXES} required={i<7||hasPlayerData(p)} birth={false} busy={busy} change={(k,v)=>editPlayer(i,k,v)}/>\n          <FootballPhotoPicker file={p.photo} onChange={file=>setPlayers(prev=>prev.map((item,j)=>j===i?{...item,photo:file}:item))} label={`รูปนักกีฬาคนที่ ${i+1}`} enabled={!busy}/>\n        </div>)}</div>\n       </div>\n       <div className=\"flex flex-wrap gap-2\"><button type=\"submit\" disabled={busy||!selectedEvent} className={primaryButton}>{busy?\"กำลังบันทึก…\":selectedEntry?\"บันทึกแก้ไขใบสมัคร\":\"ส่งใบสมัครนักกีฬา\"}</button><button type=\"button\" onClick={()=>{setSelectedEntry(null);setPlayers(Array.from({length:7},newPlayer));setCoaches([newCoach(),newCoach()]);setManagerName(\"\");setManagerPhone(\"\");setManagerPhoto(undefined);}} className={ghostButton}>เริ่มใบสมัครใหม่ / ล้างแบบฟอร์ม</button></div>\n      </fieldset></form>}\n      {selectedEntry&&!busy&&<div className=\"mt-5 rounded-xl border border-blue-200 p-4\"><h3 className=\"font-black\">ใบสมัคร: {selectedEntry.school_name}</h3><p className=\"mt-1 text-xs text-slate-600\">ตรวจรูปที่บันทึกแล้ว หรือแนบ/เปลี่ยนรูปเพิ่มเติมโดยไม่ต้องลงทะเบียนใหม่</p><AthletePhotoManager entryId={selectedEntry.id} athletes={selectedEntry.players.map(p=>({full_name:p.full_name,student_code:p.student_code}))}/><FootballStaffPhotoManager entryId={selectedEntry.id} coaches={selectedEntry.coaches||[]}/>\n       <Link href={`/group-sports/basketball/print?entry=${encodeURIComponent(selectedEntry.id)}`} target=\"_blank\" className={`${primaryButton} mt-3 inline-flex`}>พิมพ์ใบรายชื่อ / แผงรูป / บันทึก PDF ↗</Link></div>}\n      {!!email&&<div className=\"mt-5\"><RegistrationEntrySearch search={registrationSearch} busy={busy}/><div className=\"mt-2 space-y-2\">{savedEntries.map(x=><div key={x.id} className=\"flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm\"><div><strong>{x.school_name}</strong><p className=\"text-xs text-slate-500\">{x.athlete_count} คน · รับข้อมูลแล้ว ตรวจตัวจริงที่สนาม</p></div><div className=\"flex gap-2\"><button disabled={busy} onClick={()=>void loadRoster(x.id)} className={ghostButton}>ดูรายชื่อ / แนบรูป / แก้ไข</button><Link target=\"_blank\" href={`/group-sports/basketball/print?entry=${encodeURIComponent(x.id)}`} className={ghostButton}>พิมพ์ PDF</Link></div></div>)}</div>\n       {!isAdmin&&savedEntries.map(x=><SchoolLateRosterAppend key={`append:${x.id}`} entryId={x.id} onSaved={()=>{void loadEntries();}}/>)}\n       \n      </div>}\n    <RegisteredSchoolsList eventId={selectedEvent?.id} title={config.title} busy={busy}/></section></Registration>}\n    {tab===\"rules\"&&<section className={panel}><h2 className=\"text-lg font-black\">ระเบียบการแข่งขันและแบบฟอร์ม</h2><p className=\"mt-2 text-sm leading-7 text-slate-600\">4 ควอเตอร์ ควอเตอร์ละ 8 นาที (รอบรอง/ชิงชายไม่จำกัดอายุ 10 นาทีแบบหยุดเวลา) · พัก 2/5/2 นาที · ชนะ 2 แพ้ 0 · ต่อเวลาครั้งละ 5 นาที · นักกีฬา 7–12 คน เจ้าหน้าที่ 3 คน · ยืนยันรายชื่อผู้เล่น 5 คนแรกก่อนแข่ง 15 นาที</p>\n     <Link href={config.source} target=\"_blank\" className={`${primaryButton} mt-4 inline-flex`}>เปิด PDF โปรแกรมและระเบียบฉบับเต็ม ↗</Link>\n     <p className=\"mt-3 text-xs text-slate-500\">เอกสารใบรายชื่อ แผงรูป ลายเซ็นผู้ฝึกสอนและผู้บริหารอยู่ในไฟล์เดียวกันและในหน้าพิมพ์ใบสมัคร</p>\n     {config.notes&&<div className=\"mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900\">{config.notes}</div>}\n    </section>}\n    {tab===\"history\"&&<section className={panel}><h2 className=\"text-lg font-black\">ประวัติการแก้ไขโปรแกรมและผล</h2>{!isAdmin?<p className=\"mt-2 text-sm text-slate-600\">เฉพาะผู้ดูแลการแข่งขัน</p>:<><button onClick={()=>void loadHistory()} className={`${ghostButton} mt-2`}>โหลดประวัติ</button><div className=\"mt-3 space-y-2\">{history.map(x=><div className=\"rounded-lg border border-slate-200 p-3 text-xs\" key={x.id}><p className=\"font-bold\">{formatThaiFootballDate(x.changed_at.slice(0,10))} · {new Date(x.changed_at).toLocaleTimeString(\"th-TH\",{timeZone:\"Asia/Bangkok\"})}</p><p className=\"mt-1 text-slate-600\">ก่อน: {String(x.before_data?.status||\"\")} · หลัง: {String(x.after_data?.status||\"\")} · ผล {String(x.after_data?.score1??\"-\")} : {String(x.after_data?.score2??\"-\")}</p></div>)}{!history.length&&<p className=\"text-sm text-slate-500\">ยังไม่มีประวัติที่แสดง</p>}</div></>}</section>}\n    {canScore&&selectedEvent&&<Link href={`/group-sports/results/event?event=${encodeURIComponent(selectedEvent.id)}`} className={`${primaryButton} inline-block`}>บันทึกอันดับรางวัล / ออกเกียรติบัตร →</Link>}\n    <p className=\"pb-4 text-xs text-slate-500\">โปรแกรมบาสเกตบอลตามเอกสารปี 2569 · รักษาเลขคู่ 1–52 เพิ่มคู่รอยืนยัน 53–54 · เกณฑ์ชนะเลิศของ 3 รุ่นพบกันหมดต้องยืนยันกับผู้จัดก่อนเผยแพร่</p>\n   </>}\n  </div>\n </main>;\n}\n"
 ],
 [
  "src/components/group-sports/BoxingDashboard.tsx",
  "1e7b9a727bcc45f793f8cce4a6bef924f370c035f13a4079d3b76d663846c819",
  [
   [
    "a8f780fcac128311009ebfea5426dd36b7ca58f4d74d70daf090244f4e86711f",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      111,
      112,
      " {tab==='registration'&&<Registration sport=\"BX\" code={code}><>\n"
     ],
     [
      121,
      122,
      " </></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/FootballDashboard.tsx",
  "8cedde0b6d438fe4fa546736d6f188496c8ddf03ccc221df3c0d0763907d02d7",
  [
   [
    "b4ffdfb7c7b7cad25998e212c75b88f7b03373226f04c0c8b2b1ed455c971520",
    [
     [
      1,
      1,
      "import Registration, {AthleteFields} from \"@/components/group-sports/Registration\";\n"
     ],
     [
      369,
      370,
      "    {tab===\"registration\"&&<Registration sport=\"FB\" code={code}><section className={panel}>\n"
     ],
     [
      395,
      396,
      "          <AthleteFields player={p} prefixes={FOOTBALL_NAME_PREFIXES} required={true} birth={true} busy={busy} change={(k,v)=>editPlayer(i,k,v)}/>\n"
     ],
     [
      408,
      409,
      "    <RegisteredSchoolsList eventId={selectedEvent?.id} title={config.title} busy={busy}/></section></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/FutsalDashboard.tsx",
  "6e6d2bb2f30aa6413b4ab07f45dd582928207f446cb8307a6066ecb99b318852",
  [
   [
    "4fefb65eb22029e293be654b86f14fb7c0c5e121261bf772f97f70d72de8bb90",
    [
     [
      1,
      1,
      "import Registration, {AthleteFields} from \"@/components/group-sports/Registration\";\n"
     ],
     [
      323,
      324,
      "    {tab===\"registration\"&&<Registration sport=\"FS\" code={code}><section className={panel}>\n"
     ],
     [
      349,
      350,
      "          <AthleteFields player={p} prefixes={FOOTBALL_NAME_PREFIXES} required={true} birth={true} busy={busy} change={(k,v)=>editPlayer(i,k,v)}/>\n"
     ],
     [
      362,
      363,
      "    <RegisteredSchoolsList eventId={selectedEvent?.id} title={config.title} busy={busy}/></section></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/GroupSportsDashboard.tsx",
  "b0bab522a5c970fda9e4c09153abc5bff770ef348554af648bd3ef59268d82cd",
  [
   [
    "2e8583c5aa228b4fb701f067ac7b852daedd76f2cc1e19160f8e228360e35fee",
    [
     [
      2353,
      2354,
      ""
     ],
     [
      2515,
      2516,
      "                {!canManageSchool && <div className=\"mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900\">เลือกกีฬาและรุ่นที่รับผิดชอบด้วยบัญชีกรรมการ หรือเข้าสู่ระบบบัญชีโรงเรียนเพื่อลงทะเบียนของโรงเรียน <Link href=\"/group-sports/login\" className=\"font-bold underline\">เข้าสู่ระบบโรงเรียน</Link></div>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/PetanqueDashboard.tsx",
  "ac293abebdb920b5b1b37dc7e21f4ff251e61f7db928e5c2be076558129e4fea",
  [
   [
    "b8309e524042a3cc029e5308cd508ea602ce5ae50b1df7f3a5a6c1afec775aa2",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      60,
      61,
      " {tab==='registration'&&<Registration sport=\"PT\" code={code}><SportRegistrationEmbed sport=\"petanque\" title=\"เปตอง\" /></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/Registration.tsx",
  "20d6f6f4a10dcc3fb1b64af51e25987f705c4ed230fcbec9ec203851c75b0e14",
  [
   [
    "97bb046fd069998b3bcd91c512b301cea3d0a87c5d5298c4fb6deb6a351cdabb",
    null
   ]
  ],
  "\"use client\";\nimport Link from \"next/link\";\nimport { useState, useEffect, useRef } from \"react\";\nimport { supabase } from \"@/lib/supabase\";\nimport { sportsConfirm } from \"@/lib/group-sports/sports-dialog\";\n\nimport ThaiDatePicker from \"@/components/group-sports/ThaiDatePicker\";\nimport FootballPhotoPicker from \"@/components/group-sports/FootballPhotoPicker\";\nimport {\n  athletePhotoPath,\n  verifyPhotoFile,\n  ROV_PHOTO_BUCKET,\n} from \"@/lib/group-sports/rov-photos\";\nconst blank = () => ({\n  prefix: \"\",\n  name: \"\",\n  jersey_number: \"\",\n  birth_date: \"\",\n  student_code: \"\",\n  grade_level: \"\",\n  player_role: \"\",\n  player_note: \"\",\n  weight_kg: \"\",\n  height_cm: \"\",\n  note: \"\",\n  ign: \"\",\n  play_position: \"\",\n  photo: undefined as File | undefined,\n});\ntype Player = ReturnType<typeof blank>;\nfunction sex(e: EventInfo) {\n  if (e.gender === \"หญิง\" || e.gender === \"ชาย\") return e.gender;\n  const m = e.code.match(\n    /^GS3-(?:BB|FB|FS|VB|ST|TT|PT|ES)-[0-9US]+([MF])(?:-|$)/,\n  );\n  return m\n    ? m[1] === \"F\"\n      ? \"หญิง\"\n      : \"ชาย\"\n    : e.title.trim().match(/(หญิง|ชาย)$/)?.[1];\n}\nconst clean = (n: string) => n.trim().replace(/\\s+/g, \" \");\nconst used = (p: Player) =>\n  Object.values(p).some((v) => (typeof v === \"string\" ? v.trim() : v));\nfunction role(e: EventInfo, n: number) {\n  if (e.sport === \"AT\") return n <= (e.relay ? 4 : 1) ? \"ตัวจริง\" : \"ตัวสำรอง\";\n  if (e.sport === \"ES\")\n    return n === 1 ? \"หัวหน้าทีม\" : n <= 5 ? \"ตัวจริง\" : \"ตัวสำรอง\";\n  if (e.sport === \"PT\" && n > 3) return \"ตัวสำรอง\";\n  return n <= e.minimum ? \"จำเป็น\" : \"เพิ่มเติม\";\n}\nfunction Form({\n  ev,\n  sc,\n  en,\n  busy,\n  setBusy,\n  done,\n}: {\n  ev: EventInfo;\n  sc: School;\n  en?: Entry;\n  busy: boolean;\n  setBusy: (v: boolean) => void;\n  done: (id: string, msg: string) => Promise<void>;\n}) {\n  const count = en?.names.length || 0,\n    required = Math.max(1, ev.minimum - count),\n    max = ev.maximum - count;\n  const [rows, update] = useState<Player[]>(() =>\n      Array.from({ length: required }, blank),\n    ),\n    [err, error] = useState(\"\"),\n    [paste, setPaste] = useState(\"\");\n  const saving = useRef(false);\n  const sp = ev.sport,\n    shirt = [\"FB\", \"FS\", \"BB\", \"VB\", \"ST\"].includes(sp),\n    birth = [\"FB\", \"FS\", \"VB\", \"ST\", \"TT\"].includes(sp),\n    football = [\"FB\", \"FS\"].includes(sp);\n  const gender = sex(ev),\n    prefixes =\n      gender === \"หญิง\"\n        ? [\"เด็กหญิง\", \"นางสาว\"]\n        : gender === \"ชาย\"\n          ? [\"เด็กชาย\", \"นาย\"]\n          : [\"เด็กชาย\", \"เด็กหญิง\", \"นาย\", \"นางสาว\"];\n  const lo = sp === \"ST\" ? 1 : 0,\n    hi = sp === \"ST\" ? 36 : sp === \"VB\" ? 999 : 99;\n  const minYear = /-(FB|FS|VB|ST)-15[MF]$/.test(ev.code)\n    ? 2011\n    : ev.code === \"GS3-FB-13M\"\n      ? 2013\n      : 1900;\n  function set(i: number, patch: Partial<Player>) {\n    error(\"\");\n    update((old) =>\n      old.map((p, j) =>\n        i === j\n          ? {\n              ...p,\n              ...patch,\n            }\n          : p,\n      ),\n    );\n  }\n  const issues = rows.map((p, i) => {\n    if (i >= required && !used(p)) return \"\";\n    const name = clean(p.name),\n      k = nameKey(name);\n    if (!prefixes.includes(p.prefix)) return \"เลือกคำนำหน้า\";\n    if (\n      !/^[ก-๙A-Za-z]\\S* [ก-๙A-Za-z]/.test(name) ||\n      /^(เด็กชาย|เด็กหญิง|นางสาว|นาย )/.test(name) ||\n      /[|<>]/.test(name)\n    )\n      return \"กรอกชื่อและนามสกุลโดยไม่ต้องใส่คำนำหน้าซ้ำ\";\n    if (\n      en?.names.some((x) => nameKey(x) === k) ||\n      rows.some((r, j) => i !== j && nameKey(r.name) === k)\n    )\n      return \"ชื่อซ้ำ\";\n    if (shirt) {\n      if (\n        !/^(0|[1-9]\\d{0,2})$/.test(p.jersey_number) ||\n        +p.jersey_number < lo ||\n        +p.jersey_number > hi\n      )\n        return \"กรอกเบอร์เสื้อ \" + lo + \"–\" + hi;\n      if (\n        en?.shirts?.some((v) => v != null && +v === +p.jersey_number) ||\n        rows.some((r, j) => j !== i && r.jersey_number === p.jersey_number)\n      )\n        return \"เบอร์เสื้อซ้ำ\";\n    }\n    if (birth && (!p.birth_date || +p.birth_date.slice(0, 4) < minYear))\n      return (\n        \"เลือกวันเกิด\" + (minYear > 1900 ? \" ตั้งแต่ พ.ศ. \" + (minYear + 543) : \"\")\n      );\n    if (sp === \"FS\" && !p.grade_level) return \"เลือกชั้นเรียน\";\n    if (\n      p.student_code.trim() &&\n      rows.some(\n        (r, j) => j !== i && r.student_code.trim() === p.student_code.trim(),\n      )\n    )\n      return \"รหัสนักเรียนซ้ำ\";\n    if (\n      sp === \"VB\" &&\n      ![p.weight_kg, p.height_cm].every(\n        (v) => /^\\d{1,3}(\\.\\d{1,2})?$/.test(v) && +v > 0,\n      )\n    )\n      return \"ระบุน้ำหนักและส่วนสูง\";\n    if (\n      sp === \"ES\" &&\n      (!p.ign.trim() ||\n        rows.some(\n          (r, j) =>\n            j !== i &&\n            r.ign.trim().toLowerCase() === p.ign.trim().toLowerCase(),\n        ))\n    )\n      return \"ระบุชื่อในเกมที่ไม่ซ้ำ\";\n    return \"\";\n  });\n  const complete = rows.filter((p, i) => used(p) && !issues[i]).length;\n  function fill() {\n    const lines = paste.split(/\\r?\\n/).filter((s) => s.trim());\n    const next = rows.map((p) => ({ ...p }));\n    if (!lines.length) return;\n    for (const line of lines) {\n      const [a, num, ...more] = line.split(\"\\t\");\n      const m = a.trim().match(/^(เด็กหญิง|เด็กชาย|นางสาว|นาย)\\s*(.+)$/);\n      if (\n        !m ||\n        !prefixes.includes(m[1]) ||\n        more.length ||\n        (!shirt && num !== undefined)\n      ) {\n        error(\"ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง\");\n        return;\n      }\n      const row = next.find((p) => !used(p)) || blank();\n      if (!next.includes(row)) next.push(row);\n      row.prefix = m[1];\n      row.name = clean(m[2]);\n      row.jersey_number = num?.trim() || \"\";\n    }\n    if (next.length > max) {\n      error(\"รายชื่อเกินจำนวนที่เพิ่มได้\");\n      return;\n    }\n    update(next);\n    setPaste(\"\");\n    error(\"\");\n  }\n  async function save() {\n    if (saving.current || busy || issues.some(Boolean) || !complete) return;\n    saving.current = true;\n    setBusy(true);\n    error(\"\");\n    const picked = rows.filter(used);\n    const players = picked.map(({ photo, ...p }) => ({\n      ...p,\n      name: clean(p.name),\n      student_code: p.student_code.trim(),\n    }));\n    try {\n      if (\n        !(await sportsConfirm(\n          [\n            ev.title + \" · \" + ev.code,\n            sc.label,\n            ...players.map(\n              (p, i) =>\n                count +\n                i +\n                1 +\n                \". \" +\n                p.prefix +\n                p.name +\n                (shirt ? \" · เบอร์ \" + p.jersey_number : \"\") +\n                (picked[i].photo ? \" · มีรูป\" : \"\"),\n            ),\n            ...(picked.some(p=>p.photo)?[\"ตรวจสอบแล้วว่ารูปถ่ายตรงกับนักกีฬาแต่ละคน\"]:[]),\n            \"ยืนยันเพิ่ม \" +\n              players.length +\n              \" คน รวม \" +\n              (count + players.length) +\n              \" คน\",\n          ].join(\"\\n\"),\n        ))\n      )\n        return;\n      const { data, error: e } = await supabase.rpc(\"sports_official_add_911\", {\n        p_event: ev.id,\n        p_school: sc.id,\n        p_entry: en?.id || null,\n        p_count: count,\n        p_players: players,\n      });\n      if (e) throw e;\n      const failed: number[] = [];\n      for (const [i, p] of players.entries()) {\n        const photo = picked[i].photo;\n        if (!photo) continue;\n        try {\n          const path = await athletePhotoPath(data.entry, count + i, {\n            full_name: p.prefix + p.name,\n            student_code: p.student_code,\n          });\n          const upload = await supabase.storage\n            .from(ROV_PHOTO_BUCKET)\n            .upload(path, await encodeJpeg(photo), {\n              contentType: \"image/jpeg\",\n              cacheControl: \"0\",\n              upsert: false,\n            });\n          if (upload.error) throw upload.error;\n        } catch {\n          failed.push(count + i + 1);\n        }\n      }\n      await done(\n        data.entry,\n        \"บันทึกแล้ว \" +\n          data.added +\n          \" คน รวม \" +\n          data.total +\n          \" คน • \" +\n          sc.label +\n          (failed.length\n            ? \" • แนบรูปไม่สำเร็จลำดับ \" +\n              failed.join(\", \") +\n              \" โปรดแจ้งผู้ดูแล ไม่ต้องลงทะเบียนซ้ำ\"\n            : \"\"),\n      );\n    } catch (e) {\n      error(errorMessage(e));\n    } finally {\n      setBusy(false);\n      saving.current = false;\n    }\n  }\n  return (\n    <div className=\"space-y-4\">\n      <div className=\"rounded-xl bg-blue-50 p-4 text-sm text-blue-950\">\n        <div className=\"flex flex-wrap justify-between gap-2 font-bold\">\n          <span>\n            กรอกครบแล้ว {complete} คน · รวมเดิม {count + complete}/{ev.maximum} คน\n          </span>\n          <span>\n            จำนวนรวม{\" \"}\n            {ev.minimum === ev.maximum\n              ? ev.minimum\n              : ev.minimum + \"–\" + ev.maximum}{\" \"}\n            คน\n          </span>\n        </div>\n        <p className=\"mt-1\">\n          ช่องที่มี * ต้องกรอก\n          {ev.maximum > ev.minimum ? \" · เพิ่มรายชื่อถัดไปได้ตามจำนวนจริง\" : \"\"} ·\n          รูปถ่ายไม่บังคับ\n        </p>\n        <details className=\"mt-2\">\n          <summary className=\"cursor-pointer font-bold text-blue-800\">\n            วางรายชื่อจาก Excel\n          </summary>\n          <p>\n            หนึ่งคนต่อบรรทัด คอลัมน์แรกเป็นชื่อเต็มพร้อมคำนำหน้า\n            {shirt ? \" คอลัมน์ที่สองเป็นเบอร์เสื้อ (ถ้ามี)\" : \"\"} ระบบเติมเฉพาะช่องว่าง\n          </p>\n          <textarea\n            className={field}\n            aria-label=\"วางจาก Excel\"\n            value={paste}\n            onChange={(e) => setPaste(e.target.value)}\n          />\n          <button\n            type=\"button\"\n            className=\"mt-2 rounded-lg bg-blue-700 px-4 py-2 text-white\"\n            onClick={fill}\n          >\n            แยกลงช่องรายคน\n          </button>\n        </details>\n      </div>\n      {rows.map((p, i) => {\n        const n = count + i + 1;\n        const input = (\n          label: string,\n          k: Exclude<keyof Player, \"photo\">,\n          limit = 80,\n          numeric = false,\n        ) => (\n          <label className=\"block min-w-0 text-sm font-semibold\">\n            {label}\n            <input\n              className={field + \" mt-1 font-normal\"}\n              inputMode={numeric ? \"decimal\" : \"text\"}\n              maxLength={limit}\n              value={p[k]}\n              onChange={(e) => set(i, { [k]: e.target.value })}\n            />\n          </label>\n        );\n        return (\n          <div\n            key={i}\n            className=\"rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4\"\n          >\n            <div className=\"mb-3 flex flex-wrap items-center gap-2\">\n              <b>นักกีฬาคนที่ {n}</b>\n              <span className=\"rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-900\">\n                {role(ev, n)}\n              </span>\n              {!issues[i] && used(p) && (\n                <span className=\"text-sm font-bold text-emerald-800\">\n                  ✓ ครบแล้ว\n                </span>\n              )}\n              <button\n                type=\"button\"\n                className=\"ml-auto rounded-lg border bg-white px-3 py-1 text-sm font-bold text-red-800\"\n                onClick={() => {\n                  update((rs) =>\n                    i < required\n                      ? rs.map((x, j) => (i === j ? blank() : x))\n                      : rs.filter((_, j) => j !== i),\n                  );\n                  error(\"\");\n                }}\n              >\n                {i < required ? \"ล้างช่อง\" : \"นำออก\"}\n              </button>\n            </div>\n            <AthleteFields player={p} prefixes={prefixes} shirt={shirt} birth={birth} required={i<required||used(p)}\n              low={lo} high={hi} busy={busy} change={(k,v)=>set(i,{[k]:v})}/>\n            <div className=\"mt-3 grid gap-3 sm:grid-cols-2\">\n              {football && (\n                <label className=\"text-sm font-semibold\">\n                  ชั้นเรียน {sp === \"FS\" ? \"*\" : \"\"}\n                  <select\n                    className={field + \" mt-1\"}\n                    value={p.grade_level}\n                    onChange={(e) => set(i, { grade_level: e.target.value })}\n                  >\n                    <option value=\"\">เลือกชั้น</option>\n                    {[1, 2, 3, 4, 5, 6].map((n) => (\n                      <option key={n}>ม.{n}</option>\n                    ))}\n                  </select>\n                </label>\n              )}\n              {(football || sp === \"AT\") &&\n                input(\"รหัสนักเรียน (ถ้ามี)\", \"student_code\")}\n              {football && input(\"ตำแหน่ง (ถ้ามี)\", \"player_role\", 59)}\n              {football && input(\"หมายเหตุ (ถ้ามี)\", \"player_note\", 299)}\n              {sp === \"VB\" && (\n                <>\n                  {input(\"น้ำหนัก (กก.) *\", \"weight_kg\", 6, true)}\n                  {input(\"ส่วนสูง (ซม.) *\", \"height_cm\", 6, true)}\n                  {input(\"หมายเหตุ (ถ้ามี)\", \"note\", 200)}\n                </>\n              )}\n              {sp === \"ES\" && (\n                <>\n                  {input(\"ชื่อในเกม *\", \"ign\", 50)}\n                  {input(\"ตำแหน่งในเกม (ถ้ามี)\", \"play_position\", 50)}\n                </>\n              )}\n            </div>\n            <FootballPhotoPicker\n              label={\"รูปนักกีฬาคนที่ \" + n}\n              file={p.photo}\n              enabled={!busy}\n              onChange={(file) => set(i, { photo: file })}\n            />\n            {issues[i] && used(p) && (\n              <p className=\"mt-2 text-sm font-semibold text-red-800\">\n                {issues[i]}\n              </p>\n            )}\n          </div>\n        );\n      })}\n      {rows.length < max && (\n        <button\n          type=\"button\"\n          className=\"w-full rounded-xl border border-blue-600 bg-blue-50 p-3 font-bold text-blue-900\"\n          onClick={() => update((r) => [...r, blank()])}\n        >\n          + เพิ่มนักกีฬาคนที่ {count + rows.length + 1}\n        </button>\n      )}\n      {issues.some(Boolean) && (\n        <p className=\"text-sm text-slate-700\">\n          กรอกข้อมูลเพิ่มที่ลำดับ{\" \"}\n          {issues.flatMap((x, i) => (x ? [i + count + 1] : [])).join(\", \")}\n        </p>\n      )}\n      {err && (\n        <p role=\"alert\" className=\"text-red-800\">\n          {err}\n        </p>\n      )}\n      <button\n        type=\"button\"\n        disabled={busy || !complete || issues.some(Boolean)}\n        onClick={() => void save()}\n        className=\"w-full rounded-xl bg-blue-700 p-3 font-bold text-white disabled:opacity-40\"\n      >\n        ตรวจสอบและเพิ่ม {complete} คน\n      </button>\n      <p className=\"text-sm text-slate-600\">\n        ตรวจเอกสารหลังบันทึกใน{\" \"}\n        <Link\n          className=\"font-bold text-blue-800 underline\"\n          href=\"/group-sports/certificates\"\n        >\n          ระบบเกียรติบัตร\n        </Link>\n      </p>\n    </div>\n  );\n}\n\nconst JPG_MAX_BYTES = 3 * 1024 * 1024;\nasync function encodeJpeg(input: File): Promise<Blob> {\n  verifyPhotoFile(input);\n  const objectUrl = URL.createObjectURL(input);\n  try {\n    const img = new Image();\n    img.src = objectUrl;\n    await img.decode();\n    if (!img.naturalWidth || !img.naturalHeight)\n      throw new Error(\"ไม่สามารถอ่านรูปถ่ายนี้ได้\");\n    const maxWidth = 900;\n    const maxHeight = 1200;\n    const scale = Math.min(\n      1,\n      maxWidth / img.naturalWidth,\n      maxHeight / img.naturalHeight,\n    );\n    const canvas = document.createElement(\"canvas\");\n    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));\n    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));\n    const ctx = canvas.getContext(\"2d\");\n    if (!ctx) throw new Error(\"ไม่สามารถแปลงรูปภาพได้\");\n    ctx.fillStyle = \"white\";\n    ctx.fillRect(0, 0, canvas.width, canvas.height);\n    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);\n    const jpeg = await new Promise<Blob>((resolve, reject) =>\n      canvas.toBlob(\n        (result) =>\n          result\n            ? resolve(result)\n            : reject(new Error(\"ไม่สามารถสร้างภาพ JPEG ได้\")),\n        \"image/jpeg\",\n        0.86,\n      ),\n    );\n    if (jpeg.size > JPG_MAX_BYTES)\n      throw new Error(\"รูปหลังแปลงใหญ่เกิน 3 MB กรุณาลดขนาดรูป\");\n    return jpeg;\n  } catch (cause) {\n    if (cause instanceof Error && /ไม่สามารถ|ใหญ่เกิน/.test(cause.message))\n      throw cause;\n    throw new Error(\"ไม่สามารถเปิดรูปนี้ได้ กรุณาเลือกไฟล์ JPG, PNG หรือ WebP ที่สมบูรณ์\");\n  } finally {\n    URL.revokeObjectURL(objectUrl);\n  }\n}\n\ntype EventInfo = {\n  id: string;\n  code: string;\n  sport: string;\n  title: string;\n  minimum: number;\n  maximum: number;\n  relay: boolean;\n  gender: string | null;\n};\ntype Entry = {\n  id: string;\n  label: string;\n  status: string;\n  shirts?: (string | null)[];\n  names: string[];\n};\ntype School = { id: string; label: string; entries: Entry[] };\nconst field =\n  \"block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 focus:outline-blue-600\";\nconst box = \"rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6\";\nconst key = (s: string) => s.replace(/\\s/g, \"\").toLowerCase();\nconst nameKey = (s: string) =>\n  key(s.split(\"|\")[0]).replace(/^(เด็กชาย|เด็กหญิง|นางสาว|นาย)/, \"\");\nconst errorMessage = (e: unknown) =>\n  e &&\n  typeof e === \"object\" &&\n  \"message\" in e &&\n  /[ก-๙]/.test(String(e.message))\n    ? String(e.message)\n    : \"โหลดหรือบันทึกไม่สำเร็จ ตรวจการเชื่อมต่อและการติดตั้ง SQL 78 แล้วโหลดรายชื่อใหม่ก่อนลองอีกครั้ง\";\nfunction Picker({\n  title,\n  options,\n  id,\n  onPick,\n}: {\n  title: string;\n  options: { id: string; text: string }[];\n  id: string;\n  onPick: (v: string) => void;\n}) {\n  const [q, query] = useState(\"\"),\n    [open, show] = useState(false);\n  const selected = options.find((o) => o.id === id);\n  const visible = options.filter((o) => key(o.text).includes(key(q)));\n  return (\n    <div\n      className=\"relative\"\n      onBlur={(e) => {\n        if (!e.currentTarget.contains(e.relatedTarget)) {\n          show(false);\n          query(\"\");\n        }\n      }}\n    >\n      <label className=\"block font-bold\">\n        {title}\n        <input\n          className={field + \" mt-2 pr-10 font-normal\"}\n          value={open ? q : selected?.text || \"\"}\n          placeholder={\n            open && selected ? selected.text : \"พิมพ์ค้นหาหรือเลือกจากรายการ\"\n          }\n          onChange={(e) => {\n            query(e.target.value);\n            show(true);\n          }}\n          onFocus={() => show(true)}\n          onClick={() => show(true)}\n          onKeyDown={(e) => {\n            if (e.key === \"Escape\") {\n              show(false);\n              query(\"\");\n            }\n            if (e.key === \"ArrowDown\") {\n              e.preventDefault();\n              show(true);\n              e.currentTarget.parentElement?.parentElement\n                ?.querySelector<HTMLButtonElement>(\"[data-choice]\")\n                ?.focus();\n            }\n            if (e.key === \"Enter\" && open && visible.length === 1) {\n              onPick(visible[0].id);\n              show(false);\n              query(\"\");\n            }\n          }}\n        />\n      </label>\n      <button\n        type=\"button\"\n        style={{position:\"absolute\",top:\"2.3rem\",right:4}} className=\"px-3 py-2 text-blue-800\"\n        aria-label={\"เปิดหรือปิด\" + title}\n        aria-expanded={open}\n        onClick={() => {\n          query(\"\");\n          show(!open);\n        }}\n      >\n        ▾\n      </button>\n      {open && (\n        <div className=\"absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white p-1 shadow-lg\">\n          {!visible.length && <p className=\"p-3\">ไม่พบรายการ</p>}\n          {visible.map((o) => (\n            <button\n              type=\"button\"\n              data-choice\n              key={o.id}\n              className={\n                \"block w-full rounded-lg p-3 text-left hover:bg-blue-50 focus:bg-blue-100 \" +\n                (o.id === id ? \"bg-blue-50 font-bold\" : \"\")\n              }\n              onMouseDown={(e) => e.preventDefault()}\n              onClick={() => {\n                onPick(o.id);\n                show(false);\n                query(\"\");\n              }}\n            >\n              {o.text}\n            </button>\n          ))}\n        </div>\n      )}\n    </div>\n  );\n}\n\ntype Identity = { prefix:string; name:string; birth_date:string; jersey_number:string };\nexport function AthleteFields({player:p, prefixes, shirt=true, birth=true, required, low=0, high=99, busy, change}:{\n  player:Identity; prefixes:readonly string[]; shirt?:boolean; birth?:boolean; required:boolean;\n  low?:number; high?:number; busy:boolean; change:(key:keyof Identity,value:string)=>void\n}){\n  const control=\"mt-1 block w-full min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600\";\n  return <div className={\"grid gap-2 sm:grid-cols-2 \"+(birth&&shirt?\"lg:grid-cols-4\":shirt||birth?\"lg:grid-cols-[1fr_2fr_1fr]\":\"\")}>\n    <label className=\"text-xs font-bold\">คำนำหน้าชื่อ{required&&\" *\"}\n      <select required={required} disabled={busy} className={control} value={p.prefix} onChange={e=>change(\"prefix\",e.target.value)}>\n        <option value=\"\">เลือกคำนำหน้า</option>{prefixes.map(x=><option key={x} value={x}>{x}</option>)}\n      </select>\n    </label>\n    <label className=\"text-xs font-bold\">ชื่อ–สกุล{required&&\" *\"}\n      <input required={required} disabled={busy} className={control} value={p.name} onChange={e=>change(\"name\",e.target.value)} placeholder=\"ชื่อ–สกุล\"/>\n    </label>\n    {birth&&<div className=\"text-xs font-bold\">วันเดือนปีเกิด (พ.ศ.){required&&\" *\"}\n      <ThaiDatePicker required={required} className={control} value={p.birth_date} onChange={v=>change(\"birth_date\",v)} disabled={busy}/>\n    </div>}\n    {shirt&&<label className=\"text-xs font-bold\">เบอร์เสื้อ{required&&\" *\"} ({low}–{high})\n      <input type=\"number\" min={low} max={high} disabled={busy} required={required} className={control} value={p.jersey_number} onChange={e=>change(\"jersey_number\",e.target.value)}/>\n    </label>}\n  </div>\n}\n\n// Only the current event may use the official RPC. School permissions stay separate.\nexport default function Registration({sport, code, eventId, children, completed=false, officialExpected=false}:{\n  sport:string; code?:string; eventId?:string; completed?:boolean; officialExpected?:boolean; children:React.ReactNode\n}){\n  const [access, setAccess]=useState<{events:EventInfo[];failed?:boolean; guest?:boolean}|null>(null);\n  const [regular,setRegular]=useState(\"\");\n  const [attempt,retry]=useState(0);\n  const badge=\"GS 9.12.1 · \"+(code||sport);\n  const reload=()=>{setAccess(null);setRegular(\"\");retry(n=>n+1)};\n  const retryButton=<button type=\"button\" className=\"ml-2 underline\" onClick={reload}>ตรวจสิทธิ์อีกครั้ง</button>;\n  useEffect(()=>{\n    let active=true, revision=0;\n    let owner:string|null|undefined;\n    const {data:{subscription}}=supabase.auth.onAuthStateChange((action,session)=>{\n      const nextOwner=session?.user.id??null;\n      if(owner===nextOwner && action!==\"USER_UPDATED\")return;\n      owner=nextOwner;\n      const token=++revision;\n      setRegular(\"\");\n      setAccess(session?null:{events:[],guest:true});\n      if(!session)return;\n      setTimeout(async()=>{\n        if(!active||token!==revision)return;\n        try{\n          const {data,error}=await supabase.rpc(\"sports_official_roster_911\",{p_event:null});\n          if(error||!Array.isArray(data))throw error||new Error(\"Invalid roster\");\n          if(active&&token===revision)setAccess({events:data||[]});\n        }catch{\n          if(active&&token===revision)setAccess({events:[],failed:true});\n        }\n      },0);\n    });\n    return ()=>{active=false;subscription.unsubscribe()};\n  },[attempt]);\n  if(!access)return <p role=\"status\">{badge} · กำลังตรวจสอบสิทธิ์ลงทะเบียน…</p>;\n  const allowed=access.events.filter(e=>e.sport===sport&&(code===undefined||e.code===code)\n    &&(eventId===undefined||e.id===eventId)&&(sport===\"AT\"||!!code||!!eventId));\n  if(!allowed.length){\n    const message=access.failed?\"ตรวจสิทธิ์กรรมการไม่ได้ โปรดตรวจการเชื่อมต่อและ SQL 78\":\n      access.guest?\"ยังไม่พบการเข้าสู่ระบบ\":officialExpected?\"ไม่พบสิทธิ์ลงทะเบียนแทนโรงเรียนในรุ่นนี้ กรุณาตรวจการมอบหมายหรือสถานะรายการ\":\"ลงทะเบียนในสิทธิ์โรงเรียน\";\n    return <>\n      <div role=\"status\" className=\"mb-3 rounded-xl border bg-white p-3 text-sm text-slate-800\">{badge} · {message}{retryButton}</div>\n      {!officialExpected&&children}\n    </>;\n  }\n  const scope=allowed.map(e=>e.id).join(\",\");\n  const school=!completed&&regular===scope;\n  return <div className=\"space-y-3\">\n    <div className=\"rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-bold text-blue-950\">\n      <p className=\"mb-1 text-xs\">{badge}</p>\n      {completed?<p>กรรมการลงทะเบียนแทนโรงเรียน · เพิ่มรายชื่อนักกีฬาเท่านั้น</p>:\n        <label className=\"flex items-center gap-2\">\n          <input type=\"checkbox\" checked={!school} onChange={e=>setRegular(e.target.checked?\"\":scope)}/>\n          กรรมการลงทะเบียนแทนโรงเรียน\n        </label>}\n    </div>\n    {school?children:<Roster key={scope} events={allowed}/>}\n  </div>\n}\n\nfunction Roster({events}:{events:EventInfo[]}) {\n  const [schools,setSchools]=useState<School[]>([]);\n  const [event,setEvent]=useState(\"\"),\n    [school,setSchool]=useState(\"\"),[entry,setEntry]=useState(\"\");\n  const [busy,setBusy]=useState(false),[error,setError]=useState(\"\"),\n    [notice,setNotice]=useState(\"\"),[missing,onlyMissing]=useState(false);\n  const ev=events.find(x=>x.id===event),sc=schools.find(x=>x.id===school),\n    en=sc?.entries.find(x=>x.id===entry);\n  const count=en?.names.length||0;\n  const initial=events.length===1?events[0].id:\"\";\n  useEffect(()=>{\n    if(initial)void selectEvent(initial);\n  },[initial]);\n  function clear() {\n    setSchool(\"\");\n    setEntry(\"\");\n\n    setNotice(\"\");\n    setError(\"\");\n  }\n  function pickSchool(v: string, list = schools) {\n    const es = list.find((s) => s.id === v)?.entries;\n    clear();\n    setSchool(v);\n    setEntry(es?.length === 1 ? es[0].id : \"\");\n  }\n  async function getSchools(v: string) {\n    const { data, error } = await supabase.rpc(\"sports_official_roster_911\", {\n      p_event: v,\n    });\n    if (error) throw error;\n    return data as School[];\n  }\n  async function selectEvent(v: string) {\n    clear();\n    setEvent(v);\n    onlyMissing(false);\n    setSchools([]);\n    setBusy(true);\n    try {\n      setSchools(await getSchools(v));\n    } catch (e) {\n      setError(errorMessage(e));\n    } finally {\n      setBusy(false);\n    }\n  }\n  async function done(id: string, msg: string) {\n    onlyMissing(false);\n    setSchools([]);\n    setNotice(msg);\n    try {\n      const updated = await getSchools(event);\n      setSchools(updated);\n      setEntry(id);\n    } catch {\n      setError(\"บันทึกแล้ว แต่โหลดรายชื่อใหม่ไม่สำเร็จ กรุณารีเฟรชก่อนทำรายการต่อ\");\n    }\n  }\n  return (\n    <div className=\"space-y-4 text-slate-900\">\n      <p className=\"text-sm text-slate-600\">เพิ่มเฉพาะนักกีฬาที่เข้าแข่งขันจริง ผลการแข่งขัน อันดับ และเลขเกียรติบัตรเดิมคงเดิม</p>\n      <fieldset disabled={busy} className=\"min-w-0 space-y-4\">\n        {events.length>1&&<Picker title=\"รายการแข่งขันและรุ่น\" id={event}\n          options={events.map(e=>({id:e.id,text:e.title+\" · \"+e.code}))}\n          onPick={v=>void selectEvent(v)}/>}\n          {ev && (\n            <section className={box + \" space-y-4\"}>\n              <div className=\"flex flex-wrap justify-between gap-2\">\n                <b>\n                  {ev.title} · {ev.code}\n                </b>\n                <button\n                  type=\"button\"\n                  className=\"font-bold text-blue-700 underline\"\n                  onClick={() => void selectEvent(event)}\n                >\n                  โหลดรายชื่อใหม่\n                </button>\n              </div>\n              <label className=\"flex items-center gap-2\">\n                <input\n                  type=\"checkbox\"\n                  checked={missing}\n                  onChange={(e) => {\n                    onlyMissing(e.target.checked);\n                    clear();\n                  }}\n                />\n                เฉพาะโรงเรียนที่ยังไม่มีรายชื่อ (\n                {\n                  schools.filter((s) => !s.entries.some((a) => a.names.length))\n                    .length\n                }\n                )\n              </label>\n              <Picker\n                key={event + missing}\n                title=\"โรงเรียน\"\n                options={schools\n                  .filter(\n                    (s) => !missing || !s.entries.some((a) => a.names.length),\n                  )\n                  .map((s) => ({\n                    id: s.id,\n                    text:\n                      s.label +\n                      \" · \" +\n                      (s.entries.length\n                        ? s.entries.reduce((n, a) => n + a.names.length, 0) +\n                          \" คน\"\n                        : \"ยังไม่มีใบสมัคร\"),\n                  }))}\n                id={school}\n                onPick={(v) => pickSchool(v)}\n              />\n              {sc && sc.entries.length > 1 && (\n                <select\n                  aria-label=\"เลือกใบสมัคร\"\n                  className={field}\n                  value={entry}\n                  onChange={(e) => {\n                    setEntry(e.target.value);\n                  }}\n                >\n                  <option value=\"\">เลือกใบสมัครเดิม</option>\n                  {sc.entries.map((a, i) => (\n                    <option key={a.id} value={a.id}>\n                      {i + 1}. {a.label} · {a.names.join(\", \")}\n                    </option>\n                  ))}\n                </select>\n              )}\n              {en && (\n                <div className=\"rounded-xl bg-slate-50 p-4\">\n                  <b>รายชื่อเดิม {count} คน</b>\n                  <ol className=\"ml-5 list-decimal sm:columns-2\">\n                    {en.names.map((n, i) => (\n                      <li key={i}>\n                        {n}\n                        {en.shirts?.[i] != null\n                          ? \" · เบอร์ \" + en.shirts[i]\n                          : \"\"}\n                      </li>\n                    ))}\n                  </ol>\n                </div>\n              )}\n            </section>\n          )}\n          {notice && (\n            <p\n              role=\"status\"\n              className=\"rounded-xl bg-emerald-100 p-4 text-emerald-900\"\n            >\n              {notice}\n            </p>\n          )}\n          {sc && ev && (!sc.entries.length || en) && (\n            <section className={box + \" space-y-3\"}>\n              <div className=\"flex flex-wrap items-center justify-between gap-2\">\n                <h2 className=\"text-lg font-black\">\n                  {en ? \"เพิ่มชื่อในใบสมัครเดิม\" : \"สร้างใบรายชื่อใหม่\"}\n                </h2>\n                <b>\n                  เดิม {count} / {ev.maximum} คน\n                </b>\n              </div>\n              {en && ![\"submitted\", \"approved\"].includes(en.status) ? (\n                <p>สถานะใบสมัครนี้ยังเพิ่มชื่อไม่ได้</p>\n              ) : count >= ev.maximum ? (\n                <p>ครบจำนวนแล้ว</p>\n              ) : (\n                <Form\n                  key={event + school + entry + count}\n                  ev={ev}\n                  sc={sc}\n                  en={en}\n                  busy={busy}\n                  setBusy={setBusy}\n                  done={done}\n                />\n              )}\n            </section>\n          )}\n        </fieldset>\n        {busy && <p role=\"status\">กำลังดำเนินการ…</p>}\n        {error && (\n          <p role=\"alert\" className=\"rounded-xl bg-red-50 p-4 text-red-800\">\n            {error}\n          </p>\n        )}\n      </div>\n\n  );\n}\n"
 ],
 [
  "src/components/group-sports/TableTennisDashboard.tsx",
  "829616acf9943fb5f9f0c00111d959eb98a7b56151d3a683256c51ba5442f398",
  [
   [
    "0a68c9517eb8fd50fc443711f143b5cf642cad8a381a10b3052ba760173cc45b",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      68,
      69,
      " {tab==='registration'&&(event?<Registration sport=\"TT\" code={code}><TableTennisRegistration key={event.id} eventId={event.id} status={event.status} code={code}/></Registration>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>)}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/TakrawDashboard.tsx",
  "3ed7ec23f5f4344db6b0569c61942085af31020090a2af56e40817f156becb7c",
  [
   [
    "4b8c9768a5d0fcdf1e87555f000a82deb02a4a4f7397e0a6990385205fde42c3",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      173,
      174,
      " {tab==='registration'&&(event?<Registration sport=\"ST\" code={code}><TakrawRegistration key={event.id} eventId={event.id} status={event.status} code={code} teamNames={eventTeams.map(t=>t.school_name)}/></Registration>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>)}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/VolleyballDashboard.tsx",
  "34421d01d6f1ee6b13336c8cfb9964a99a6d58f52b1e14eff7022e2d56572c99",
  [
   [
    "5a5ffc39ef1069a081da16a1a9c994ac0700ab53569aa930ad60a426e84325d4",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      83,
      84,
      " {tab==='registration'&&(event?<Registration sport=\"VB\" code={code}><VolleyballRegistration key={event.id} eventId={event.id} status={event.status} code={code} teamNames={eventTeams.map(t=>t.school_name)}/></Registration>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>)}\n"
     ]
    ]
   ]
  ],
  null
 ]
];
const upgrades={
 "src/app/group-sports/esports/page.tsx": [
  "ff07a1762418e3ff83fc3f679b2c45f2cf2dfa4451a79f75e6800dc7ecc5ef43",
  [
   [
    921,
    922,
    "      {tab === \"registration\" && <Registration sport=\"ES\" eventId={currentEvent?.id} officialExpected={mainAdmin||admin}><SportRegistrationEmbed sport=\"esports\" title=\"E-Sport (RoV)\" /></Registration>}\n"
   ]
  ]
 ],
 "src/components/group-sports/AthleticsDashboard.tsx": [
  "e419980fe2bf79572f02a64234e5ba8a64e3f01c7d97b1f05e075156a471d7c1",
  [
   [
    300,
    302,
    " {tab==='registration'&& <Registration sport=\"AT\" officialExpected={admin}>{registrationView==='single'\n   ? <SportRegistrationEmbed sport=\"athletics\" title=\"กรีฑา\" savedReceipt={registrationReceipt} onDismissReceipt={()=>setRegistrationReceipt(null)} onOpenAthleticsSheet={()=>{setRegistrationReceipt(null);setRegistrationView('multi');}} />\n"
   ],
   [
    306,
    307,
    "     />}</Registration>}\n"
   ]
  ]
 ],
 "src/components/group-sports/BasketballDashboard.tsx": [
  "5327e3faff87564624621cf39b7f8e9f8f5cfbdf245d8aa5c79b02c25488c95f",
  [
   [
    324,
    325,
    "    {tab===\"registration\"&&<Registration sport=\"BB\" code={code} eventId={selectedEvent?.id} officialExpected={canScore}><section className={panel}>\n"
   ]
  ]
 ],
 "src/components/group-sports/BoxingDashboard.tsx": [
  "6b8faa8e46915fe44b3fdd7ba3c68faec0af22066cbfcc690d8c0f1f1bad6d7b",
  [
   [
    112,
    113,
    " {tab==='registration'&&<Registration sport=\"BX\" code={code} eventId={event?.id} officialExpected={canScore}><>\n"
   ]
  ]
 ],
 "src/components/group-sports/FootballDashboard.tsx": [
  "ff521e8c6912ee0a0818736d4c8207785ec7cecc4e3c2d99306c6b12b3dbf35e",
  [
   [
    370,
    371,
    "    {tab===\"registration\"&&<Registration sport=\"FB\" code={code} eventId={selectedEvent?.id} officialExpected={isAdmin||Boolean(selectedEvent&&refAccess?.eventId===selectedEvent.id&&refAccess.allowed)}><section className={panel}>\n"
   ]
  ]
 ],
 "src/components/group-sports/FutsalDashboard.tsx": [
  "fff0b719d529e44bf8fc457ee1ff4d33fa56572d702db51912adcee4934e9135",
  [
   [
    324,
    325,
    "    {tab===\"registration\"&&<Registration sport=\"FS\" code={code} eventId={selectedEvent?.id} officialExpected={canScore}><section className={panel}>\n"
   ]
  ]
 ],
 "src/components/group-sports/PetanqueDashboard.tsx": [
  "2d367d7f9ba8da3893d5441354042f2774d5bc0527f66e06c8985a90bd46a0de",
  [
   [
    61,
    62,
    " {tab==='registration'&&<Registration sport=\"PT\" code={code} eventId={event?.id} officialExpected={canScore}><SportRegistrationEmbed sport=\"petanque\" title=\"เปตอง\" /></Registration>}\n"
   ]
  ]
 ],
 "src/components/group-sports/Registration.tsx": [
  "38d9a2a2ade3ee6428e7a01b8cc8c2f212bd1bfbd08a4dbff4baf6aa9ee10e0d",
  [
   [
    33,
    34,
    "    /^GS3-(?:BB|FB|FS|VB|ST|TT|PT|ES|BX)-[0-9US]+([MF])(?:-|$)/,\n"
   ],
   [
    670,
    672,
    "export default function Registration({sport, code, eventId, children, officialExpected=false}:{\n  sport:string; code?:string; eventId?:string; officialExpected?:boolean; children:React.ReactNode\n"
   ],
   [
    674,
    675,
    "\n"
   ],
   [
    676,
    678,
    "  const badge=\"GS 9.13 · \"+(code||({AT:\"กรีฑา\",ES:\"อีสปอร์ต RoV\"} as Record<string,string>)[sport]||sport);\n  const reload=()=>{setAccess(null);retry(n=>n+1)};\n"
   ],
   [
    687,
    688,
    "      \n"
   ],
   [
    706,
    706,
    "  const unresolved=!code&&!eventId&&sport!==\"AT\";\n"
   ],
   [
    707,
    707,
    "    const otherAssignments=access.events.some(e=>e.sport===sport);\n    const blocked=officialExpected||access.failed||unresolved;\n"
   ],
   [
    708,
    709,
    "      unresolved?\"รอข้อมูลรุ่นการแข่งขัน กรุณาเลือกรุ่นหรือลองโหลดใหม่\":\n      access.guest?\"ยังไม่พบการเข้าสู่ระบบ\":officialExpected||otherAssignments?\"ไม่พบสิทธิ์ลงทะเบียนแทนโรงเรียนในรุ่นนี้ กรุณาตรวจการมอบหมายหรือสถานะรายการ\":\"ลงทะเบียนในสิทธิ์โรงเรียน\";\n"
   ],
   [
    711,
    712,
    "      {!blocked&&children}\n"
   ],
   [
    715,
    716,
    ""
   ],
   [
    719,
    724,
    "      <p>กรรมการลงทะเบียนแทนโรงเรียน · เพิ่มรายชื่อนักกีฬาเท่านั้น</p>\n"
   ],
   [
    725,
    726,
    "    <Roster key={scope} events={allowed}/>\n"
   ],
   [
    762,
    762,
    "  const latest=useRef(0);\n"
   ],
   [
    763,
    763,
    "    const version=++latest.current;\n"
   ],
   [
    769,
    770,
    "      const list=await getSchools(v);\n      if(version!==latest.current)return;\n      setSchools(list);\n      if(!list.length)setError(\"ไม่พบโรงเรียนที่มีสิทธิ์ในรุ่นนี้ กรุณาตรวจรายชื่อโรงเรียนและทีม\");\n"
   ],
   [
    771,
    772,
    "      if(version===latest.current)setError(errorMessage(e));\n"
   ],
   [
    773,
    774,
    "      if(version===latest.current)setBusy(false);\n"
   ],
   [
    800,
    800,
    "                  {ev.sport===\"AT\"&&<span className=\"block text-sm text-blue-900\">{ev.relay?\"ผลัด · ตัวจริง 4 คน\":\"บุคคล · ตัวจริง 1 คน\"} · สำรองได้ {Math.max(0,ev.maximum-(ev.relay?4:1))} คน</span>}\n"
   ]
  ]
 ],
 "src/components/group-sports/TableTennisDashboard.tsx": [
  "513f6bd088b364da94a5d4c342831d8c080b4dce559e80ded0848def8e6c240e",
  [
   [
    69,
    70,
    " {tab==='registration'&&<Registration sport=\"TT\" code={code} eventId={event?.id} officialExpected={canScore}>{event?<TableTennisRegistration key={event.id} eventId={event.id} status={event.status} code={code}/>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>}</Registration>}\n"
   ]
  ]
 ],
 "src/components/group-sports/TakrawDashboard.tsx": [
  "df51041e9bec0bbffff3de5862e315590480e1f62478958054859f34ec1d625f",
  [
   [
    174,
    175,
    " {tab==='registration'&&<Registration sport=\"ST\" code={code} eventId={event?.id} officialExpected={canScore}>{event?<TakrawRegistration key={event.id} eventId={event.id} status={event.status} code={code} teamNames={eventTeams.map(t=>t.school_name)}/>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>}</Registration>}\n"
   ]
  ]
 ],
 "src/components/group-sports/VolleyballDashboard.tsx": [
  "76100af3ba34cb963c46796c6fddc10f63c3277f150a8042ed8ca778627c6ba2",
  [
   [
    84,
    85,
    " {tab==='registration'&&<Registration sport=\"VB\" code={code} eventId={event?.id} officialExpected={canScore}>{event?<VolleyballRegistration key={event.id} eventId={event.id} status={event.status} code={code} teamNames={eventTeams.map(t=>t.school_name)}/>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>}</Registration>}\n"
   ]
  ]
 ]
};
const jobs=[],bad=[];
for(const [file,target,variants,full] of manifest){
 const exists=fs.existsSync(file),raw=exists?fs.readFileSync(file,'utf8'):'';
 const old=raw.replace(/\r\n/g,'\n');
 const [expected,edits]=upgrades[file]||[target,[]];
 if(exists&&hash(old)===expected)continue;
 const patch=(source,steps)=>{
   const lines=source.match(/[^\n]*\n|[^\n]+$/g)||[];
   for(const [i,j,text] of [...steps].reverse())lines.splice(i,j-i,text);
   return lines.join('');
 };
 let next=old;
 if(!exists||hash(old)!==target){
   const variant=variants.find(([v])=>v===hash(old));
   if(exists?!variant:!file.endsWith('/Registration.tsx')){bad.push(file);continue}
   next=variant?.[1]?patch(old,variant[1]):full;
 }
 if(!next||hash(next)!==target){bad.push(file);continue}
 next=patch(next,edits);
 if(hash(next)!==expected){bad.push(file);continue}
 jobs.push({file,raw,exists,next:raw.includes('\r\n')?next.replace(/\n/g,'\r\n'):next});
}
if(bad.length)throw Error('STOP: File missing or changed. No files written. '+bad.join(', '));
if(jobs.length){
 const base='.gs913-backups';
 fs.mkdirSync(base,{recursive:true});
 fs.writeFileSync(path.join(base,'.gitignore'),'*\n');
 const dir=path.join(base,String(Date.now()));
 for(const j of jobs){
   const dst=path.join(dir,j.file+'.bak');
   fs.mkdirSync(path.dirname(dst),{recursive:true});
   if(j.exists)fs.writeFileSync(dst,j.raw,{flag:'wx'});
 }
 const done=[];
 try{
   for(const j of jobs){
     if(j.exists?fs.readFileSync(j.file,'utf8')!==j.raw:fs.existsSync(j.file))throw Error('Changed during install: '+j.file);
     done.push(j);
     fs.writeFileSync(j.file,j.next);
   }
 }catch(err){
   for(const j of done.reverse())if(j.exists)fs.writeFileSync(j.file,j.raw);else fs.rmSync(j.file,{force:true});
   throw err;
 }
 console.log('Backup:',dir);
}
console.log('GS_913_READY',jobs.length,'files updated');
