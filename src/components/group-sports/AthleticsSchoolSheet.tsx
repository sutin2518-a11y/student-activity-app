'use client';
import { registrationAlert, registrationInvalid } from "@/lib/group-sports/sports-dialog";
import RegisteredSchoolsList from "@/components/group-sports/RegisteredSchoolsList";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { normalizedName } from '@/lib/group-sports/registration-hub';
import { sportsConfirm } from '@/lib/group-sports/sports-dialog';
import type { AthleticsRegistrationReceipt } from '@/lib/group-sports/athletics-registration-receipt';

const SLUG = 'phayao-secondary-group-sports-2569';
const control = 'rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-[#07123d]';
const button = 'rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50';

type School = { id: string; name: string; director_name: string | null };
type Event = { id: string; event_code: string | null; sport_name: string; gender_rule: string | null; level_rule: string | null; max_athletes_per_entry: number | null; status: string };
type Entry = { id: string; event_id: string; school_id: string; status: string };
type Athlete = { entry_id: string; full_name: string; student_code: string | null };
type Permission = { role: string; school_id: string | null; competition_id: string | null };
type PlayerRow = { key: string; name: string; code: string | null; events: Set<string> };
type PrintPage = { key: string; rows: PlayerRow[]; columns: Event[]; page: number; total: number; rowOffset: number };

function compactName(value: string) { return normalizedName(value || ''); }
function categoryOf(e: Event) {
  const name=e.sport_name;
  const age=/ไม่เกิน\s*13\s*ปี/.test(name)?'ไม่เกิน 13 ปี'
    :/ไม่เกิน\s*15\s*ปี/.test(name)?'ไม่เกิน 15 ปี'
    :/ไม่จำกัดอายุ|เกิน\s*15\s*ปี/.test(name)?'ไม่จำกัดอายุ'
    :e.level_rule||'ไม่ระบุรุ่น';
  const sex=/(หญิง)\s*$/.test(name)?'หญิง':/(ชาย)\s*$/.test(name)?'ชาย':e.gender_rule||'ไม่ระบุเพศ';
  return {key:`${age}|${sex}`,name:`${age} · ${sex}`};
}
function athleteKey(name: string, code: string | null) { return code?.trim() ? `code:${code.trim()}` : `name:${compactName(name)}`; }
const thaiDate = () => new Intl.DateTimeFormat('th-TH',{dateStyle:'long',timeZone:'Asia/Bangkok'}).format(new Date());

type Props = {
  onOpenStandardRegistration?: () => void;
  onSavedAndOpenRelay?: (receipt: AthleticsRegistrationReceipt) => void;
  onUnsavedChange?: (dirty: boolean) => void;
};

export default function AthleticsSchoolSheet({onOpenStandardRegistration,onSavedAndOpenRelay,onUnsavedChange}:Props) {
  const [competition, setCompetition] = useState('');
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [events, setEvents] = useState<Event[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [group, setGroup] = useState('');
  const [prefix, setPrefix] = useState('เด็กชาย');
  const [fullName, setFullName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [coachName, setCoachName] = useState('');
  const [coachPhone, setCoachPhone] = useState('');
  const [coach2Name,setCoach2Name]=useState('');
  const [coach2Phone,setCoach2Phone]=useState('');
  const [coach3Name,setCoach3Name]=useState('');
  const [coach3Phone,setCoach3Phone]=useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [chosenAthlete, setChosenAthlete] = useState('');
  const [savedReceipt, setSavedReceipt] = useState<AthleticsRegistrationReceipt | null>(null);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const markDirty = useCallback((value: boolean) => {
    dirtyRef.current = value;
    setDirty(value);
    onUnsavedChange?.(value);
  }, [onUnsavedChange]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const resetDraft = (nextPrefix = 'เด็กชาย') => {
    setPrefix(nextPrefix);
    setChosenAthlete('');
    setFullName('');setStudentCode('');setCoachName('');setCoachPhone('');
    setCoach2Name('');setCoach2Phone('');setCoach3Name('');setCoach3Phone('');
    setSelected([]);
    markDirty(false);
  };
  const confirmDiscard = async (): Promise<boolean> =>
    !dirtyRef.current || await sportsConfirm('มีข้อมูลนักกีฬาหรือรายการที่ยังไม่ได้บันทึก\n\nหากออกตอนนี้ ระบบจะล้างข้อมูลฉบับร่างในฟอร์ม (ข้อมูลที่บันทึกแล้วไม่เปลี่ยนแปลง)\n\nยืนยันออกโดยไม่บันทึกหรือไม่?');
  const openStandardRegistration = async () => {
    if (busy || !(await confirmDiscard())) return;
    markDirty(false);
    if (onOpenStandardRegistration) onOpenStandardRegistration();
    else window.location.assign('/group-sports/athletics?tab=registration');
  };
  const [portalTarget, setPortalTarget] = useState<Element | null>(null);
  const [submitSchoolIds, setSubmitSchoolIds] = useState<string[]>([]);
  const [canAdminRegister, setCanAdminRegister] = useState(false);
  const requestSequence = useRef(0);

  useEffect(() => { setPortalTarget(document.querySelector('.athletics-root')); }, []);

  const loadSchoolData = useCallback(async (id: string, eventRows: Event[]) => {
    const request = ++requestSequence.current;
    if (!id) { setEntries([]);setAthletes([]);return; }
    const eventIds = new Set(eventRows.map(x => x.id));
    let offset = 0;
    const collected: Entry[] = [];
    // Paginate, rather than silently losing schools with more than 500 event entries.
    for (;;) {
      const q = await supabase.from('sports_entries')
        .select('id,event_id,school_id,status').eq('school_id',id)
        .eq('competition_id',competition).order('id').range(offset,offset+499);
      if (q.error) throw q.error;
      const page = (q.data || []) as Entry[];
      collected.push(...page.filter(x => eventIds.has(x.event_id) && !['withdrawn','rejected'].includes(x.status)));
      if (page.length < 500) break;
      offset += 500;
    }
    const roster: Athlete[] = [];
    const ids = collected.map(x => x.id);
    for (let i=0; i<ids.length; i+=50) {
      let from = 0;
      for (;;) {
        const q = await supabase.from('sports_athletes').select('entry_id,full_name,student_code')
          .in('entry_id', ids.slice(i,i+50)).order('entry_id').range(from,from+499);
        if (q.error) throw q.error;
        const page = (q.data || []) as Athlete[];
        roster.push(...page);
        if (page.length<500) break;
        from += 500;
      }
    }
    if (request===requestSequence.current){setEntries(collected);setAthletes(roster);}
  },[competition]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true); setError('');
      const { data: userResult, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!userResult.user) throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียนก่อน');
      const comp = await supabase.from('sports_competitions').select('id').eq('slug',SLUG).single();
      if (comp.error) throw comp.error;
      const cid = String(comp.data.id);
      const [rolesQ,schoolQ,eventQ] = await Promise.all([
        supabase.from('sports_user_roles').select('role,school_id,competition_id').eq('user_id',userResult.user.id).eq('is_active',true),
        supabase.from('sports_schools').select('id,name,director_name').order('name'),
        supabase.from('sports_events').select('id,event_code,sport_name,gender_rule,level_rule,max_athletes_per_entry,status')
          .eq('competition_id',cid).eq('event_type','athletics').order('sport_name'),
      ]);
      if (rolesQ.error) throw rolesQ.error;
      if (schoolQ.error) throw schoolQ.error;
      if (eventQ.error) throw eventQ.error;
      if (!active) return;
      const roles = (rolesQ.data || []) as Permission[];
      const currentRoles = roles.filter(r => !r.competition_id || r.competition_id===cid);
      // Match sports_stage3_admin(p_comp): competition_admin must match this competition.
      const admin = currentRoles.some(r =>
        (r.role==='super_admin' && (!r.competition_id || r.competition_id===cid)) ||
        (r.role==='competition_admin' && r.competition_id===cid));
      const schoolIds = new Set(currentRoles.filter(r => r.role==='school_manager' && r.school_id).map(r => r.school_id));
      const allowed = ((schoolQ.data || []) as School[]).filter(s=>admin || schoolIds.has(s.id));
      if (!allowed.length) throw new Error('บัญชีนี้ไม่มีสิทธิ์ดูทะเบียนกรีฑาของโรงเรียน');
      const list = ((eventQ.data||[]) as Event[]).filter(e=>e.event_code?.startsWith('GS3-AT-'));
      setSubmitSchoolIds([...schoolIds].filter((s):s is string=>typeof s==='string'));
      setCanAdminRegister(admin);
      setCompetition(cid);setSchools(allowed);setEvents(list);
      setSchoolId(allowed[0].id);
    })().catch(e=>{if(active)setError(e instanceof Error?e.message:String(e));}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[]);

  useEffect(()=>{ if (!competition || !schoolId || !events.length) return; let active=true;
    void loadSchoolData(schoolId,events).catch(e=>{if(active)setError(e instanceof Error?e.message:String(e));});
    return()=>{active=false;};
  },[competition,schoolId,events,loadSchoolData]);

  const categories = useMemo(()=>{
    const choices = new Map<string,string>();
    for (const e of events) {
      const category=categoryOf(e);
      choices.set(category.key,category.name);
    }
    return [...choices].map(([id,name])=>({id,name}));
  },[events]);
  useEffect(()=>{ if(categories.length && !categories.some(x=>x.id===group)){const first=categories[0].id;setGroup(first);setPrefix(first.endsWith('|หญิง')?'เด็กหญิง':'เด็กชาย');} },[categories,group]);
  const currentEvents = useMemo(()=>events.filter(e=>categoryOf(e).key===group),[events,group]);
  const school = schools.find(s=>s.id===schoolId);
  const canRegister=canAdminRegister || submitSchoolIds.includes(schoolId);
  const groupTitle = categories.find(x=>x.id===group)?.name || 'ไม่ระบุรุ่น';
  const registeredRows = useMemo(()=>{
    const groups = new Map<string,PlayerRow>();
    const eventByEntry = new Map(entries.map(x=>[x.id,x.event_id]));
    const relevant = new Set(currentEvents.map(e=>e.id));
    for (const p of athletes) {
      const eventId = eventByEntry.get(p.entry_id);
      if (!eventId || !relevant.has(eventId)) continue;
      const key=athleteKey(p.full_name,p.student_code);
      const prior=groups.get(key);
      if (prior) prior.events.add(eventId);
      else groups.set(key,{key,name:p.full_name,code:p.student_code,events:new Set([eventId])});
    }
    return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'th'));
  },[entries,athletes,currentEvents]);
  const existingAthletes=useMemo(()=>{
    const map = new Map<string,Athlete>();
    for (const p of athletes) if (!map.has(athleteKey(p.full_name,p.student_code)))map.set(athleteKey(p.full_name,p.student_code),p);
    return [...map.values()].sort((a,b)=>a.full_name.localeCompare(b.full_name,'th'));
  },[athletes]);
  const activeName=prefix+fullName.trim().replace(/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)\s*/,'');
  const selectedForPrint = registeredRows;
  const printPages = useMemo<PrintPage[]>(()=>{
    const colChunks: Event[][]=[];
    for(let c=0;c<currentEvents.length;c+=6)colChunks.push(currentEvents.slice(c,c+6));
    const rowChunks: PlayerRow[][]=[];
    if(registeredRows.length===0)rowChunks.push([]);
    else for(let r=0;r<registeredRows.length;r+=15)rowChunks.push(registeredRows.slice(r,r+15));
    const pages:PrintPage[]=[];
    for(const columns of colChunks)for(const [rowIndex,rows] of rowChunks.entries())pages.push({key:`${columns[0]?.id}-${rows[0]?.key||'none'}`,columns,rows,page:0,total:0,rowOffset:rowIndex*15});
    return pages.map((p,i)=>({...p,page:i+1,total:pages.length}));
  },[currentEvents,registeredRows]);

  const allowedEvents=events.filter(e=>(e.max_athletes_per_entry===1 || e.max_athletes_per_entry===null) && !/วิ่ง\s*(4\s*[x×]|ผลัด)/i.test(e.sport_name));
  const selectedGender=(prefix==='เด็กหญิง'||prefix==='นางสาว')?'หญิง':'ชาย';
  const activeIndividual = allowedEvents.filter(e=>categoryOf(e).key===group && (!e.gender_rule || !/^(ชาย|หญิง)$/.test(e.gender_rule) || e.gender_rule===selectedGender));
  // A relay is one team entry, not a single athlete enrolled in many solo events.
  // Show these separately so all advertised events remain visible without bypassing the team form.
  const teamEvents = currentEvents.filter(e=>!allowedEvents.some(individual=>individual.id===e.id));
  const existingInSelected = new Set(entries.filter(e=>athletes.some(p=>p.entry_id===e.id && (studentCode.trim() && p.student_code?.trim()===studentCode.trim() || compactName(p.full_name)===compactName(activeName)))).map(e=>e.event_id));

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if (busy) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const saveAndRelay = submitter?.getAttribute('data-after-save') === 'relay';
    setNotice('');setError('');setSavedReceipt(null);
    const invalid=(message:string)=>{setError(message);void registrationAlert.validation(message);};
    if(!canRegister){invalid('บัญชีนี้ไม่มีสิทธิ์สมัครหลายรายการให้โรงเรียนที่เลือก');return;}
    if(!fullName.trim() || !coachName.trim() || !/^\+?\d{9,15}$/.test(coachPhone.replace(/[ ()-]/g,'')) || selected.length===0){
      invalid('กรอกชื่อนักกีฬา ครูผู้ควบคุม เบอร์โทรศัพท์ และเลือกรายการอย่างน้อย 1 รายการ');return;
    }
    if(selected.some(id=>existingInSelected.has(id))){invalid('มีรายการที่นักกีฬาคนนี้สมัครแล้ว กรุณายกเลิกการเลือกรายการที่ซ้ำ');return;}
    if((!!coach2Name.trim() !== !!coach2Phone.trim()) || (!!coach3Name.trim() !== !!coach3Phone.trim())) {invalid('ระบุชื่อและเบอร์โทรผู้ควบคุมเพิ่มเติมเป็นคู่');return;}
    const coaches=[{name:coachName.trim(),phone:coachPhone.trim()},...([[coach2Name,coach2Phone],[coach3Name,coach3Phone]].filter(([n])=>n.trim()).map(([name,phone])=>({name:name.trim(),phone:phone.trim()})))];
    if(canAdminRegister && !(await sportsConfirm(`ยืนยันการสมัครแทน ${school?.name||'โรงเรียนที่เลือก'}\nนักกีฬา: ${activeName}\nรายการที่สมัคร: ${selected.length} รายการ\nกรุณาตรวจสอบว่าเลือกโรงเรียนถูกต้อง`))) return;
    const submittedEvents = activeIndividual.filter(e=>selected.includes(e.id)).map(e=>e.sport_name.replace(/^กรีฑา\s*/,''));
    const expectedCount = selected.length;
    let committed=false;
    const successText=(school?.name||'โรงเรียนที่เลือก')+' · สมัครกรีฑา '+expectedCount+' รายการ';
    setBusy(true);
    try {
      const result=await supabase.rpc('sports_ath_school_register_many_v1',{
        p_school:schoolId,
        p_player:{prefix,full_name:fullName.trim(),student_code:studentCode.trim()||null},
        p_event_ids:selected,
        p_coaches:coaches,
      });
      if(result.error)throw result.error;
      const returnedCount=(result.data as {count?:number}|null)?.count;
      // Do not announce success for an unexpected partial response; review server outcome first.
      if(returnedCount !== expectedCount){
        const note='เซิร์ฟเวอร์ตอบจำนวนรายการไม่ตรงกับที่เลือก';
        setError(note+' กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ');
        await registrationAlert.uncertain(note);
        return;
      }
      committed=true;
      const receipt:AthleticsRegistrationReceipt = {
        schoolName:school?.name||'โรงเรียนที่เลือก',
        schoolId,
        athleteName:activeName,
        eventNames:submittedEvents,
        savedAt:new Date().toISOString(),
      };
      markDirty(false);
      resetDraft(prefix);
      setSavedReceipt(receipt);
      setNotice(`บันทึกสำเร็จ ${expectedCount} รายการ — ${activeName}`);
      // The relay form remains the existing team-registration form. Never submit a team implicitly.
      if(saveAndRelay && onSavedAndOpenRelay){
        await registrationAlert.success(successText+'\nกดตกลงเพื่อไปสมัครวิ่งผลัด');
        onSavedAndOpenRelay(receipt);
        return;
      }
      try {
        await loadSchoolData(schoolId,events);
        await registrationAlert.success(successText);
      } catch(refreshError) {
        await registrationAlert.partial('โหลดใบแยกประเภทไม่สำเร็จ กรุณารีเฟรชเพื่อตรวจสอบ');
        setError('บันทึกใบสมัครสำเร็จแล้ว แต่การรีเฟรชใบแยกประเภทไม่สำเร็จ กรุณากดโหลดหน้าใหม่เพื่อตรวจสอบ อย่ากดบันทึกซ้ำ');
      }
    }catch(e){
      if(committed){
        const note="บันทึกรายการแล้ว แต่เปิดข้อมูลล่าสุดไม่ได้";
        setError(note);await registrationAlert.partial(note);
      }else{
        setError(e&&typeof e==="object"&&"message" in e?String(e.message):String(e));
        await registrationAlert.failure(e);
      }
    }finally{setBusy(false);}
  }
  return <>
    <section className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-black text-[#07123d]">ลงหลายรายการ / ใบแยกประเภท</h2><p className="text-xs text-slate-500">ข้อมูลจริงจากใบสมัครกรีฑาที่รับเข้าระบบ</p>{onOpenStandardRegistration&&<button type="button" onClick={openStandardRegistration} className="mt-2 text-sm font-bold text-blue-700 underline hover:text-blue-900">← กลับลงทะเบียนนักกีฬา (รายการเดียว / วิ่งผลัด)</button>}</div>
        <div className="flex flex-wrap items-center gap-2">
          {canRegister && !!school && <a href="#ath-school-multi-registration-form" className={`${button} inline-flex items-center justify-center`}>+ เพิ่มนักกีฬา / สมัครหลายรายการ</a>}
          <button className={button} type="button" disabled={!schoolId||!printPages.length} onClick={()=>window.print()}>พิมพ์ใบแยกประเภท</button>
        </div>
      </div>
      {loading&&<p className="text-sm text-slate-600">กำลังตรวจสอบสิทธิ์...</p>}
      {error&&<p role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {savedReceipt&&<div role="status" aria-live="polite" className="my-3 rounded-xl border-2 border-emerald-400 bg-emerald-50 p-4 text-sm text-emerald-950">
        <p className="font-black text-base">✓ บันทึกใบสมัครสำเร็จ {savedReceipt.eventNames.length} รายการ</p>
        <p className="mt-1"><b>{savedReceipt.athleteName}</b> · {savedReceipt.schoolName}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">{savedReceipt.eventNames.map((name,i)=><li key={`${i}-${name}`}>{name}</li>)}</ul>
        {onOpenStandardRegistration&&<button type="button" onClick={openStandardRegistration} className="mt-3 rounded-lg border border-emerald-600 bg-white px-3 py-2 font-bold text-emerald-900 hover:bg-emerald-100">ไปสมัครวิ่งผลัด →</button>}
      </div>}
      {notice&&!savedReceipt&&<p role="status" className="my-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {dirty&&<p role="status" className="my-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs font-medium text-amber-900">● มีข้อมูลในฟอร์มที่ยังไม่ได้บันทึก</p>}
      {schools.length>0&&<div className="mb-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold">โรงเรียน <select className={`${control} mt-1 w-full`} value={schoolId} disabled={busy} onChange={async e=>{const next=e.currentTarget.value;if(busy || !(await confirmDiscard()))return;requestSequence.current++;setEntries([]);setAthletes([]);setSchoolId(next);resetDraft(group.endsWith('|หญิง')?'เด็กหญิง':'เด็กชาย');setSavedReceipt(null);}}>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="text-sm font-bold">รุ่น / เพศ สำหรับใบแยกประเภท <select className={`${control} mt-1 w-full`} value={group} disabled={busy} onChange={async e=>{const next=e.currentTarget.value;if(busy || !(await confirmDiscard()))return;setGroup(next);resetDraft(next.endsWith('|หญิง')?'เด็กหญิง':'เด็กชาย');setSavedReceipt(null);}}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      </div>}
      {!!school&&<div className="mb-5 rounded-xl bg-blue-50 p-3 text-sm"><b>{school.name}</b> · {groupTitle} · {registeredRows.length} นักกีฬา · {currentEvents.length} รายการ
        <div className="mt-3 overflow-x-auto"><table className="min-w-[540px] w-full border-collapse text-xs"><thead><tr><th className="border border-blue-200 bg-blue-100 p-2 text-left">นักกีฬา</th>{currentEvents.map(e=><th key={e.id} className="border border-blue-200 bg-blue-100 p-2">{e.sport_name.replace(/^กรีฑา\s*/,'')}</th>)}</tr></thead><tbody>{selectedForPrint.slice(0,15).map(p=><tr key={p.key}><td className="border border-blue-100 bg-white p-2">{p.name}</td>{currentEvents.map(e=><td key={e.id} className="border border-blue-100 bg-white p-2 text-center">{p.events.has(e.id)?'✓':'—'}</td>)}</tr>)}</tbody></table></div>
        {selectedForPrint.length>15&&<p className="mt-2 text-xs text-slate-600">แสดง 15 คนแรก · ฉบับพิมพ์แสดงครบทุกคน</p>}
        {!selectedForPrint.length&&<p className="mt-2 text-slate-600">ยังไม่มีใบสมัครในรุ่นนี้</p>}
      </div>}
      {!loading && !!school && !canRegister && <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" role="note">
        <span><b>สิทธิ์บัญชีปัจจุบัน:</b> ดูรายชื่อและพิมพ์ใบแยกประเภทได้ และไม่มีสิทธิ์ลงทะเบียนหลายรายการให้โรงเรียนที่เลือก กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียนที่ได้รับมอบหมายหรือให้แอดมินหลักตรวจสิทธิ์</span>
        <a href="/group-sports/login" className="rounded-lg border border-amber-300 bg-white px-3 py-2 font-semibold text-amber-950 hover:bg-amber-100">หน้าเข้าสู่ระบบโรงเรียน</a>
      </div>}
      {canRegister&&!!school&&<form id="ath-school-multi-registration-form" onInvalidCapture={registrationInvalid} onSubmit={submit} className="scroll-mt-5 rounded-xl border border-emerald-200 p-3 sm:p-4">
        <h3 className="text-base font-black">สมัครหลายรายการในครั้งเดียว</h3>
        {canAdminRegister&&<p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950" role="note">แม่แอดมินกำลังลงทะเบียนแทน: <b>{school.name}</b> · ตรวจสอบโรงเรียนก่อนบันทึก</p>}
        <p className="mt-1 text-xs text-slate-500">รุ่นนี้มีทั้งหมด {currentEvents.length} รายการ · สมัครแบบรายบุคคล {activeIndividual.length} รายการ · สมัครแบบทีม {teamEvents.length} รายการ</p>
        {existingAthletes.length>0&&<label className="mt-3 block text-sm">เลือกนักกีฬาจากใบสมัครเดิม (ถ้ามี)
          <select className={`${control} mt-1 w-full`} value={chosenAthlete} onChange={e=>{setChosenAthlete(e.target.value);markDirty(true);if(e.target.value===''){setFullName('');setStudentCode('');setSelected([]);return;}const p=existingAthletes[Number(e.target.value)];if(!p)return;const m=p.full_name.match(/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)/);setPrefix(m?.[0]||'เด็กชาย');setFullName(p.full_name.replace(/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)\s*/,''));setStudentCode(p.student_code||'');setSelected([]);}}><option value="">— นักกีฬาใหม่ —</option>{existingAthletes.map((p,i)=><option key={i} value={i}>{p.full_name}{p.student_code?` (${p.student_code})`:''}</option>)}</select></label>}
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <label className="text-sm">คำนำหน้า<select className={`${control} mt-1 w-full`} value={prefix} onChange={e=>{setPrefix(e.target.value);setSelected([]);markDirty(true);}}>{['เด็กชาย','เด็กหญิง','นาย','นางสาว'].map(v=><option key={v}>{v}</option>)}</select></label>
          <label className="text-sm">ชื่อ–นามสกุล<input className={`${control} mt-1 w-full`} value={fullName} maxLength={180} onChange={e=>{setFullName(e.target.value);setSelected([]);markDirty(true);}} required/></label>
          <label className="text-sm">รหัสนักเรียน (ถ้ามี)<input className={`${control} mt-1 w-full`} value={studentCode} maxLength={40} onChange={e=>{setStudentCode(e.target.value);setSelected([]);markDirty(true);}}/></label>
          <label className="text-sm">ครูผู้ควบคุมทีม<input className={`${control} mt-1 w-full`} value={coachName} maxLength={180} onChange={e=>{setCoachName(e.target.value);markDirty(true);}} required/></label>
          <label className="text-sm">โทรศัพท์ผู้ควบคุม<input className={`${control} mt-1 w-full`} type="tel" value={coachPhone} maxLength={20} onChange={e=>{setCoachPhone(e.target.value);markDirty(true);}} required/></label>
          <details className="sm:col-span-3 rounded-lg border border-blue-100 p-2"><summary className="cursor-pointer text-sm font-medium">เพิ่มครูผู้ควบคุมอีก 1–2 คน (ถ้ามี)</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2"><label className="text-sm">ชื่อผู้ควบคุมคนที่ 2<input className={`${control} mt-1 w-full`} value={coach2Name} onChange={e=>{setCoach2Name(e.target.value);markDirty(true);}}/></label>
            <label className="text-sm">โทรศัพท์คนที่ 2<input className={`${control} mt-1 w-full`} type="tel" value={coach2Phone} onChange={e=>{setCoach2Phone(e.target.value);markDirty(true);}}/></label>
            <label className="text-sm">ชื่อผู้ควบคุมคนที่ 3<input className={`${control} mt-1 w-full`} value={coach3Name} onChange={e=>{setCoach3Name(e.target.value);markDirty(true);}}/></label>
            <label className="text-sm">โทรศัพท์คนที่ 3<input className={`${control} mt-1 w-full`} type="tel" value={coach3Phone} onChange={e=>{setCoach3Phone(e.target.value);markDirty(true);}}/></label></div>
          </details>
        </div>
        <fieldset className="mt-4"><legend className="font-bold">เลือกรายการแข่งขันประเภทบุคคล ({activeIndividual.length} รายการ)</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">
          {activeIndividual.map(e=><label key={e.id} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${existingInSelected.has(e.id)?'bg-slate-100 text-slate-500':'border-blue-100 bg-white'}`}><input type="checkbox" className="mt-0.5" checked={selected.includes(e.id)} disabled={existingInSelected.has(e.id)||busy} onChange={ev=>{setSelected(xs=>ev.target.checked?[...xs,e.id]:xs.filter(id=>id!==e.id));markDirty(true);}}/><span>{e.sport_name.replace(/^กรีฑา\s*/,'')} <small className="block text-xs text-slate-500">{existingInSelected.has(e.id)?'สมัครแล้ว':e.status}</small></span></label>)}
        </div></fieldset>
        {teamEvents.length>0&&<section aria-label="รายการแข่งขันประเภททีม" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <h4 className="font-bold text-amber-950">วิ่งผลัด / รายการทีม ({teamEvents.length} รายการ)</h4>
          <p className="mt-1 text-xs text-amber-900">รายการเหล่านี้ต้องสมัครด้วยแบบฟอร์มทีม ระบุสมาชิกตามกติกา จึงไม่ใช้ช่องติ๊กสมัครนักกีฬารายบุคคล</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {teamEvents.map(e=><div key={e.id} className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm text-amber-950"><span className="font-semibold">{e.sport_name.replace(/^กรีฑา\s*/,'')}</span><small className="block text-xs text-slate-500">{e.status} · สมัครเป็นทีม</small></div>)}
          </div>
          {onOpenStandardRegistration
            ? <button type="button" onClick={openStandardRegistration} className="mt-3 inline-flex rounded-lg border border-amber-400 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-amber-100">ไปลงทะเบียนนักกีฬาเพื่อสมัครวิ่งผลัด →</button>
            : <button type="button" onClick={openStandardRegistration} className="mt-3 inline-flex rounded-lg border border-amber-400 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-amber-100">ไปเมนูลงทะเบียนนักกีฬาเพื่อสมัครวิ่งผลัด →</button>}
        </section>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="submit" className={button} disabled={busy||!selected.length}>{busy?'กำลังบันทึก...':`บันทึก ${selected.length} รายการ`}</button>
          {teamEvents.length>0&&onSavedAndOpenRelay&&<button type="submit" data-after-save="relay" className="rounded-lg border border-blue-500 bg-blue-50 px-4 py-2 text-sm font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50" disabled={busy||!selected.length}>บันทึกและไปสมัครวิ่งผลัด →</button>}
          <span className="text-xs text-slate-500">ระบบจะไปหน้าวิ่งผลัดต่อเมื่อบันทึกรายการเดี่ยวสำเร็จเท่านั้น</span>
        </div>
      </form>}
    </section>
    <RegisteredSchoolsList events={currentEvents.filter(e=>e.status!=="draft")} busy={busy}/>
    {portalTarget&&school&&printPages.length>0&&createPortal(<div className="ath-print-area ath-school-print-area" aria-label="ใบแยกประเภทโรงเรียน">
      {printPages.map(page=><article className="ath-school-sheet" key={page.key}>
        <h2>ใบแยกประเภทนักกรีฑา</h2><p className="ath-school-center">กีฬากลุ่มโรงเรียนมัธยมศึกษาจังหวัดพะเยา ครั้งที่ 30 · ประจำปี 2569</p>
        <p className="ath-school-center">{groupTitle} · {school.name}</p>
        <table><thead><tr><th style={{width:30}}>ที่</th><th style={{width:145}}>ชื่อ–สกุล</th>{page.columns.map(e=><th key={e.id} className="ath-school-event-header">{e.sport_name.replace(/^กรีฑา\s*/,'')}</th>)}</tr></thead><tbody>
          {Array.from({length:Math.max(15,page.rows.length)},(_,i)=>{const r=page.rows[i];return <tr key={i}><td>{page.rowOffset+i+1}</td><td className="ath-school-athlete-name">{r?.name||''}</td>{page.columns.map(e=><td key={e.id}>{r?.events.has(e.id)?'✓':''}</td>)}</tr>;})}
        </tbody></table>
        <p className="ath-school-signature">ตราประทับโรงเรียน (ถ้ามี) &nbsp;&nbsp;&nbsp; ลงชื่อ .......................................................... ผู้รับรองข้อมูล</p>
        <p className="ath-school-signature">( {school.director_name||'..........................................................'} )</p>
        <p className="ath-school-footnote">พิมพ์จากข้อมูลใบสมัครในระบบ ณ {thaiDate()} · ตรวจสอบรายชื่อนักกีฬาและรายการก่อนลงนาม · หน้า {page.page}/{page.total}</p>
      </article>)}
    </div>, portalTarget)}
  </>;
}
