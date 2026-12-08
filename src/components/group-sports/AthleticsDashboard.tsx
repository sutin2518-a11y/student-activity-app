'use client';
import { Fragment as InlineMatchFragment } from "react";
import { flushSync } from "react-dom";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SportRegistrationEmbed from '@/components/group-sports/SportRegistrationEmbed';
import AthleticsSchoolSheet from '@/components/group-sports/AthleticsSchoolSheet';
import type { AthleticsRegistrationReceipt } from '@/lib/group-sports/athletics-registration-receipt';
import AthleticsHeatPrint from '@/components/group-sports/AthleticsHeatPrint';
import AthleticsCheckpointPrint from '@/components/group-sports/AthleticsCheckpointPrint';
import AthleticsLaneImport from '@/components/group-sports/AthleticsLaneImport';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';
import {downloadAthletePhoto} from '@/lib/group-sports/rov-photos';
import {qrSvgDataUri} from '@/lib/group-sports/qr-svg';
import seed from '@/lib/group-sports/athletics-schedule.json';
import './athletics-print.css';
import {quickEligible,quickDefault,quickChanged,quickToggle,quickRows,type QuickDraft} from '@/lib/group-sports/athletics-quick-checkin';
type Session={id:string;event_id:string;code:string;label:string;no:string;day:string;report:string;start:string;round:string;kind:string;phase:string;state:string;status:string};
type Person={id:string;entry_id:string;school:string;coach:string|null;roster:{id:string;name:string;student_code:string|null;position:number|null}[];attendance:string;checked_at:string|null;heat:number|null;lane:number|null;received_at:string|null;result_status:string|null;mark:number|null;result_note:string;qualified:boolean;changed_at:string;current:boolean;registered_roster?:Person['roster'];can_replace?:boolean};
type Detail={admin:boolean;call:boolean;field:boolean;award:boolean;ready:boolean;state:string;published:boolean;people:Person[];eligible:{id:string;school:string;roster:Person['roster']}[];duties:{email:string;duty:string|null}[]};
type RegistrationCounts={main?:number;reserve?:number;registered:number;eligible:number;assigned:number;present:number;not_synced:number;phase:string;state:string};
type RegistrationGap={entry_id:string;school:string;roster_count:number;reason:string};
type Placement={rank:number;slot:number;entry_id:string};
type Award={status:string;placements:Placement[]};
type PublicResult={school:string;mark:number|null;status:string;rank:number|null};
type FieldAttempt={no:number;status:'empty'|'valid'|'foul'|'pass';mark:string};
const blankFieldAttempts=():FieldAttempt[]=>Array.from({length:6},(_,i)=>({no:i+1,status:'empty',mark:''}));
const hasAttemptEditor=(s?:Session)=>s?.kind==='field'&&!/กระโดดสูง|ค้ำถ่อ/.test(s.label||'');
const SLUG='phayao-secondary-group-sports-2569';
const panel='rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-5';
const btn='rounded-lg bg-[#0755ce] px-3 py-2 font-bold text-white hover:bg-blue-800 disabled:opacity-40';
const alt='rounded-lg border border-blue-200 bg-white px-3 py-2 font-bold text-blue-900 disabled:opacity-40';
const input='rounded-lg border border-slate-300 bg-white p-2 text-slate-900';
const states:Record<string,string>={waiting:'รอเรียก',open:'กำลังเรียกรายงานตัว',closed:'ส่งเข้าสนามแล้ว',finished:'จบการแข่งขัน',draft:'ฉบับร่าง',published:'เผยแพร่แล้ว',postponed:'เลื่อน',cancelled:'ยกเลิก',pending:'รอรายงานตัว',present:'รายงานตัวแล้ว',absent:'ไม่มารายงานตัว'};
const errorText=(e:unknown)=>e&&typeof e==='object'&&'message' in e?String(e.message):String(e);
const tm=(v:string|null)=>v?.slice(0,5)||'–';
const date=(v:string)=>new Date(v+'T12:00:00+07:00').toLocaleDateString('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'});
function names(p:{roster:Person['roster']}){return p.roster.map(x=>x.name).join(' / ');}
function otherAthletes(p:Person){return (p.registered_roster||[]).filter(a=>!p.roster.some(x=>x.id===a.id));}
function athleteRole(a:Person['roster'][number],relay=false){return (relay?(a.position??0)>4:a.position===2)?'ตัวสำรอง':'ตัวจริง';}
function RosterPhotos({person}:{person:Person}){
 const [photos,setPhotos]=useState<Record<string,string>>({});
 const rosterKey=JSON.stringify(person.roster);
 useEffect(()=>{let alive=true;const urls:string[]=[];setPhotos({});const players=JSON.parse(rosterKey) as Person['roster'];void Promise.all(players.map(async(a,i)=>{const url=await downloadAthletePhoto(person.entry_id,(a.position??i+1)-1,{full_name:a.name,student_code:a.student_code}).catch(()=>null);if(url){if(alive)urls.push(url);else URL.revokeObjectURL(url);}return [a.id,url] as const;})).then(rows=>{if(alive)setPhotos(Object.fromEntries(rows.filter(([,url])=>!!url)) as Record<string,string>);});return()=>{alive=false;urls.forEach(url=>URL.revokeObjectURL(url));};},[person.entry_id,rosterKey]);
 return <div className="ath-photos">{person.roster.map(a=><div key={a.id}>{photos[a.id]?<img src={photos[a.id]} alt={`รูป ${a.name}`}/>:<span>ไม่มีรูป / กำลังโหลด</span>}<small>{a.name}</small></div>)}</div>;
}
export default function AthleticsDashboard(){
  const router = useRouter();
 const [sessions,setSessions]=useState<Session[]>([]),[comp,setComp]=useState(''),[chosen,setChosen]=useState(''),[day,setDay]=useState('all'),[kind,setKind]=useState('all'),[tab,setTab]=useState('schedule');
 const [registrationView,setRegistrationView]=useState<'single'|'multi'>('single');
 const [registrationReceipt,setRegistrationReceipt]=useState<AthleticsRegistrationReceipt|null>(null);
 const registrationDirtyRef=useRef(false);
  const confirmRegistrationLeave=async (): Promise<boolean> => registrationView!=='multi' || !registrationDirtyRef.current || await sportsConfirm('ยังไม่ได้บันทึกใบสมัครกรีฑาที่กำลังกรอกอยู่\n\nหากเปลี่ยนหน้า ระบบจะล้างข้อมูลฉบับร่าง (ข้อมูลที่บันทึกแล้วไม่เปลี่ยนแปลง)\n\nยืนยันออกโดยไม่บันทึกหรือไม่?');
 const [registrationCounts,setRegistrationCounts]=useState<RegistrationCounts|null>(null);
 const [registrationGaps,setRegistrationGaps]=useState<RegistrationGap[]>([]);
 const [details,setDetails]=useState<Detail|null>(null),[results,setResults]=useState<PublicResult[]>([]),[award,setAward]=useState<Award|null>(null),[selected,setSelected]=useState<string[]>([]),[query,setQuery]=useState(''),[edit,setEdit]=useState<Person|null>(null),[mode,setMode]=useState('attendance'),[printKind,setPrintKind]=useState('checkpoint4');
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[signed,setSigned]=useState(false),[admin,setAdmin]=useState(false);
 const [quick,setQuick]=useState<Record<string,QuickDraft>>({});
 // v33.59.4h.2: direct call-room printing uses a separate read-only snapshot.
 const [directPrint,setDirectPrint]=useState<{session:Session;people:Person[];finalized:boolean;checkinOnly:boolean;draft:boolean}|null>(null);
 const directPrintLock=useRef(false);
 useEffect(()=>{setDirectPrint(null);},[chosen,tab]);
 useEffect(()=>{const clear=()=>setDirectPrint(null);window.addEventListener('afterprint',clear);return()=>window.removeEventListener('afterprint',clear);},[]);
 // v33.59.4a callroom identity correction
 const [correctionAthlete,setCorrectionAthlete]=useState<Person['roster'][number]|null>(null);
 const [alternative,setAlternative]=useState<{entry_id:string;names:string[]}|null>(null);
 const [timeEditing,setTimeEditing]=useState(false);

 const quickLock=useRef(false);
 const [fieldAttempts,setFieldAttempts]=useState<FieldAttempt[]>(blankFieldAttempts);
 const request=useRef(0);const session=sessions.find(s=>s.id===chosen);const people=details?.people||[];
 const fieldPlan=session?.kind==='field';
 const canOfficialEdit=!!details&&(details.call||details.field||details.admin)&&!details.published&&['call','field'].includes(tab);
 const canIdentityEdit=(p:Person)=>canOfficialEdit&&['waiting','open'].includes(details!.state)&&p.current&&p.attendance==='pending'&&!p.checked_at&&!p.received_at&&!p.result_status&&p.mark==null&&!p.qualified;
 const canNameEdit=(p:Person)=>canIdentityEdit(p)||(canOfficialEdit&&!!details?.field&&details.state==='closed'&&p.current&&p.attendance==='present'&&!!p.checked_at&&!p.received_at&&!p.result_status&&p.mark==null&&!p.qualified);
 const canSlotEdit=(p:Person)=>canOfficialEdit&&['waiting','open','closed'].includes(details!.state)&&p.current&&!p.received_at&&!p.result_status&&p.mark==null&&!p.qualified;
 const canAddReserve=(p:Person)=>canIdentityEdit(p)&&((p.registered_roster??p.roster).length<(session?.kind==='relay'?6:2))&&!(session?.phase==='final'&&sessions.some(q=>q.event_id===session.event_id&&q.phase==='qualifying'));
 useEffect(()=>{setTimeEditing(false);setAlternative(null);},[chosen,tab]);

 const planLabel=fieldPlan?'กลุ่ม / ลำดับแข่งขัน':'ฮีต / ลู่วิ่ง';
 const canCancelOpen=!!details?.admin&&details.state==='open'&&!details.published&&people.every(p=>p.attendance==='pending'&&!p.checked_at&&!p.received_at&&!p.result_status&&p.mark==null&&!p.qualified);
 const wrong109=!!session&&session.no==='109'&&(session.kind!=='field'||session.phase!=='final'||session.round!=='ชิงชนะเลิศ');
 const loadBase=useCallback(async()=>{const c=await supabase.from('sports_competitions').select('id').eq('slug',SLUG).single();if(c.error)throw c.error;setComp(c.data.id);const a=await supabase.auth.getUser();setSigned(!!a.data.user);const [r,ad]=await Promise.all([supabase.rpc('sports_ath_public',{p_comp:c.data.id}),a.data.user?supabase.rpc('sports_stage3_admin',{p_comp:c.data.id}):Promise.resolve({data:false,error:null})]);if(r.error)throw r.error;setAdmin(ad.data===true&&!ad.error);setSessions((r.data||[]) as Session[]);},[]);
 const loadDetail=useCallback(async()=>{
   const n=++request.current;
   if(!chosen || !['call','field','print'].includes(tab)){setDetails(null);setResults([]);setAward(null);setRegistrationCounts(null);setRegistrationGaps([]);return;}
   const [first,p]=await Promise.all([
     signed?supabase.rpc('sports_ath_private',{p_session:chosen}):Promise.resolve({data:null,error:null}),
     supabase.rpc('sports_ath_public_results',{p_session:chosen})
   ]);
   if(n!==request.current)return;
   let data=first.error?null:first.data as Detail|null;
   // No admin approval: a call-room or field referee visiting the session adds only
   // NEW school submissions. Existing attendance, heats, results and awards are untouched.
   if(data && (data.call||data.field) && ['call','field','print'].includes(tab)
      && !(session?.no==='109'&&(session.phase!=='final'||session.kind!=='field'||session.round!=='ชิงชนะเลิศ'))){
     const synced=await supabase.rpc('sports_ath_sync_registered_v1',{p_session:chosen});
     if(n!==request.current)return;
     if(synced.error){setError(`ไม่สามารถซิงก์รายชื่อกรีฑา: ${synced.error.message}`);}
     else {
       const refreshed=await supabase.rpc('sports_ath_private',{p_session:chosen});
       if(n!==request.current)return;
       if(!refreshed.error)data=refreshed.data as Detail;
     }
   }
   if(data&&(data.admin||data.call||data.field)){
     const [counts,gaps]=await Promise.all([
       supabase.rpc('sports_ath_registered_counts_v1',{p_session:chosen}),
       supabase.rpc('sports_ath_registration_gaps_v1',{p_session:chosen})
     ]);
     if(n!==request.current)return;
     setRegistrationCounts(counts.error?null:counts.data as RegistrationCounts);
     setRegistrationGaps(gaps.error?[]:Array.isArray(gaps.data)?gaps.data as RegistrationGap[]:[]);
   }else {setRegistrationCounts(null);setRegistrationGaps([]);}
   setDetails(data);
   setResults(p.error?[]:(p.data||[]) as PublicResult[]);
   setAward(null);
   if(data&&(data.field||data.award)&&session?.phase==='final'){
     const a=await supabase.rpc('sports_ath_awards',{p_event:session.event_id});
     if(n===request.current&&!a.error)setAward(a.data as Award);
   }
 },[chosen,signed,session?.event_id,session?.phase,tab]);
 useEffect(()=>{const requested=new URLSearchParams(window.location.search).get('tab');if(requested==='registration'||requested==='school-sheet'){setTab('registration');setRegistrationView(requested==='school-sheet'?'multi':'single');}void loadBase().catch(e=>setError(errorText(e)+' · ตรวจสอบ SQL 047')).finally(()=>setLoading(false));},[loadBase]);
 useEffect(()=>{setDetails(null);setAward(null);setResults([]);setRegistrationCounts(null);setRegistrationGaps([]);setSelected([]);setQuick({});setEdit(null);void loadDetail().catch(e=>setError(errorText(e)));return()=>{request.current++;};},[loadDetail]);
 useEffect(()=>{if(!sessions.length)return;const code=new URLSearchParams(window.location.search).get('code');setChosen(old=>old&&sessions.some(x=>x.id===old)?old:sessions.find(x=>x.code===code)?.id||sessions[0].id);},[sessions]);
 // v33.59.1: registration and documents do not need the field/call-room poll.
 const automaticInFlight=useRef(false);
 const lastAthleticsTab=useRef(tab);
 useEffect(()=>{const previous=lastAthleticsTab.current;lastAthleticsTab.current=tab;if(busy||edit||tab==='registration'||tab==='rules')return;let active=true;
   const refresh=async()=>{if(!active||document.hidden||automaticInFlight.current)return;automaticInFlight.current=true;try{await loadBase();if(active)await loadDetail();}catch(e){if(active)setError(errorText(e));}finally{automaticInFlight.current=false;}};
   if(['registration','rules'].includes(previous))void refresh();
   const t=window.setInterval(()=>void refresh(),15000);
   const visible=()=>{if(!document.hidden)void refresh();};document.addEventListener('visibilitychange',visible);
   return()=>{active=false;window.clearInterval(t);document.removeEventListener('visibilitychange',visible);};
 },[busy,edit,tab,loadBase,loadDetail]);
 async function mutate(fn:()=>PromiseLike<{error:unknown}>,message:string){if(busy)return;setBusy(true);setError('');setNotice('');try{const r=await fn();if(r.error)throw r.error;setEdit(null);await loadBase();await loadDetail();setNotice(message);}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 function action(a:string,p:Record<string,unknown>={},expected:string|null=null){if(!chosen)return;
   if(wrong109){setError('รายการ 109 ต้องเป็นรอบชิงชนะเลิศ กรุณาตรวจ SQL ของฐานข้อมูลก่อนดำเนินการ');return;}void mutate(()=>supabase.rpc('sports_ath_action',{p_session:chosen,p_action:a,p_payload:p,p_expected:expected}),'บันทึกสำเร็จ');}
 function change(s:Session,t='call'){setChosen(s.id);setTab(t);setQuery('');setError('');setNotice('');}
 async function openResultEditor(person:Person){
   if(wrong109){setError('รายการ 109 ต้องเป็นรอบชิงชนะเลิศ กรุณาตรวจฐานข้อมูลก่อนบันทึกผล');return;}
   if(!hasAttemptEditor(session)){setEdit(person);setMode('result');return;}
   if(busy)return;
   setBusy(true);setError('');
   try{
     const r=await supabase.rpc('sports_ath_read_field_attempts_v1',{p_person:person.id});
     if(r.error)throw r.error;
     const next=blankFieldAttempts();
     for(const row of (Array.isArray(r.data)?r.data:[]) as {no:number;status:string;mark:number|null}[]){
       const i=Number(row.no)-1;
       if(i>=0&&i<6&&(row.status==='valid'||row.status==='foul'||row.status==='pass'))
         next[i]={no:i+1,status:row.status,mark:row.mark==null?'':String(row.mark)};
     }
     // Older entries may have a best-only result; do not guess the individual attempts.
     if(next.every(x=>x.status==='empty')&&person.result_status==='OK'&&person.mark!=null)
       setNotice('มีสถิติเดิมที่บันทึกแบบระยะดีที่สุด กรุณาตรวจใบสนามก่อนกรอกผลรายครั้ง ไม่ใช่เติมย้อนหลังโดยเดา');
     setFieldAttempts(next);setEdit(person);setMode('result');
   }catch(e){setError(errorText(e)+' · ตรวจสอบว่า SQL 081 ติดตั้งแล้ว');}
   finally{setBusy(false);}
 }
 function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(!edit||!session||!chosen||wrong109)return;
   const f=new FormData(e.currentTarget);
   if(mode==='correct'){
     if(!correctionAthlete||!canNameEdit(edit)||busy)return;
     const fullName=String(f.get('correct_name')||'').trim(), studentCode=String(f.get('correct_code')||'').trim(), reason=String(f.get('correct_reason')||'').trim();
     if(!fullName||!reason){setError('กรอกชื่อและเหตุผลให้ครบ');return;}
     void (async()=>{if(await sportsConfirm('ยืนยันแก้ข้อมูลของนักกีฬารายการนี้จากเอกสารจริง? การแก้ไม่ถือเป็นการรายงานตัว และไม่เปลี่ยนลู่วิ่งหรือผลการแข่งขัน')){
       setQuick({});
       await mutate(()=>supabase.rpc('sports_ath_callroom_correct_identity_594a',{p_session:chosen,p_person:edit.id,p_athlete:correctionAthlete.id,p_expected:edit.changed_at,p_name:fullName,p_student_code:studentCode||null,p_reason:reason}),'แก้ไขข้อมูลแล้ว กรุณาตรวจรายงานตัวใหม่');
     }})();return;
   }
   if(mode==='slot'||mode==='alternative'||mode==='reserve'){
     if(busy||!(mode==='slot'?canSlotEdit(edit):canIdentityEdit(edit)))return;
     const reason=String(f.get('official_reason')||'').trim();if(!reason){setError('กรุณาระบุเหตุผล');return;}
     const p=edit;const next=mode;const alternate=alternative;
     const heat=Number(f.get('official_heat')),lane=Number(f.get('official_lane'));
     const name=String(f.get('official_name')||'').trim(),code=String(f.get('official_code')||'').trim();
     if(next==='slot'&&(!Number.isInteger(heat)||!Number.isInteger(lane)||heat<1||lane<1||lane>(fieldPlan?99:8))){setError('ตรวจกลุ่มและลู่');return;}
     if(next==='alternative'&&!alternate)return;
     if(next==='reserve'&&(!canAddReserve(p)||!name)){setError('กรอกชื่อจากใบสมัครจริง และตรวจจำนวนสำรอง');return;}
     void (async()=>{if(!await sportsConfirm(next==='alternative'?'ยืนยันตรวจใบสมัครทั้งสองชุดแล้ว และเลือกใช้ชุดอื่นแทน? ไม่ลบรายชื่อเดิม':next==='reserve'?'ยืนยันว่าตรวจเอกสารและคุณสมบัติตัวสำรองแล้ว?':'ยืนยันแก้ตำแหน่งตามที่กรรมการรับรอง?'))return;
       setQuick({});
       if(next==='slot'){
         const other=people.find(q=>q.id!==p.id&&q.heat===heat&&q.lane===lane);
         if(other&&(!canSlotEdit(other)||p.heat==null||p.lane==null)){setError('ตำแหน่งนี้มีผู้แข่งขันที่ไม่สามารถสลับได้');return;}
         if(other&&!await sportsConfirm(`ตำแหน่งนี้เป็นของ ${other.school} (${names(other)}) ยืนยันสลับตำแหน่งทั้งสองคนหรือไม่?`))return;
         await mutate(()=>supabase.rpc('sports_ath_official_slot_594e',{p_session:chosen,p_person:p.id,p_expected:p.changed_at,p_heat:heat,p_lane:lane,p_reason:reason,p_swap:!!other,p_other_expected:other?.changed_at??null}),'แก้ไขตำแหน่งแล้ว');
       }
       else if(next==='alternative'&&alternate)await mutate(()=>supabase.rpc('sports_ath_official_switch_594e',{p_session:chosen,p_person:p.id,p_expected:p.changed_at,p_alternative:alternate.entry_id,p_reason:reason}),'เปลี่ยนใบสมัครที่ใช้แล้ว');
       else if(next==='reserve')await mutate(()=>supabase.rpc('sports_ath_official_reserve_594e',{p_session:chosen,p_person:p.id,p_expected:p.changed_at,p_name:name,p_student_code:code||null,p_reason:reason}),'เพิ่มตัวสำรองแล้ว');
     })();return;
   }
   if(mode==='attendance'){
     const status=String(f.get('status'));
     const singleChoice=session.kind!=='relay'&&edit.can_replace&&edit.registered_roster?.length===2;
     const selected=String(f.get('competitor_id')||'');
     const relayChoice=session.kind==='relay'&&edit.can_replace&&(edit.registered_roster?.length??0)>4;
     const relayIds=f.getAll('relay_member').map(String);
     if(relayChoice&&status==='present'&&(relayIds.length!==4||new Set(relayIds).size!==4)){setError('เลือกผู้ลงวิ่งจริง 4 คนไม่ซ้ำกัน');return;}
     const changed=status==='present'&&(singleChoice?selected!==edit.roster[0]?.id:relayChoice?relayIds.some(id=>!edit.roster.some(a=>a.id===id)):false);
     const reason=String(f.get('replacement_reason')||'').trim();
     if(singleChoice&&status==='present'&&!selected){setError('กรุณาตรวจตัวบุคคลและเลือกผู้แข่งขันจริง 1 คน');return;}
     if(changed&&!reason){setError('กรุณาระบุเหตุผลที่เปลี่ยนตัว');return;}
     if(status==='present'&&(edit.heat==null||edit.lane==null)){setError(`ยังไม่มี${planLabel}จากครูกรีฑา กรุณาติดต่อผู้ดูแลให้นำเข้า Excel ก่อนยืนยันรายงานตัว`);return;}
     const payload={id:edit.id,status,heat:edit.heat,lane:edit.lane,
       verified:singleChoice?(status==='present'?[selected]:[]):relayChoice?(status==='present'?relayIds:[]):f.getAll('verified').map(String),
       ...(relayChoice&&status==='present'?{relay_ids:relayIds,replacement_reason:reason}:{}),
       ...(singleChoice&&status==='present'?{competitor_id:selected,replacement_reason:reason}:{})};
     if(changed){void (async()=>{if(await sportsConfirm('ยืนยันเปลี่ยนผู้ลงแข่งขันจริงภายในใบสมัครเดิม? ระบบจะเก็บเหตุผลและประวัติการเปลี่ยนตัว'))action('attendance',payload,edit.changed_at);})();}
     else action('attendance',payload,edit.changed_at);
   }else if(hasAttemptEditor(session)){
     const rows=fieldAttempts.filter(x=>x.status!=='empty');
     if(!rows.length){setError('กรุณาบันทึกผลอย่างน้อยหนึ่งครั้ง');return;}
     if(rows.some(x=>x.status==='valid'&&(!x.mark.trim()||!(Number(x.mark)>0)))){
       setError('ครั้งที่วัดได้ ต้องกรอกระยะมากกว่า 0');return;
     }
     void mutate(()=>supabase.rpc('sports_ath_save_field_attempts_v1',{
       p_session:chosen,p_person:edit.id,p_expected:edit.changed_at,
       p_attempts:rows.map(x=>({no:x.no,status:x.status,mark:x.status==='valid'?Number(x.mark):null})),
       p_note:String(f.get('note')||'')
     }),'บันทึกผลรายครั้งและสรุประยะดีที่สุดสำเร็จ');
   }else action('result',{id:edit.id,status:String(f.get('status')),mark:f.get('mark')?String(f.get('mark')):null,note:String(f.get('note')||'')},edit.changed_at);
 }
 const visible=sessions.filter(s=>(day==='all'||s.day===day)&&(kind==='all'||s.kind===kind));
 const filtered=people.filter(p=>`${p.id} ${p.id.slice(0,8)} ${p.school} ${names(p)} ${otherAthletes(p).map(a=>a.name).join(' ')}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>(a.heat??Infinity)-(b.heat??Infinity)||(a.lane??Infinity)-(b.lane??Infinity)||a.school.localeCompare(b.school,'th'));
 const quickOpen=tab==='call'&&!!details?.call&&details.state==='open'&&!details.published&&!wrong109;
 const quickCount=Object.keys(quick).length;
 const quickCandidates=filtered.filter(quickEligible);
 const missingPlan=people.filter(p=>p.current&&p.attendance==='pending'&&!quickEligible(p)).length;
 function setQuickMember(p:Person,id:string,on:boolean){
   setQuick(old=>{const next={...old};const d=quickToggle(p,old[p.id],id,on,session?.kind==='relay');if(d)next[p.id]=d;else delete next[p.id];return next;});
 }
 function selectQuickAll(){setQuick(old=>{const next={...old};for(const p of quickCandidates)if(!next[p.id])next[p.id]=quickDefault(p);return next;});}
 async function saveQuick(close:boolean){
   if(quickLock.current||busy||edit||!quickOpen||!session||!chosen)return;
   if(close&&query.trim()){setError('ล้างคำค้นก่อนปิดรายงานตัว เพื่อให้ตรวจสอบผู้ที่ยังไม่มาได้ครบ');return;}
   quickLock.current=true;setBusy(true);setError('');setNotice('');
   try{
     const rows=quickRows(people,quick,session.kind==='relay',close);
     if(!close&&!rows.length)return;
     const absent=rows.filter(x=>x.status==='absent');const presentRows=rows.length-absent.length;
     const absentNames=absent.map(x=>{const p=people.find(y=>y.id===x.id);return p?`${p.school} · ${names(p)}`:x.id;});
     const message=close?`ปิดรายงานตัว / ส่งสนาม?\nบันทึกผู้ที่เลือกว่ามา ${presentRows} รายการ\nผู้ที่ยังรอและไม่ได้เลือก ${absent.length} รายการ จะถูกบันทึกว่าไม่มา (DNS เมื่อส่งสนาม)\n${absentNames.join('\n')}\nยืนยันเฉพาะเมื่อเรียกครบและตรวจสอบผู้ไม่มาแล้ว`: `ยืนยันว่าได้ตรวจตัวบุคคลและเอกสารของผู้ที่เลือกครบแล้ว ${presentRows} รายการ?`;
     if(!await sportsConfirm(message))return;
     const r=await supabase.rpc('sports_ath_checkin_batch_v1',{p_session:chosen,p_rows:rows,p_close:close});if(r.error)throw r.error;
     setQuick({});setEdit(null);setNotice(close?'บันทึกและส่งสนามสำเร็จ':`บันทึกรายงานตัวสำเร็จ ${presentRows} รายการ`);
     try{await loadBase();await loadDetail();}catch(e){setError('บันทึกสำเร็จแล้ว แต่โหลดข้อมูลล่าสุดไม่ได้: '+errorText(e));}
   }catch(e){setError(errorText(e));}finally{quickLock.current=false;setBusy(false);}
 }
 const printed=filtered.filter(p=>selected.includes(p.id)&&p.current);
 const roundSent=details?.state==='closed'||details?.state==='finished';
 const canDirectPrint=tab==='call'&&!!details&&(details.call||details.admin)&&!!session&&!wrong109;
 const canDraftPrint=canDirectPrint&&admin&&details?.admin===true;
 async function printFromCall(checkinOnly:boolean,draft=false){
   if(!canDirectPrint||!session||!comp||busy||edit||timeEditing||directPrintLock.current)return;
   if(draft&&!canDraftPrint){setError('เฉพาะแม่แอดมินเท่านั้นที่ดูตัวอย่างเอกสาร 4 จุดได้');return;}
   if(!draft&&!checkinOnly&&!roundSent){setError('กรุณาปิดรายงานตัว / ส่งสนามก่อนพิมพ์เอกสาร 4 จุด');return;}
   directPrintLock.current=true;setBusy(true);setError('');setDirectPrint(null);
   try{
     // Do not call sync/prepare/checkin or use unsaved quick selections here.
     // Fetch the official persisted round and fresh schedule for all schools, not the search filter.
     const [r,schedule,counts]=await Promise.all([
       supabase.rpc('sports_ath_private',{p_session:session.id}),
       supabase.rpc('sports_ath_public',{p_comp:comp}),
       supabase.rpc('sports_ath_registered_counts_v1',{p_session:session.id})
     ]);
     if(r.error)throw r.error;if(schedule.error)throw schedule.error;if(counts.error)throw counts.error;
     const fresh=r.data as Detail|null;
     const meta=(schedule.data as Session[]|null)?.find(x=>x.id===session.id);
     if(!fresh||!(fresh.call||fresh.admin)||!meta)throw new Error('ไม่พบรายการหรือไม่มีสิทธิ์พิมพ์รายชื่อ');
     // Fresh server-side role flag is required for the admin-only draft.
     if(draft&&fresh.admin!==true)throw new Error('เฉพาะแม่แอดมินเท่านั้นที่ดูตัวอย่างเอกสาร 4 จุดได้');
     if(!fresh.ready||!Array.isArray(fresh.people))throw new Error('ยังไม่มีบัญชีรายงานตัว กรุณาโหลดล่าสุด / ซิงก์รายชื่อก่อนพิมพ์');
     const finalized=fresh.state==='closed'||fresh.state==='finished';
     if(!draft&&!checkinOnly&&!finalized)throw new Error('รอบนี้ยังไม่ปิดรายงานตัว / ส่งสนาม กรุณาโหลดล่าสุดก่อนพิมพ์');
     const rows=fresh.people.filter(p=>p.current);
     if(!rows.length)throw new Error('ไม่พบรายชื่อที่พร้อมพิมพ์');
     if(rows.length!==fresh.people.length)throw new Error('พบข้อมูลใบสมัครเปลี่ยนแปลง กรุณาตรวจสอบรายชื่อและโหลดล่าสุดก่อนพิมพ์');
     if(!draft&&!checkinOnly&&rows.some(p=>p.attendance==='pending'))throw new Error('ยังมีผู้รอรายงานตัว กรุณาตรวจสอบก่อนพิมพ์ชุดส่งสนาม');
     const summary=counts.data as RegistrationCounts|null;
     if(!finalized&&Number(summary?.not_synced??0)>0)throw new Error('ยังมีใบสมัครที่ไม่ได้ซิงก์ กรุณากดซิงก์รายชื่อเพิ่มเติมก่อนพิมพ์');
     // Commit the print region to the DOM before opening the browser print dialog.
     flushSync(()=>setDirectPrint({session:meta,people:rows,finalized,checkinOnly,draft}));
     window.print();
   }catch(e){setDirectPrint(null);setError(errorText(e));}
   finally{directPrintLock.current=false;setBusy(false);}
 }
 const present=people.filter(p=>p.attendance==='present').length;
 const tabs=[['schedule','โปรแกรม / ผล'],['registration','ลงทะเบียนนักกีฬา'],['call','รายงานตัว'],['field','กรรมการสนาม'],['print','พิมพ์ใบรายงานตัว'],['board','จอเรียกรายงานตัว'],['rules','ระเบียบ / เอกสาร']];
 return <main className="athletics-root min-h-screen bg-[#eaf5ed] text-[#07123d]">
 <div className="ath-screen"><header className="border-b-4 border-cyan-400 bg-gradient-to-r from-[#07123d] via-[#0755ce] to-[#078de9] p-6 text-white"><Link href="/group-sports" onClick={e=>{if(registrationView!=='multi'||!registrationDirtyRef.current)return;e.preventDefault();void (async()=>{if(!(await confirmRegistrationLeave()))return;registrationDirtyRef.current=false;router.push('/group-sports');})();}} className="text-sm font-bold underline">← กลับหน้ากีฬากลุ่ม</Link><p className="mt-3 text-xs font-black tracking-widest">PHAYAO GAMES 2026 · ATHLETICS</p><h1 className="text-3xl font-black">ระบบจัดการแข่งขันกรีฑา</h1><p className="mt-2">9–11 ธันวาคม 2569 · สนามกีฬาโรงเรียนเชียงคำวิทยาคม</p></header>
 <div className="mx-auto max-w-7xl space-y-4 p-4">
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['ช่วงแข่งขัน',seed.length],['รายการไม่ซ้ำ',new Set(seed.map(s=>s.code)).size],['รอบคัดเลือก',seed.filter(s=>s.round==='คัดเลือก').length],['รอบชิง',seed.filter(s=>s.round==='ชิงชนะเลิศ').length]].map(([k,v],i)=><div key={k} className={panel}><b className={`mr-2 inline-block rounded-xl px-3 py-2 text-xl text-white ${['bg-blue-700','bg-emerald-700','bg-violet-700','bg-orange-700'][i]}`}>{v}</b><b>{k}</b></div>)}</div>
 <div className="flex flex-wrap gap-2">{tabs.map(([t,n])=><button key={t} className={tab===t?btn:alt} disabled={busy} onClick={async ()=>{if(!(await confirmRegistrationLeave()))return;registrationDirtyRef.current=false;setTab(t);if(t==='registration')setRegistrationView('single');setRegistrationReceipt(null);setEdit(null);setQuery('');}}>{n}</button>)}<button className={alt} disabled={busy} onClick={()=>void loadBase().then(loadDetail).catch(e=>setError(errorText(e)))}>โหลดล่าสุด</button>{admin&&<button className={alt} disabled={busy} onClick={async()=>{if(await confirmRegistrationLeave())router.push("/group-sports/officials?sport=AT");}}>ศูนย์มอบหมายกรรมการ ↗</button>}{admin&&<button className={alt} disabled={busy} onClick={async()=>{if(await confirmRegistrationLeave())router.push('/group-sports/athletics/coaches');}}>แก้ไขครูผู้ควบคุม ↗</button>}</div>
 {error&&<p role="alert" className="rounded-xl bg-red-100 p-3 text-red-900">{error}</p>}{notice&&<p className="rounded-xl bg-emerald-100 p-3 text-emerald-900">{notice}</p>}{loading&&<p>กำลังโหลด...</p>}
 {tab==='registration'&& (registrationView==='single'
   ? <SportRegistrationEmbed sport="athletics" title="กรีฑา" savedReceipt={registrationReceipt} onDismissReceipt={()=>setRegistrationReceipt(null)} onOpenAthleticsSheet={()=>{setRegistrationReceipt(null);setRegistrationView('multi');}} />
   : <AthleticsSchoolSheet
       onUnsavedChange={value=>{registrationDirtyRef.current=value;}}
       onOpenStandardRegistration={()=>{registrationDirtyRef.current=false;setRegistrationView('single');}}
       onSavedAndOpenRelay={receipt=>{registrationDirtyRef.current=false;setRegistrationReceipt(receipt);setRegistrationView('single');}}
     />)}
  {tab==='schedule'&&<section className={panel}><div className="flex flex-wrap gap-2"><label>วัน <select className={input} value={day} onChange={e=>setDay(e.target.value)}><option value="all">ทุกวัน</option>{['2026-12-09','2026-12-10','2026-12-11'].map(d=><option key={d} value={d}>{date(d)}</option>)}</select></label><label>ประเภท <select className={input} value={kind} onChange={e=>setKind(e.target.value)}><option value="all">ทั้งหมด</option><option value="track">ลู่</option><option value="field">ลาน</option><option value="relay">ผลัด</option></select></label>{admin&&<button className={btn} disabled={busy||!visible.some(s=>s.status==='draft')} onClick={async ()=>{if((await sportsConfirm('ยืนยันตรวจสอบโปรแกรมที่เลือกแล้ว?')))void mutate(()=>supabase.rpc('sports_stage3_publish',{p_comp:comp,p_ids:visible.filter(s=>s.status==='draft').map(s=>s.id)}),'เผยแพร่โปรแกรมแล้ว');}}>เผยแพร่ฉบับร่างที่กรอง</button>}</div><p className="mt-3 text-sm text-slate-600">รายการ 109 แก้ไขเป็นรอบชิงชนะเลิศตามผู้จัด · แสดงตามสิทธิ์ของผู้ใช้</p><div className="overflow-x-auto"><table className="mt-3 w-full text-left text-sm"><thead className="bg-blue-50"><tr>{['เลข','วัน','รายการ','รายงานตัว','แข่งขัน','รอบ','สถานะ','จัดการ'].map(n=><th className="p-2" key={n}>{n}</th>)}</tr></thead><tbody>{visible.map(s=><tr key={s.id} className="border-b"><td className="p-2 font-bold">{s.no}</td><td>{date(s.day)}</td><td>{s.label}</td><td>{tm(s.report)}</td><td>{tm(s.start)}</td><td>{s.round}</td><td>{states[s.status]} · {states[s.state]}</td><td><div className="flex flex-wrap gap-1"><button className={alt} disabled={busy} onClick={()=>change(s,'call')}>รายงานตัว</button><button className={alt} disabled={busy} onClick={()=>change(s,'field')}>ดูผล</button></div></td></tr>)}</tbody></table></div>{!visible.length&&<p className="p-4">ยังไม่มีโปรแกรมที่มองเห็นได้</p>}</section>}
 {tab==='board'&&<section className="rounded-2xl bg-[#07123d] p-5 text-white"><h2 className="text-center text-3xl font-black">ประกาศเรียกรายงานตัวนักกรีฑา</h2><p className="text-center">อัปเดตทุก 15 วินาที · กรุณาติดต่อจุดรายงานตัว</p>{sessions.filter(s=>s.state==='open'&&s.status==='published').map(s=><div key={s.id} className="mt-3 rounded-xl bg-emerald-700 p-5"><b>กำลังเรียกรายงานตัว · {s.no} · {date(s.day)} {tm(s.report)}</b><h3 className="text-2xl font-black">{s.label} · {s.round}</h3></div>)}{!sessions.some(s=>s.state==='open'&&s.status==='published')&&<p className="p-10 text-center">ยังไม่มีรายการกำลังเรียกรายงานตัว</p>}</section>}
 {tab==='rules'&&<section className={panel}><h2 className="text-xl font-black">เอกสารการแข่งขัน</h2><a className="mt-3 inline-block font-bold text-blue-700 underline" href="/docs/athletics/schedule-2569.pdf" target="_blank" rel="noreferrer">โปรแกรมการแข่งขันฉบับแก้ไข 24 พ.ย. 2569 (PDF)</a><p className="mt-3">หมายเหตุ: รายการ 109 ใน PDF ต้นฉบับได้รับการแก้เป็นรอบชิงชนะเลิศในระบบแล้วตามผู้จัด เอกสารนี้เป็นโปรแกรม ไม่ได้ระบุเกณฑ์ผ่านรอบ จำนวนลู่ จำนวนครั้งการวัดระยะ หรือการตัดสินสถิติเท่ากัน ให้กรรมการยึดกติกาที่ผู้จัดยืนยัน</p><Link className="mt-3 block text-blue-700 underline" href="/group-sports?section=registration&sport=athletics">ลงทะเบียนจากระบบกลาง</Link></section>}
 {['call','field','print'].includes(tab)&&<section className={panel}><label className="block font-bold">เลือกรายการ / รอบ <select className={`${input} mt-2 w-full`} disabled={busy} value={chosen} onChange={e=>{setChosen(e.target.value);setQuery('');}}><option value="">เลือกรายการ</option>{sessions.map(s=><option key={s.id} value={s.id}>{s.no} · {s.label} · {s.round} · {date(s.day)} {tm(s.report)}</option>)}</select></label>{session&&<div className="mt-3 rounded-lg bg-blue-50 p-3"><b>{session.label} · {session.round}</b><p className="text-sm">{date(session.day)} · รายงานตัว {tm(session.report)} · แข่ง {tm(session.start)} · {states[session.state]}</p></div>}
 {!details&&<p className="mt-3 text-slate-600">เข้าสู่ระบบด้วยบัญชีโรงเรียนหรือกรรมการที่ได้รับมอบหมายเพื่อดูรายชื่อและพิมพ์เอกสาร <Link href="/login" className="text-blue-700 underline">เข้าสู่ระบบ</Link></p>}
 {wrong109&&<p role="alert" className="my-2 rounded-lg bg-amber-50 p-3 font-bold text-red-800">รายการ 109 ในฐานข้อมูลยังไม่ตรงกับโปรแกรมแก้ไข: ต้องเป็นรอบชิงชนะเลิศ · โปรดตรวจ SQL รายการ 109 ก่อนใช้งาน</p>}
 {tab==='field'&&results.length>0&&<div className="mt-3"><h3 className="font-bold">ผลที่เผยแพร่</h3>{results.map((r,i)=><p key={i}>{r.rank||'–'} · {r.school} · {r.mark??r.status}</p>)}</div>}
 {details&&session&&<>
 {session&&canOfficialEdit&&['108','201','210','223','233'].includes(String(session.no))&&<div className="my-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><b>รายการที่ผู้จัดอนุมัติให้ดำเนินการก่อนตรวจยืนยันหน้างาน</b><p>ตรวจรายชื่อ เวลา และตำแหน่งจากเอกสารจริงก่อนรับเข้าสนาม โดยเฉพาะ 223 ใช้ลู่ชั่วคราว ไม่ใช่ลู่ที่ยืนยันจากสูจิบัตร</p></div>}
 {session&&canOfficialEdit&&details.state==='waiting'&&<div className="my-3 rounded-xl border p-3"><button type="button" className={alt} disabled={busy} onClick={()=>setTimeEditing(v=>!v)}>{timeEditing?'ยกเลิก':'แก้เวลารายงานตัว / แข่งขัน'}</button>{timeEditing&&<form className="mt-3 space-y-2" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);const report=String(f.get('report')||''),start=String(f.get('start')||''),reason=String(f.get('reason')||'').trim();const target=session;if(!reason||!report||!start||report>start){setError('ตรวจเวลาและเหตุผล');return;}void (async()=>{if(await sportsConfirm('ยืนยันเปลี่ยนเวลาแข่งขันที่เผยแพร่?')){await mutate(()=>supabase.rpc('sports_ath_official_time_594e',{p_session:target.id,p_old_report:target.report||null,p_old_start:target.start||null,p_report:report,p_start:start,p_reason:reason}),'แก้เวลาแล้ว');setTimeEditing(false);}})();}}><label className="block">รายงานตัว <input className={input} name="report" type="time" required defaultValue={session.report?.slice(0,5)}/></label><label className="block">แข่งขัน <input className={input} name="start" type="time" required defaultValue={session.start?.slice(0,5)}/></label><label className="block">เหตุผล <input name="reason" className={input+' w-full'} required maxLength={500}/></label><button className={btn} disabled={busy}>บันทึกเวลา</button></form>}</div>}
 {tab==='call'&&session&&details.admin&&<AthleticsLaneImport key={session.id} session={{...session,state:details.state}} people={people} canManage={details.admin} onImported={loadDetail}/>}

 {<>
   {registrationCounts&&<div className="my-3 space-y-2">
     <div className="grid grid-cols-3 gap-2">
       {([['สมัครแล้ว',registrationCounts.registered],['จัดเข้ารอบแล้ว',registrationCounts.assigned],['รายงานตัวแล้ว',registrationCounts.present]] as [string,number][]).map(([label,count],i)=><div key={label} className="rounded-xl border border-blue-200 bg-blue-50 p-3"><b className={`text-xl ${i===2?'text-emerald-700':'text-blue-800'}`}>{count}</b><p className="text-xs font-semibold">{label}</p></div>)}
     </div>
     {session.kind!=='relay'&&registrationCounts.main!==undefined&&<div className="grid grid-cols-2 gap-2"><div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3"><b className="text-xl text-emerald-800">{registrationCounts.main}</b><p className="text-xs font-bold">นักกีฬาตัวจริง (ทั้งรายการ)</p></div><div className="rounded-lg border border-amber-200 bg-amber-50 p-3"><b className="text-xl text-amber-800">{registrationCounts.reserve??0}</b><p className="text-xs font-bold">นักกีฬาตัวสำรอง (ไม่นับเป็นผู้แข่งขันเพิ่ม)</p></div></div>}
     {registrationCounts.eligible>registrationCounts.assigned&&<div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
       <b>ใบสมัครยังไม่เข้ารอบ {registrationCounts.eligible-registrationCounts.assigned} ใบสมัคร</b>
       {registrationGaps.length>0?<ul className="mt-2 list-disc pl-5">{registrationGaps.map(g=><li key={g.entry_id}>{g.school} · {g.reason}{g.roster_count===0?' (ไม่มีนักกีฬาที่อ่านได้)':''}</li>)}</ul>:<p className="mt-1 text-xs">ตรวจรายชื่อและกดซิงก์เพิ่มเติมหากยังเปิดรับรายงานตัวได้ ไม่ใช่การตัดสิทธิ์จากยอดสมัคร</p>}
     </div>}
     {session.phase==='final'&&session.kind!=='field'&&<p className="text-xs text-slate-500">รอบชิง: จำนวนผู้สมัครคือยอดทั้งรายการ ส่วนผู้เข้าสู่รอบนี้ต้องผ่านเงื่อนไขจากรอบคัดเลือกก่อน หากรายการนั้นมีรอบคัดเลือก</p>}
     {session.kind==='field'&&<p className="text-xs font-semibold text-emerald-800">กีฬาลาน: รายการนี้แข่งขันรอบชิงชนะเลิศโดยตรงตามโปรแกรมที่ยืนยัน (ไม่มีรอบคัดเลือก)</p>}
   </div>}
   <div className="my-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{[['รายชื่อ',people.length],['รายงานตัวแล้ว',present],['รอรายงานตัว',people.filter(p=>p.attendance==='pending').length],['ไม่มา',people.filter(p=>p.attendance==='absent').length]].map(([k,v],i)=><div key={k} className="rounded-xl border p-3"><b className={`text-2xl ${['text-blue-700','text-emerald-700','text-violet-700','text-red-700'][i]}`}>{v}</b><p>{k}</p></div>)}</div>
 {tab==='call'&&(details.call||details.admin)&&<div className="my-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">
     <span className="flex-1 font-medium text-emerald-900">รายชื่อจากใบสมัครโรงเรียนเข้าสู่จุดรายงานตัวโดยไม่ต้องรออนุมัติ · ตรวจคุณสมบัติจริงที่สนาม</span>
     <button type="button" className={alt} disabled={busy||!['waiting','open'].includes(details.state)} onClick={()=>void (async()=>{setBusy(true);setError('');try{
       const result=await supabase.rpc('sports_ath_sync_registered_v1',{p_session:chosen});
       if(result.error)throw result.error;
       await loadDetail();
       setNotice(`ซิงก์รายชื่อเพิ่มเติมเรียบร้อย · เพิ่มใหม่ ${Number((result.data as {added?:number}|null)?.added||0)} ใบสมัคร`);
     }catch(e){setError(errorText(e));}finally{setBusy(false);}})()}>↻ ซิงก์รายชื่อเพิ่มเติม</button>
   </div>}
 {tab==='call'&&details.call&&<><div className="my-3 flex flex-wrap gap-2"><button className={btn} disabled={busy||!details.ready||details.state!=='waiting'} onClick={async()=>{if(await sportsConfirm('ยืนยันเปิดเรียกรายงานตัวรายการนี้? สถานะจะแสดงบนกระดานประกาศสาธารณะด้วย'))action('open');}}>เปิดเรียกรายงานตัว</button>{details.admin&&details.state==='open'&&<button className="rounded-lg bg-amber-600 px-3 py-2 font-bold text-white hover:bg-amber-700 disabled:opacity-40" disabled={busy||!canCancelOpen} onClick={async()=>{if(await sportsConfirm('ยกเลิกการเปิดรายงานตัวและกลับไปรอเรียก? ไม่ลบใบสมัครหรือแผนจัดลู่/กลุ่ม/ลำดับ และทำได้เมื่อยังไม่มีการบันทึกรายงานตัวเท่านั้น'))action('cancel_open');}}>↶ ยกเลิกการเปิดรายงานตัว</button>}<button className={btn} disabled={busy||!!edit||!quickOpen} onClick={()=>void saveQuick(true)}>ปิดรายงานตัว / ส่งสนาม</button></div>{details.admin&&details.state==='open'&&!canCancelOpen&&<p className="my-2 text-sm text-amber-800">ไม่สามารถยกเลิกการเปิดรายงานตัวได้ เนื่องจากมีข้อมูลรายงานตัวหรือผลการแข่งขันแล้ว</p>}<p className="my-2 text-sm text-indigo-900">จัด{planLabel}แล้ว {people.filter(p=>p.heat!=null&&p.lane!=null).length}/{people.length} · ใช้แผนที่จัดไว้เป็นหลัก กรรมการแก้ตำแหน่งได้เมื่อจำเป็นโดยระบุเหตุผล การเปลี่ยนตัวสำรองและการไม่มาจะไม่เปลี่ยนแผนเดิม</p></>}
 {canDirectPrint&&<div className="my-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
   <div className="flex flex-wrap gap-2">
     <button type="button" className="rounded-lg bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-40" disabled={busy||!!edit||timeEditing||!details?.ready} onClick={()=>void printFromCall(true)}>พิมพ์ใบรับรายงานตัว</button>
     {canDraftPrint&&<button type="button" className="rounded-lg bg-violet-700 px-4 py-2 font-bold text-white hover:bg-violet-800 disabled:opacity-40" disabled={busy||!!edit||timeEditing||!details?.ready} onClick={()=>void printFromCall(false,true)}>ดูตัวอย่างเอกสาร 4 จุด</button>}
     <button type="button" className={btn} disabled={busy||!!edit||timeEditing||!roundSent||!details?.ready} onClick={()=>void printFromCall(false)}>พิมพ์เอกสาร 4 จุด</button>
   </div>
   <p className="mt-2 text-xs text-emerald-950">ใบรับรายงานตัว: ตัวจริง + ตัวสำรอง · เอกสาร 4 จุด: เปิดใช้หลังปิดรายงานตัว / ส่งสนาม · พิมพ์ทุกโรงเรียนในรายการนี้ ไม่จำกัดตามคำค้น</p>
   {canDraftPrint&&<p className="mt-1 text-xs font-bold text-violet-900">เฉพาะแม่แอดมิน: ดูตัวอย่าง 4 จุดก่อนส่งสนามได้ · ฉบับร่างไม่ใช่เอกสารส่งแข่งขัน · ใช้ข้อมูลที่บันทึกแล้วเท่านั้น</p>}
   {quickCount>0&&<p className="mt-1 text-xs font-bold text-amber-900">รายการที่ติ๊กไว้แต่ยังไม่ได้บันทึก จะไม่ถูกนำไปใช้เป็นรายชื่อส่งสนาม</p>}
   {!roundSent&&<p className="mt-1 text-xs text-blue-900">เมื่อปิดรายงานตัวแล้ว ปุ่มพิมพ์เอกสาร 4 จุดจะใช้งานได้</p>}
 </div>}
 {tab==='print'&&<div className="my-3 flex flex-wrap gap-2"><button className={alt} onClick={()=>setSelected(filtered.filter(p=>p.current).map(p=>p.id))}>เลือกทั้งหมดที่แสดง</button><button className={alt} onClick={()=>setSelected([])}>ล้างการเลือก</button><label>รูปแบบ <select className={input} value={printKind} onChange={e=>setPrintKind(e.target.value)}><option value="checkpoint4">แบบ 4 จุด (ก่อนส่งสนามพิมพ์เฉพาะจุดรายงานตัว)</option><option value="slips">ใบรายงานตัว 2 ใบ/A4 แนวนอน</option><option value="list">บัญชีรายชื่อกรรมการ</option><option value="heat">ใบรายตัวแข่งขันรายฮีต / ใบบันทึกผล</option></select></label><button className={btn} disabled={busy||!printed.length} onClick={()=>window.print()}>พิมพ์ / บันทึก PDF ({printed.length})</button></div>}
 {tab==='print'&&printKind==='checkpoint4'&&<p className="my-2 rounded-lg bg-blue-50 p-3 text-sm">{details.state==='closed'||details.state==='finished'?'พร้อมพิมพ์ 4 จุด · จุด 2–4 ใช้รายชื่อผู้รายงานตัวและลงแข่งจริง':'ก่อนปิดรายงานตัว พิมพ์เฉพาะจุดที่ 1 (ตัวจริงและสำรอง) · เมื่อส่งสนามแล้วกลับมาพิมพ์ชุด 4 จุดอีกครั้ง'} · เลือกทั้งหมดที่แสดงเพื่อพิมพ์ครบทุกโรงเรียนในรายการ</p>}
 {quickOpen&&<div className="my-3 space-y-2 rounded-xl border border-blue-200 bg-blue-50 p-3"><h3 className="font-black text-blue-950">รายงานตัวแบบรวดเร็ว</h3><p className="text-sm">ตรวจตัวบุคคลจริงก่อนติ๊กหน้าชื่อ · เลือกทั้งหมดจะเลือกผู้ลงแข่งขันปัจจุบันของรายการที่แสดงและมีแผนแล้วเท่านั้น · ไม่เลือกตัวสำรองเพิ่มอัตโนมัติ</p><div className="flex flex-wrap gap-2"><button className={alt} disabled={busy||!!edit||!quickCandidates.length} onClick={selectQuickAll}>เลือกตัวจริงทั้งหมดที่แสดง ({quickCandidates.length})</button><button className={alt} disabled={busy||!!edit||!quickCount} onClick={()=>setQuick({})}>ล้างที่เลือก</button><button className="rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white disabled:opacity-40" disabled={busy||!!edit||!quickCount} onClick={()=>void saveQuick(false)}>บันทึกผู้ที่เลือก ({quickCount} รายการ)</button></div><p className="text-xs text-blue-900">เลือกไว้ {quickCount} รายการ (รวมที่ซ่อนด้วยคำค้น) · ยังไม่บันทึกจนกดยืนยัน · เปลี่ยนรายการ/แท็บจะล้างที่เลือก · หากเลือกสำรองแทนต้องระบุเหตุผล</p>{missingPlan>0&&<p className="rounded-lg bg-amber-50 p-2 text-sm font-bold text-amber-900">{missingPlan} รายการยังไม่มีแผนจัดกลุ่ม/ลำดับ หรือฮีต/ลู่วิ่ง กรุณานำเข้าแผนครูกรีฑาก่อน หรือยืนยันกรณีไม่มาจากหน้าตรวจรายงานตัวโดยเฉพาะ</p>}</div>}
 <input className={`${input} mb-3 w-full`} placeholder="ค้นชื่อ โรงเรียน หรือรหัสใบรายงานตัว" value={query} onChange={e=>setQuery(e.target.value)}/>
 <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-blue-50"><tr>{[...(tab==='print'?['เลือก']:[]),'นักกีฬา / โรงเรียน','รายงานตัว',planLabel,'เข้าสนาม','ผล','ดำเนินการ'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{filtered.map(p=><InlineMatchFragment key={p.id}><tr key={p.id} className="border-b align-top"><>{tab==='print'&&<td className="p-2"><input type="checkbox" checked={selected.includes(p.id)} disabled={!p.current} onChange={e=>setSelected(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/></td>}</><td className="p-2">{quickOpen&&quickEligible(p)?<div className="space-y-1">{(p.can_replace?p.registered_roster??p.roster:p.roster).map(a=><label key={a.id} className="flex min-h-8 items-center gap-2 rounded-md px-1 hover:bg-blue-50"><input type="checkbox" className="h-5 w-5 shrink-0 accent-blue-700" disabled={busy||!!edit||!!quick[p.id]&&(quick[p.id].expected!==p.changed_at||(session.kind==='relay'&&quick[p.id].ids.length>=4&&!quick[p.id].ids.includes(a.id)))} checked={!!quick[p.id]?.ids.includes(a.id)} onChange={e=>setQuickMember(p,a.id,e.target.checked)}/><span className={p.roster.some(x=>x.id===a.id)?'font-bold':'text-amber-800'}>{a.name} · {athleteRole(a,session.kind==='relay')}{p.roster.some(x=>x.id===a.id)?' (ผู้แข่งขันปัจจุบัน)':''}</span></label>)}{quick[p.id]&&quick[p.id].expected!==p.changed_at&&<p className="text-xs font-bold text-red-800">ข้อมูลเปลี่ยน กรุณาล้างที่เลือกและตรวจสอบใหม่</p>}{quick[p.id]&&quick[p.id].ids.length===(session.kind==='relay'?4:1)&&quickChanged(p,quick[p.id])&&<label className="block text-xs font-bold text-amber-900">เหตุผลเปลี่ยนตัว<input className={`${input} mt-1 w-full`} maxLength={500} disabled={busy||!!edit} value={quick[p.id].reason} onChange={e=>{const reason=e.target.value;setQuick(old=>old[p.id]?{...old,[p.id]:{...old[p.id],reason}}:old);}}/></label>}{session.kind==='relay'&&quick[p.id]&&<p className="text-xs text-blue-900">เลือก {quick[p.id].ids.length}/4 คน · หากเปลี่ยนตัว ให้เอาเครื่องหมายถูกของคนเดิมออกก่อน</p>}</div>:<b>{names(p)}</b>}{session.kind!=='relay' &&p.roster[0]?.position===2&&<p className="text-xs font-bold text-emerald-800">ตัวสำรองลงแข่งขันแทน</p>}{(!quickOpen||!quickEligible(p)||!p.can_replace)&&otherAthletes(p).map(a=><p key={a.id} className="text-xs text-amber-800">{athleteRole(a,session.kind==='relay')} (ไม่ได้เป็นผู้แข่งขันในรอบนี้): {a.name}</p>)}<p>{p.school}</p><small>{p.id.slice(0,8)}</small>{!p.current&&<p className="text-red-700">ใบสมัครเปลี่ยน กรุณาติดต่อผู้ดูแล</p>}</td><td>{states[p.attendance]}</td><td>{p.heat??'–'} / {p.lane??'–'}</td><td>{p.received_at?'รับแล้ว':'–'}</td><td>{p.result_status==='OK'?`${p.mark} ${session.kind==='field'?'ม.':'วิ.'}`:p.result_status||'–'}{p.qualified&&<p className="font-bold text-emerald-700">ผ่านรอบ</p>}</td><td className="space-y-1">{tab==='call'&&details.call&&details.state==='open'&&<button disabled={busy||!p.current} className={alt} onClick={()=>{setQuick(old=>{const next={...old};delete next[p.id];return next;});setEdit(p);setMode('attendance');}}>ตรวจรายงานตัว</button>}{canNameEdit(p)&&<div className="flex flex-col gap-1">{(details.state==='closed'?p.roster:(p.registered_roster??p.roster)).map(a=><button key={a.id} type="button" className={alt} disabled={busy} onClick={()=>{setQuick(old=>{const next={...old};delete next[p.id];return next;});setCorrectionAthlete(a);setEdit(p);setMode('correct');}}>แก้ไขข้อมูล: {a.name}</button>)}</div>}{canSlotEdit(p)&&<button type="button" className={alt} disabled={busy} onClick={()=>{setQuick({});setEdit(p);setMode('slot');}}>แก้{planLabel}</button>}{canAddReserve(p)&&<button type="button" className={alt} disabled={busy} onClick={()=>{setQuick({});setEdit(p);setMode('reserve');}}>เพิ่มตัวสำรอง</button>}{canIdentityEdit(p)&&['108','201','233'].includes(String(session.no))&&<button type="button" className={alt} disabled={busy} onClick={()=>void (async()=>{setBusy(true);setError('');try{const r=await supabase.rpc('sports_ath_official_alternative_594e',{p_session:chosen,p_person:p.id});if(r.error)throw r.error;if(!r.data){setNotice('ไม่มีใบสมัครอีกชุดสำหรับนักกีฬารายนี้');return;}setAlternative(r.data as {entry_id:string;names:string[]});setQuick({});setEdit(p);setMode('alternative');}catch(e){setError(errorText(e));}finally{setBusy(false);}})()}>ตรวจใบสมัครอีกชุด</button>}{tab==='field'&&details.field&&details.state==='closed'&&p.attendance==='present'&&<>{!p.received_at?<button className={alt} disabled={busy||!p.current} onClick={()=>action('receive',{id:p.id},p.changed_at)}>รับเข้าสนาม</button>:<button className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:border-[#10388d] hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-blue-300 disabled:bg-blue-300 disabled:opacity-60" disabled={busy||!p.current} onClick={()=>{void openResultEditor(p);}}>บันทึกผล</button>}{session.phase==='qualifying'&&p.result_status==='OK'&&<button className={alt} disabled={busy||!p.current} onClick={()=>action('qualify',{id:p.id,qualified:!p.qualified},p.changed_at)}>{p.qualified?'ยกเลิกผ่านรอบ':'ยืนยันผ่านรอบ'}</button>}</>}</td></tr>{edit?.id===p.id&&(edit)&&<tr className="bg-blue-50/40"><td colSpan={tab==='print'?7:6} className="p-2 sm:p-3">{/* inline-match-editor-v1 */}<form className={panel} onSubmit={save}><h3 className="font-bold">{names(edit)} · {edit.school}</h3>{mode==='attendance'&&<RosterPhotos person={edit.can_replace&&edit.registered_roster?{...edit,roster:edit.registered_roster}:edit}/>} {mode==='slot'||mode==='alternative'||mode==='reserve'?<div className="mt-3 space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
 {mode==='slot'?<><p className="font-bold">แก้ตำแหน่งแข่งขันตามที่กรรมการยืนยัน</p><label className="block">{fieldPlan?'กลุ่ม':'ฮีต'} <input className={input} name="official_heat" type="number" required min={1} max={99} defaultValue={edit.heat??1}/></label><label className="block">{fieldPlan?'ลำดับ':'ลู่วิ่ง'} <input className={input} name="official_lane" type="number" required min={1} max={fieldPlan?99:8} defaultValue={edit.lane??''}/></label><p className="text-xs">เลือกตำแหน่งว่างหรือยืนยันสลับลู่กับผู้แข่งขันอื่นได้ หากทั้งคู่ยังไม่รับเข้าสนามหรือบันทึกผล</p></>:mode==='alternative'?<><p className="font-bold">ใบสมัครอีกชุด (ตรวจเอกสารก่อนเลือก)</p>{alternative?.names?.map((name,i)=><p key={i}>{name}</p>)}<p className="text-xs">เปลี่ยนเฉพาะใบสมัครที่ใช้งาน เก็บอีกชุดไว้ ไม่สร้างนักกีฬาซ้ำ</p></>:<><p className="font-bold">เพิ่มตัวสำรองจากเอกสารที่ตรวจสอบแล้ว</p><label className="block">ชื่อ–สกุล พร้อมคำนำหน้า <input className={input+' w-full'} name="official_name" required maxLength={180}/></label><label className="block">รหัสนักเรียน <input className={input+' w-full'} name="official_code" maxLength={40}/></label></>}
 <label className="block">เหตุผล / เอกสารอ้างอิง <input name="official_reason" className={input+' w-full'} required maxLength={500}/></label></div>:mode==='correct'&&correctionAthlete?<div key={correctionAthlete.id} className="mt-3 space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3"><p className="font-bold text-amber-950">ตรวจแก้ชื่อคนเดิมจากเอกสารจริง (ไม่ใช้แทนการเปลี่ยนตัว)</p><label className="block text-sm font-bold">ชื่อ–สกุล (พร้อมคำนำหน้า)<input required name="correct_name" maxLength={180} className={input+' mt-1 w-full'} defaultValue={correctionAthlete.name}/></label><label className="block text-sm font-bold">รหัสนักเรียน (ไม่บังคับ)<input name="correct_code" maxLength={40} readOnly={details.state==='closed'} className={input+' mt-1 w-full'} defaultValue={correctionAthlete.student_code??''}/></label><label className="block text-sm font-bold">เหตุผลที่แก้ไข<input required name="correct_reason" maxLength={500} className={input+' mt-1 w-full'} placeholder="ตรวจเอกสารรายงานตัวแล้ว"/></label><p className="text-xs text-amber-900">แก้เฉพาะใบสมัครนี้ ต้องเป็นนักกีฬาคนเดิม ไม่เปลี่ยนบุคคลในทะเบียนกลาง ไม่ถือเป็นการรายงานตัว หากเป็นตัวสำรองให้ใช้ปุ่มตรวจรายงานตัวและเลือกผู้ลงแข่งจริงตามกติกา</p></div>:mode==='attendance'?<div className="mt-3 flex flex-wrap gap-3"><div className="w-full space-y-1"><p className="font-bold">ตรวจสอบตัวบุคคลก่อนเลือกว่ารายงานตัวแล้ว</p>{session.kind!=='relay'&&edit.can_replace&&edit.registered_roster?.length===2?<div className="space-y-2"><p className="text-sm text-slate-700">เลือกผู้แข่งขันจริงเพียง 1 คน หลังตรวจเอกสารและตัวบุคคลแล้ว</p>{edit.registered_roster.map(a=><label key={a.id} className="flex items-center gap-2 rounded-lg border bg-white p-2"><input name="competitor_id" type="radio" value={a.id} defaultChecked={edit.attendance==='present'&&edit.roster[0]?.id===a.id}/> <span>{a.name} · {athleteRole(a)}{edit.roster[0]?.id===a.id?' (ผู้แข่งขันปัจจุบัน)':''}</span></label>)}<label className="block text-sm">เหตุผล (บังคับเมื่อเปลี่ยนผู้แข่งขัน)<input name="replacement_reason" className={`${input} mt-1 w-full`} maxLength={500} placeholder="เช่น ตัวจริงไม่พร้อมลงแข่งขัน"/></label><p className="text-xs text-amber-800">ตัวสำรองไม่ถูกนับเพิ่ม หากผ่านรอบคัดเลือกแล้ว จะไม่เปลี่ยนผู้ผ่านรอบเป็นคนอื่น</p></div> :session.kind==='relay'&&edit.can_replace&&(edit.registered_roster?.length??0)>4?<div className="space-y-2"><p className="font-bold text-blue-900">เลือกผู้ลงแข่งขันจริง 4 คนจากทะเบียนทีม (ตัวสำรองเลือกแทนได้)</p>{edit.registered_roster!.map(a=><label key={a.id} className="flex items-center gap-2 rounded-lg border bg-white p-2"><input name="relay_member" type="checkbox" value={a.id} defaultChecked={edit.roster.some(x=>x.id===a.id)}/><span>{a.name} · {athleteRole(a,true)}{edit.roster.some(x=>x.id===a.id)?' (ผู้แข่งขันปัจจุบัน)':''}</span></label>)}<label className="block text-sm">เหตุผล (บังคับเมื่อเปลี่ยนชุดนักกีฬา)<input name="replacement_reason" className={`${input} mt-1 w-full`} maxLength={500}/></label></div>:edit.roster.map(a=><label key={a.id} className="block"><input name="verified" type="checkbox" value={a.id} defaultChecked={edit.attendance==='present'}/> {a.name}</label>)}</div><label>สถานะ <select name="status" className={input} defaultValue={edit.attendance}><option value="present">รายงานตัวแล้ว</option><option value="absent">ไม่มา</option><option value="pending">รอรายงานตัว</option></select></label><div className="w-full rounded-lg border border-indigo-200 bg-indigo-50 p-3"><p className="font-bold text-indigo-950">{planLabel}ตามแผนปัจจุบัน (แก้ตำแหน่งด้วยปุ่มแก้ไขแยกต่างหาก)</p><p className="mt-1 font-semibold">{fieldPlan?'กลุ่ม':'ฮีต'} {edit.heat??'ยังไม่จัด'} · {fieldPlan?'ลำดับแข่งขัน':'ลู่วิ่ง'} {edit.lane??'ยังไม่จัด'}</p>{(edit.heat==null||edit.lane==null)&&<p className="text-sm text-red-800">ยังยืนยันว่ามารายงานตัวไม่ได้ กรุณาใช้ปุ่มแก้ตำแหน่งตามที่กรรมการยืนยันก่อน</p>}</div></div>:hasAttemptEditor(session)?<div className="mt-3 space-y-3">
 <p className="rounded-lg border border-blue-200 bg-white p-3 text-sm">บันทึกระยะกีฬาลานเป็นรายครั้ง (เมตร) · ระบบใช้สถิติที่ดีที่สุดจัดอันดับหลังกรรมการยืนยันผลรอบชิง · หากเสมอกันต้องตัดสินตามระเบียบก่อนประกาศรางวัล</p>
 <div className="grid gap-2 sm:grid-cols-3">{fieldAttempts.map((a,i)=><div key={a.no} className="rounded-lg border border-blue-200 bg-white p-2">
  <b>ครั้งที่ {a.no}</b><select aria-label={`สถานะครั้งที่ ${a.no}`} className={`${input} mt-1 w-full`} value={a.status} onChange={e=>setFieldAttempts(old=>old.map((x,j)=>j===i?{...x,status:e.target.value as FieldAttempt['status'],mark:e.target.value==='valid'?x.mark:''}:x))}>
   <option value="empty">ยังไม่บันทึก</option><option value="valid">วัดระยะได้</option><option value="foul">ฟาวล์</option><option value="pass">ผ่าน / ไม่กระโดด</option>
  </select>
  {a.status==='valid'&&<input aria-label={`ระยะครั้งที่ ${a.no}`} className={`${input} mt-2 w-full`} type="number" min="0.001" step="0.001" placeholder="ระยะ (เมตร)" value={a.mark} onChange={e=>setFieldAttempts(old=>old.map((x,j)=>j===i?{...x,mark:e.target.value}:x))} required/>}
 </div>)}</div>
 <div className="flex flex-wrap items-center justify-between rounded-lg bg-emerald-50 p-3 font-bold text-emerald-950"><span>ระยะดีที่สุด</span><span>{Math.max(0,...fieldAttempts.filter(a=>a.status==='valid').map(a=>Number(a.mark)||0))||'—'} เมตร</span></div>
 <label className="block">หมายเหตุ <input name="note" className={`${input} mt-1 w-full`} maxLength={500} defaultValue={edit.result_note}/></label>
 </div>:<div className="mt-3 flex flex-wrap gap-3"><label>สถานะ <select className={input} name="status" defaultValue={edit.result_status||'OK'}>{['OK','DNS','DNF','DQ','NM'].filter(x=>session?.kind==='field'?x!=='DNF':x!=='NM').map(x=><option key={x}>{x}</option>)}</select></label><label>{session?.kind==='field'?'ระยะดีที่สุด (เมตร)':'เวลา (วินาที)'} <input name="mark" className={input} type="number" min="0.001" step="0.001" defaultValue={edit.mark??''}/></label><label>หมายเหตุ <input name="note" className={input} maxLength={500} defaultValue={edit.result_note}/></label></div>}<div className="mt-3 flex gap-2"><button className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:border-[#10388d] hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-blue-300 disabled:bg-blue-300 disabled:opacity-60" disabled={busy}>บันทึก</button><button className={alt} type="button" onClick={()=>setEdit(null)}>ยกเลิก</button></div></form></td></tr>}</InlineMatchFragment>)}</tbody></table></div>

 {tab==='field'&&session?.kind==='field'&&people.some(p=>p.result_status==='OK')&&<div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
  <h3 className="font-bold">อันดับจากสถิติที่บันทึก (ยังไม่ประกาศรางวัล)</h3>
  <p className="text-xs text-emerald-900">คำนวณระยะดีที่สุดจากมากไปน้อย · หากมีระยะเท่ากันต้องตรวจสถิติรองตามระเบียบก่อนประกาศอันดับ</p>
  <ol className="mt-2 space-y-1 text-sm">{[...people].filter(p=>p.result_status==='OK'&&p.mark!=null).sort((a,b)=>(b.mark??0)-(a.mark??0)).map((p,i,all)=><li key={p.id}>
   {all.findIndex(x=>x.mark===p.mark)+1}. {names(p)} · {p.school} · <b>{p.mark} ม.</b>{all.some(x=>x.id!==p.id&&x.mark===p.mark)?' · สถิติเท่ากัน ตรวจผลรอง':''}
  </li>)}</ol>
 </div>}
 {tab==='field'&&details.field&&details.state==='closed'&&<button className={`${btn} mt-3`} disabled={busy} onClick={async ()=>{if((await sportsConfirm('ยืนยันผลทั้งหมดและผู้ผ่านรอบตามกติกาที่ผู้จัดกำหนด? เมื่อปิดผลแล้วแก้ไขไม่ได้ในเวอร์ชันนี้')))action('finish');}}>ยืนยันปิดผลรอบแข่งขัน</button>}
 {tab==='field'&&session.phase==='final'&&award&&<div className="mt-4 rounded-lg bg-violet-50 p-3"><b>อันดับรางวัล</b>{award.status==='ready'?<><ol>{award.placements.map(p=><li key={p.rank}>อันดับ {p.rank} · {names(people.find(x=>x.entry_id===p.entry_id)||{roster:[]})} · {people.find(x=>x.entry_id===p.entry_id)?.school}</li>)}</ol><button className={btn} disabled={busy||details.published||!details.award} onClick={()=>{/* scoped-awards-v1 */window.location.assign(`/group-sports/results/event?event=${encodeURIComponent(session.event_id)}`);}}>{details.published?'ประกาศแล้ว':'ประกาศอันดับและเกียรติบัตร'}</button></>:<p>ยังไม่พร้อม: ต้องมีผลรอบชิงที่ยืนยันแล้วอย่างน้อย 3 อันดับและไม่มีสถิติเท่ากันที่กระทบรางวัล</p>}</div>}
 </>}
 </>}
 </section>}
 
 </div></div>
 {tab==='call'&&directPrint&&directPrint.session.id===chosen&&(!directPrint.draft||canDraftPrint)&&<div className="ath-print-area" aria-label="ตัวอย่างก่อนพิมพ์จากหน้ารายงานตัว">
   <div className="ath-direct-preview-controls"><button type="button" className={alt} onClick={()=>setDirectPrint(null)}>ปิดตัวอย่างก่อนพิมพ์</button></div>
   <AthleticsCheckpointPrint session={directPrint.session} people={directPrint.people} finalized={directPrint.finalized} checkinOnly={directPrint.checkinOnly} draft={directPrint.draft}/>
 </div>}
 {tab==='print'&&session&&printed.length>0&&<div className="ath-print-area" aria-label="ตัวอย่างก่อนพิมพ์">{printKind==='checkpoint4'?<AthleticsCheckpointPrint session={session} people={printed} finalized={details?.state==='closed'||details?.state==='finished'}/>:printKind==='slips'?Array.from({length:Math.ceil(printed.length/2)},(_,i)=><div className="ath-page" key={i}>{printed.slice(i*2,i*2+2).map(p=><article className="ath-slip" key={p.id}><h2>ใบรายงานตัวนักกรีฑา</h2><p className="ath-center">ภูลังกาเกมส์ 2569 · กีฬากลุ่มโรงเรียนมัธยมศึกษาจังหวัดพะเยา</p><h3>รายการ {session.no} · {session.label}</h3><p>{session.round} · {date(session.day)} · รายงานตัว {tm(session.report)} · แข่งขัน {tm(session.start)}</p><p><b>โรงเรียน:</b> {p.school}</p><p><b>ผู้แข่งขัน:</b> {names(p)}{session.kind!=='relay'&&p.roster[0]?.position===2?' (ตัวสำรองลงแทน)':''}</p>{otherAthletes(p).map(a=><p key={a.id}><b>{athleteRole(a,session.kind==='relay')} (ไม่ลงแข่งในรอบนี้):</b> {a.name}</p>)}<RosterPhotos person={p}/><p><b>ผู้ควบคุมทีม:</b> {p.coach||'....................................'}</p><p><b>{planLabel}:</b> {p.heat??'.........'} / {p.lane??'.........'}</p><div className="ath-sign"><b>จุดที่ 1 รายงานตัว</b><p>□ ตรวจตัวบุคคล / เอกสารแล้ว</p><p>ลงชื่อ .................................... เวลา .............</p></div><div className="ath-sign"><b>จุดที่ 2 กรรมการสนาม</b><p>□ รับนักกีฬาเข้าสนามแล้ว</p><p>ลงชื่อ .................................... เวลา .............</p></div><div className="ath-code"><img src={qrSvgDataUri(p.id)} alt="QR รหัสใบรายงานตัว"/><div><b>รหัสใบรายงานตัว</b><p>{p.id}</p><p>ใช้รหัสค้นในระบบของกรรมการ · ไม่ใช่หลักฐานอนุมัติในตัวเอง</p></div></div></article>)}</div>):printKind==='heat'?<AthleticsHeatPrint session={session} people={printed}/>:<article className="ath-list"><h2>บัญชีรายชื่อกรรมการสนาม · {session.no}</h2><p>{session.label} · {session.round} · {date(session.day)} · {tm(session.start)}</p><table><thead><tr>{['โรงเรียน','นักกีฬา',planLabel,'รายงานตัว','เข้าสนาม','ผล/หมายเหตุ'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{printed.map(p=><tr key={p.id}><td>{p.school}</td><td>{names(p)}</td><td>{p.heat??'–'} / {p.lane??'–'}</td><td>{states[p.attendance]}</td><td>{p.received_at?'รับแล้ว':'□'}</td><td>{p.mark??p.result_status??''}</td></tr>)}</tbody></table></article>}</div>}
 </main>;
}
