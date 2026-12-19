'use client';
import { registrationAlert, registrationInvalid } from "@/lib/group-sports/sports-dialog";
import RegisteredSchoolsList from "@/components/group-sports/RegisteredSchoolsList";
import {RegistrationEntrySearch,useRegistrationEntrySearch,useSelectedSchoolEntries,readRegistrationEntries} from '@/components/group-sports/RegistrationEntrySearch';
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";
import Link from 'next/link';
import {useEffect,useState,type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';
import ThaiDatePicker from '@/components/group-sports/ThaiDatePicker';
import FootballPhotoPicker from '@/components/group-sports/FootballPhotoPicker';
import AthletePhotoManager from '@/components/group-sports/AthletePhotoManager';
import {uploadAthletePhoto} from '@/lib/group-sports/rov-photos';
import {TT_CONFIG,type TTCode} from '@/lib/group-sports/tabletennis-config';
import {blankPlayer,blankStaff,staffRoles,validatePlayers,downloadTemplate,readExcel,thaiBirth,sexOf,type TTPlayer,type TTStaff,type TTDetails} from '@/lib/group-sports/tt-official-form';
const ctl='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const btn='rounded-lg bg-[#0755ce] px-4 py-2 text-sm font-bold text-white disabled:opacity-50';
const outline='rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-900 disabled:opacity-50';
const panel='rounded-xl border border-blue-200 bg-white p-4 space-y-3';
const msg=(e:unknown)=>e&&typeof e==='object'&&'message'in e?String(e.message):String(e);
type School={id:string;name:string};
export default function TableTennisRegistration({eventId,status,code}:{eventId:string;status:string;code:TTCode}){
 const count=TT_CONFIG[code].players;
 const [schools,setSchools]=useState<School[]>([]),[schoolId,setSchoolId]=useState(''),[logged,setLogged]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[admin,setAdmin]=useState(false),[revision,setRevision]=useState(0);
 const [players,setPlayers]=useState<TTPlayer[]>(()=>Array.from({length:count},blankPlayer)),[staff,setStaff]=useState<TTStaff[]>(()=>Array.from({length:3},blankStaff)),[phone,setPhone]=useState(''),[edit,setEdit]=useState(''),[preview,setPreview]=useState<TTPlayer[]|null>(null),[saved,setSaved]=useState<TTDetails|null>(null);
 useEffect(()=>{let cancel=false;void(async()=>{setLoading(true);try{const auth=await supabase.auth.getUser();if(cancel)return;setLogged(!!auth.data.user);if(!auth.data.user)return;const e=await supabase.from('sports_events').select('competition_id').eq('id',eventId).single();if(e.error)throw e.error;const comp=e.data.competition_id;const [sc,roles,a,t]=await Promise.all([supabase.from('sports_schools').select('id,name').order('name'),supabase.from('sports_user_roles').select('role,school_id,competition_id').eq('user_id',auth.data.user.id).eq('is_active',true),supabase.rpc('sports_stage3_admin',{p_comp:comp}),supabase.from('sports_football_group_teams').select('school_name').eq('event_id',eventId)]);if(sc.error||roles.error||a.error||t.error)throw sc.error||roles.error||a.error||t.error;const eligible=(sc.data||[]).filter(s=>(t.data||[]).some(x=>x.school_name===s.name)&&(a.data===true||(roles.data||[]).some(r=>r.role==='school_manager'&&r.school_id===s.id&&(!r.competition_id||r.competition_id===comp))));if(cancel)return;setAdmin(a.data===true);setSchools(eligible);setSchoolId(prev=>eligible.some(s=>s.id===prev)?prev:(a.data===true?'':eligible[0]?.id||''));}catch(e){if(!cancel)setError(msg(e));}finally{if(!cancel)setLoading(false);}})();return()=>{cancel=true;};},[eventId]);
 const registrationSearch=useRegistrationEntrySearch(eventId,schools,logged&&!loading,false,false,revision);
 const selectedCheck=useSelectedSchoolEntries(eventId,schools,schoolId,logged&&!loading,revision);
 const entries=registrationSearch.visible;
 const existing=selectedCheck.rows.find(e=>e.school_id===schoolId);const canForm=!loading&&selectedCheck.ready&&!!schoolId&&(edit?status==='registration':['scheduled','registration','closed'].includes(status))&&(edit?existing?.id===edit&&['rejected','approved','submitted'].includes(existing.status):!existing);
 function clear(){setEdit('');setPlayers(Array.from({length:count},blankPlayer));setStaff(Array.from({length:3},blankStaff));setPhone('');setPreview(null);}
 async function getDetails(id:string){const r=await supabase.rpc('sports_tt_school_forms',{p_entry:id});if(r.error||!r.data)throw r.error||new Error('ไม่พบใบสมัครหรือไม่มีสิทธิ์');const d=(r.data as TTDetails[]).find(x=>x.id===id);if(!d||d.event_id!==eventId)throw new Error('รายการไม่ตรงรุ่น');return d;}
 async function openEntry(id:string,editing:boolean){setBusy(true);setError('');try{const d=await getDetails(id);setSaved(d);if(editing){setSchoolId(d.school_id);setEdit(id);setPlayers(Array.from({length:count},(_,i)=>d.players[i]||blankPlayer()));setStaff(Array.from({length:3},(_,i)=>d.staff[i]||blankStaff()));setPhone(d.phone);setPreview(null);}}catch(e){setError(msg(e));}finally{setBusy(false);}}
 async function save(e:FormEvent){e.preventDefault();if(busy)return;
  if(!canForm){void registrationAlert.validation("กรุณาตรวจสอบโรงเรียน รุ่น และสถานะใบสมัครอีกครั้ง");return;}
  let committed=false;
  let validating=true;
  setNotice('');
  setError('');setNotice('');try{if(preview)throw new Error('กรุณายืนยันรายชื่อ Excel ก่อน');validatePlayers(players,code);if(!staff[0].name.trim())throw new Error('กรุณาระบุชื่อผู้ฝึกสอน');if(!(await sportsConfirm('ยืนยันรายชื่อและรูปถ่ายตรงกับบุคคลทุกคน?')))return;setBusy(true);validating=false;
  const current=await readRegistrationEntries(eventId,schools,[schoolId]);if(!schools.some(s=>s.id===schoolId)||current.length>1||(!edit&&current.length)||(edit&&(current.length!==1||current[0].id!==edit)))throw new Error('ข้อมูลใบสมัครเปลี่ยนไป กรุณาค้นหาและเปิดใบสมัครเดิม');const r=await supabase.rpc(edit&&!admin?'sports_school_edit_tt_v1':'sports_tt_save_form',{p_entry:edit||null,p_event:eventId,p_school:schoolId,p_players:players.map(({full_name,birth_date})=>({full_name:full_name.trim(),birth_date})),p_staff:staff.map(s=>({name:s.name.trim()})),p_phone:phone.trim()});if(r.error)throw r.error;
  if(!r.data||typeof r.data!=="string"){
    const warning="ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ";
    setError(warning);await registrationAlert.uncertain(warning);return;
  }
  committed=true;
  const id=String(r.data);setNotice('บันทึกใบสมัครแล้ว กำลังแนบรูป');setRevision(v=>v+1);const d=await getDetails(id);setSaved(d);const failures:string[]=[];for(let i=0;i<players.length;i++){const file=players[i].photo;if(!file)continue;try{const a=d.players[i];if(!a||a.full_name!==players[i].full_name.trim())throw new Error('ลำดับชื่อไม่ตรง');await uploadAthletePhoto(id,i,a,file);}catch(e){failures.push(`${players[i].full_name}: ${msg(e)}`);}}clear();
  if(failures.length){
    const warning="แนบรูปบางรายการไม่สำเร็จ กรุณาแนบอีกครั้งจากใบสมัครเดิม";
    setNotice("บันทึกใบสมัครแล้ว");setError(warning+" · "+failures.join(" · "));
    await registrationAlert.partial(warning+"\n"+failures.join("\n"));
  }else{
    const message="บันทึกใบสมัครเรียบร้อยแล้ว";
    setNotice(message);await registrationAlert.success(message,edit?"แก้ไขใบสมัครสำเร็จ":"สมัครสำเร็จ");
  }
  }catch(e){
    const reason=e&&typeof e==="object"&&"message" in e?String(e.message):String(e);
    if(committed){
      const note="บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ";
      setNotice("");setError(note);await registrationAlert.partial(note);
    }else{
      setError(reason);
      if(validating)await registrationAlert.validation(reason);
      else await registrationAlert.failure(e);
    }
  }finally{setBusy(false);}
 }
 return <section className={panel}><h2 className="text-lg font-black">ลงทะเบียนเทเบิลเทนนิส · {TT_CONFIG[code].title}</h2><p className="text-sm text-slate-600">นักกีฬา {count} คน · เจ้าหน้าที่ไม่เกิน 3 คน · ลงได้ไม่เกิน 2 รายการต่อรุ่น · แนบรูปเพื่อพิมพ์แผงรูป</p>{error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}{notice&&<p role="status" className="rounded-lg bg-green-50 p-3">{notice}</p>}{loading?<p>กำลังตรวจสิทธิ์…</p>:!logged?<Link className="underline" href="/group-sports/login">เข้าสู่ระบบบัญชีโรงเรียน</Link>:!schools.length?<p>บัญชีนี้ไม่มีโรงเรียนที่มีสิทธิ์ในรายการนี้</p>:<><label className="block font-bold">โรงเรียน<select className={ctl} value={schoolId} disabled={!!edit||busy} onChange={e=>{clear();setSaved(null);setSchoolId(e.target.value);}}><option value="">เลือกโรงเรียน</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{status!=='registration'&&<p>ยังไม่เปิดรับสมัครหรือปิดรับสมัครแล้ว</p>}{selectedCheck.loading&&<p>กำลังตรวจใบสมัครเฉพาะโรงเรียนที่เลือก…</p>}{selectedCheck.error&&<p role="alert" className="text-red-800">ตรวจใบสมัครเดิมไม่สำเร็จ: {selectedCheck.error} <button type="button" className="underline" onClick={()=>setRevision(v=>v+1)}>ลองอีกครั้ง</button></p>}{existing&&!edit&&<p className="text-sm text-blue-900">โรงเรียนนี้มีใบสมัครแล้ว ค้นหาใบสมัครด้านล่างเพื่อเปิดใบเดิม</p>}{canForm&&<form onInvalidCapture={registrationInvalid} onSubmit={save}><fieldset disabled={busy} className="space-y-4"><label className="block">โทรศัพท์โรงเรียน / ผู้ประสานงาน<input className={ctl} type="tel" maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)}/></label><h3 className="font-bold">เจ้าหน้าที่ทีม (ไม่เกิน 3 คน)</h3><div className="grid gap-2 sm:grid-cols-3">{staff.map((s,i)=><label key={i}>{staffRoles[i]}{i===0?' *':' (ถ้ามี)'}<input required={i===0} className={ctl} maxLength={160} value={s.name} onChange={e=>setStaff(old=>old.map((v,j)=>i===j?{name:e.target.value}:v))}/></label>)}</div><div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3"><button type="button" className={btn} onClick={()=>void downloadTemplate(code).catch(e=>setError(msg(e)))}>ดาวน์โหลด Excel</button><label className="block mt-2">นำเข้ารายชื่อจาก Excel<input type="file" accept=".xlsx" className="block" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f){setPreview(null);setBusy(true);void readExcel(f,code).then(setPreview).catch(e=>setError(msg(e))).finally(()=>setBusy(false));}}}/></label>{preview&&<div>{preview.map((p,i)=><p key={i}>{p.full_name} · {thaiBirth(p.birth_date)}</p>)}<button type="button" className={outline} onClick={async ()=>{if(players.some(p=>p.photo)&&!(await sportsConfirm('แทนที่รายชื่อและล้างรูปที่ยังไม่บันทึก?')))return;setPlayers(preview);setPreview(null);}}>ใช้รายชื่อในฟอร์ม</button><button type="button" className={outline} onClick={()=>setPreview(null)}>ยกเลิก</button></div>}</div><h3 className="font-bold">รายชื่อนักกีฬา ({count} คน)</h3>{players.map((p,i)=><div className="rounded-lg border p-3 space-y-2" key={i}><b>นักกีฬาคนที่ {i+1} · {sexOf(code,i)==='M'?'ชาย':'หญิง'}</b><div className="grid gap-2 sm:grid-cols-2"><label>ชื่อ–สกุล<input required className={ctl} maxLength={160} value={p.full_name} onChange={e=>setPlayers(old=>old.map((x,j)=>i===j?{...x,full_name:e.target.value}:x))}/></label><div>วันเดือนปีเกิด (พ.ศ.)<ThaiDatePicker required className={ctl} value={p.birth_date} onChange={v=>setPlayers(old=>old.map((x,j)=>i===j?{...x,birth_date:v}:x))}/></div></div><FootballPhotoPicker label={`รูปนักกีฬาคนที่ ${i+1}`} file={p.photo} enabled={!busy} onChange={v=>setPlayers(old=>old.map((x,j)=>i===j?{...x,photo:v}:x))}/></div>)}<button type="submit" disabled={busy||!!preview} className={btn}>{busy?'กำลังบันทึก…':'ส่งใบสมัคร'}</button> <button type="button" className={outline} onClick={async ()=>{if((await sportsConfirm('ล้างข้อมูลที่ยังไม่บันทึก?')))clear();}}>ล้างแบบฟอร์ม</button></fieldset></form>}{!admin&&entries.filter(e=>e.school_id===schoolId).map(e=><SchoolLateRosterAppend key={`append:${e.id}`} entryId={e.id} onSaved={()=>setRevision(v=>v+1)}/>)}<RegistrationEntrySearch search={registrationSearch} busy={busy}/>{entries.map(e=><div key={e.id} className="flex flex-wrap justify-between gap-2 border-t pt-2"><span>{schools.find(s=>s.id===e.school_id)?.name||e.entry_name}</span><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={outline} onClick={()=>void openEntry(e.id,false)}>ดูรายชื่อ / แนบรูป</button><Link className={btn} href={`/group-sports/table-tennis/print?entry=${encodeURIComponent(e.id)}`} target="_blank" rel="noopener noreferrer">พิมพ์แผงรูป / ใบนำส่ง</Link>{status==='registration'&&['rejected','approved','submitted'].includes(e.status)&&<button type="button" disabled={busy} className={outline} onClick={()=>void openEntry(e.id,true)}>แก้ไขใบสมัคร</button>}</div></div>)}{saved&&!busy&&<section className={panel}><h3 className="font-bold">ใบสมัคร: {saved.school_name}</h3>{saved.players.some(p=>!p.birth_date)&&<p className="text-red-800">ใบสมัครเดิมยังขาดวันเกิด กรุณาติดต่อผู้ดูแล</p>}<AthletePhotoManager entryId={saved.id} athletes={saved.players}/></section>}</>}<RegisteredSchoolsList eventId={eventId} title={TT_CONFIG[code].title} busy={busy} revision={revision}/></section>;
}
import SchoolLateRosterAppend from "@/components/group-sports/SchoolLateRosterAppend";
