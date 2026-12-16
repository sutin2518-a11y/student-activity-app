"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
import type {ClubAccessItem} from "@/lib/sa-club-access";

type Status="PRESENT"|"ABSENT"|"LEAVE"|"LATE";
type Student={student_id:string;full_name:string;grade_level:string;classroom:string;no:number|string|null};
type Identity={items:ClubAccessItem[];year:string;teacherName:string;admin:boolean;review:number;today:string};
type Detail={rows:Student[];marks:Record<string,Status>;revision:number;updatedAt:string|null;unmatched:number;duplicateCollapsed:number};
const statuses:Status[]=["PRESENT","ABSENT","LEAVE","LATE"];
const labels:Record<Status,string>={PRESENT:"มา",ABSENT:"ขาด",LEAVE:"ลา",LATE:"สาย"};
const colors:Record<Status,string>={PRESENT:"bg-emerald-700 text-white",ABSENT:"bg-red-700 text-white",LEAVE:"bg-amber-500 text-slate-900",LATE:"bg-blue-700 text-white"};
const label=(c:ClubAccessItem)=>c.sourceTitle!==c.club_name?`${c.club_name} · ${c.sourceTitle}`:c.club_name;
const endpoint="/api/teacher/club-attendance";
async function call(path:string,body?:unknown){
  const {data,error}=await supabase.auth.getSession();if(error||!data.session?.access_token)throw new Error("กรุณาเข้าสู่ระบบด้วย Google โรงเรียน");
  const response=await fetch(endpoint+path,{method:body?"POST":"GET",headers:{Authorization:`Bearer ${data.session.access_token}`,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
  const result=await response.json().catch(()=>null);if(!response.ok||!result)throw new Error(result?.error||"ติดต่อระบบไม่สำเร็จ");return result;
}
export default function TeacherClubPage(){
  const [identity,setIdentity]=useState<Identity|null>(null),[selected,setSelected]=useState<ClubAccessItem|null>(null),[detail,setDetail]=useState<Detail|null>(null),[date,setDate]=useState(""),[marks,setMarks]=useState<Record<string,Status>>({}),[query,setQuery]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[dirty,setDirty]=useState(false);
  const seq=useRef(0),account=useRef<string|null>(null),mounted=useRef(true),saveLock=useRef(false);
  async function load(item:ClubAccessItem,day:string){
    const n=++seq.current;setSelected(item);setDate(day);setDetail(null);setMarks({});setDirty(false);setLoading(true);setError("");setNotice("");
    try{const d=await call("?"+new URLSearchParams({id:item.id,date:day})) as Detail;if(n!==seq.current)return;setDetail(d);setMarks(d.marks);}
    catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}
    finally{if(n===seq.current)setLoading(false);}
  }
  async function refresh(){
    const n=++seq.current;setIdentity(null);setSelected(null);setDetail(null);setMarks({});setDirty(false);setLoading(true);setError("");setNotice("");
    try{const {data}=await supabase.auth.getSession();if(n!==seq.current)return;account.current=data.session?.user.id??null;const i=await call("") as Identity;if(n!==seq.current)return;setIdentity(i);setDate(i.today);if(i.items.length===1)void load(i.items[0],i.today);else setLoading(false);}
    catch(e){if(n===seq.current){setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");setLoading(false);}}
  }
  useEffect(()=>{mounted.current=true;void refresh();const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{if(event!=="SIGNED_OUT"&&event!=="SIGNED_IN"&&event!=="USER_UPDATED")return;const id=session?.user.id??null;if(id===account.current&&event!=="USER_UPDATED")return;account.current=id;++seq.current;setIdentity(null);setSelected(null);setDetail(null);setMarks({});setDirty(false);setNotice("");setError("");setTimeout(()=>{if(mounted.current)void refresh();},0);});return()=>{mounted.current=false;++seq.current;subscription.unsubscribe();};},[]);
  useEffect(()=>{if(!dirty)return;const handler=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler);},[dirty]);
  const canLeave=()=>!saving&&(!dirty||window.confirm("ยังไม่ได้บันทึกการเช็กชื่อ ต้องการออกจากรายการนี้หรือไม่?"));
  async function login(){setError("");sessionStorage.setItem("sa39-club-login","1");const {error}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:`${window.location.origin}/auth/complete`,queryParams:{prompt:"select_account"}}});if(error){sessionStorage.removeItem("sa39-club-login");setError("เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่");}}
  const rows=detail?.rows??[],done=rows.filter(r=>statuses.includes(marks[r.student_id])).length;
  async function save(){if(!detail||!selected||saveLock.current||done!==rows.length||!rows.length)return;if(!window.confirm(`ยืนยันบันทึกการเช็กชื่อ ${rows.length} คน วันที่ ${date} ?`))return;saveLock.current=true;setSaving(true);setError("");setNotice("");const n=seq.current;
    try{const result=await call("",{id:selected.id,date,revision:detail.revision,marks:rows.map(r=>({student_id:r.student_id,status:marks[r.student_id]}))});if(n!==seq.current)return;setDetail({...detail,revision:result.revision,updatedAt:result.updatedAt,marks:{...marks}});setDirty(false);setNotice(`บันทึกสำเร็จ ${result.count} คน · ครั้งที่ ${result.revision}`);}
    catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"บันทึกไม่สำเร็จ");}finally{saveLock.current=false;setSaving(false);}}
  const filtered=identity?.items.filter(c=>label(c).toLowerCase().includes(query.trim().toLowerCase()))??[];
  return <main className="min-h-screen bg-slate-50 p-3 md:p-6 text-slate-800"><div className="mx-auto max-w-6xl space-y-4">
    <header className="rounded-2xl bg-gradient-to-r from-red-900 to-red-700 p-5 text-white shadow-sm"><Link href={identity?.admin?"/admin/clubs":"/teacher"} onClick={e=>{if(!canLeave())e.preventDefault();}} className="text-xs underline">← กลับเมนูหลัก</Link><h1 className="mt-2 text-2xl font-bold">เช็กชื่อกิจกรรมชุมนุม</h1><p className="mt-1 text-sm opacity-90">SA-39A · {identity?`${identity.teacherName} · ปีการศึกษา ${identity.year}`:"โรงเรียนเชียงคำวิทยาคม"}</p><p className="mt-2 text-xs opacity-90">บันทึกรายวัน มา / ขาด / ลา / สาย · ยังไม่เปิดประเมินผล ผ/มผ</p></header>
    {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-800 text-sm">{error}</div>}
    {!identity&&!loading&&<div className="flex flex-wrap gap-2"><button onClick={()=>void login()} className="rounded-xl bg-red-700 px-4 py-3 font-bold text-white">เข้าสู่ระบบ Google Workspace</button><button onClick={()=>void refresh()} className="rounded-xl border bg-white px-4 py-3">ลองใหม่</button></div>}
    {identity&&<section className="rounded-2xl bg-white border p-4 space-y-3"><div className="flex items-center justify-between gap-2"><h2 className="font-bold">{identity.admin?"ชุมนุมที่ยืนยันกลุ่มสมัครแล้ว":"ชุมนุมที่ได้รับมอบหมาย"} ({identity.items.length})</h2>{identity.admin&&<Link href="/teacher/club/preview" onClick={e=>{if(!canLeave())e.preventDefault();}} className="text-xs text-blue-700 underline">ตรวจกลุ่มรอยืนยัน (หน้าทะเบียนเดิม)</Link>}<button disabled={saving||loading} onClick={()=>{if(canLeave())void refresh();}} className="rounded-lg border px-3 py-2 text-sm">รีเฟรช</button></div><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหาชุมนุม" className="w-full rounded-xl border p-3"/>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-auto">{filtered.map(c=><button key={c.id} disabled={saving||loading} onClick={()=>{if(canLeave())void load(c,date||identity.today);}} className={`rounded-xl border p-3 text-left text-sm font-bold ${selected?.id===c.id?"bg-red-700 text-white":"hover:bg-red-50"}`}>{label(c)}<span className="block text-xs font-normal opacity-80">ทะเบียน {c.orderNo}</span></button>)}</div>{!filtered.length&&<p className="text-sm text-slate-500">ไม่พบชุมนุมที่พร้อมเช็กชื่อ กรุณาตรวจทะเบียนและการมอบหมาย</p>}{identity.review>0&&<p className="text-xs text-amber-800">มีการมอบหมายที่ยังรอตรวจสอบ {identity.review} รายการ</p>}</section>}
    {loading&&<p role="status" className="text-center p-5 text-slate-500">กำลังโหลดข้อมูล...</p>}
    {selected&&identity&&<section className="rounded-2xl border bg-white p-4 space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-bold text-lg">{label(selected)}</h2><p className="text-sm text-slate-500">เลือกวันที่เพื่อเช็กชื่อหรือดูย้อนหลัง</p></div><label className="text-sm font-bold">วันที่ <input type="date" value={date} min="2026-05-01" max={identity.today} disabled={loading||saving} onChange={e=>{if(e.target.value&&canLeave())void load(selected,e.target.value);}} className="rounded-xl border p-2"/></label></div>
    {!loading&&!detail&&<button onClick={()=>void load(selected,date)} className="rounded-xl border px-4 py-2">โหลดรายชื่ออีกครั้ง</button>}
    {detail&&<><div className="grid grid-cols-2 sm:grid-cols-5 gap-2"><div className="rounded-xl border p-3"><p className="text-xs text-slate-500">เช็กแล้ว</p><strong>{done}/{rows.length}</strong></div>{statuses.map(s=><div key={s} className="rounded-xl border p-3"><p className="text-xs text-slate-500">{labels[s]}</p><strong>{rows.filter(r=>marks[r.student_id]===s).length}</strong></div>)}</div>
    {(detail.unmatched>0||detail.duplicateCollapsed>0)&&<p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">ทะเบียนมี {detail.unmatched} แถวรอตรวจสอบ · ตัดแถวซ้ำที่ตรงกัน {detail.duplicateCollapsed} แถว ไม่บันทึกให้รายชื่อที่ยังจับคู่ไม่ได้</p>}
    <div className="flex flex-wrap items-center gap-2"><button disabled={saving||!rows.length} onClick={()=>{if(window.confirm("กำหนดสถานะมาให้เฉพาะคนที่ยังไม่ได้เช็กชื่อใช่หรือไม่?")){setMarks(old=>({...Object.fromEntries(rows.map(r=>[r.student_id,"PRESENT" as Status])),...old}));setDirty(true);setNotice("");}}} className="rounded-xl bg-emerald-700 px-4 py-2 text-white font-bold disabled:opacity-50">มา (เฉพาะคนที่ยังไม่ได้เช็ก)</button><span className="text-xs text-slate-500">{detail.revision?`บันทึกแล้วครั้งที่ ${detail.revision}${dirty?" · มีการแก้ไขที่ยังไม่ได้บันทึก":""}`:"ยังไม่เคยบันทึกวันนี้"}</span></div>
    <div className="divide-y border rounded-xl overflow-hidden">{rows.map((r,i)=><div key={r.student_id} className="p-3 flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="font-semibold text-sm">{i+1}. {r.full_name}</p><p className="text-xs text-slate-500">{r.student_id} · ม.{String(r.grade_level).replace(/^ม\.?\s*/,"")}/{r.classroom} · เลขที่ {r.no??"–"}</p></div><div className="flex gap-1" role="group" aria-label={`สถานะ ${r.full_name}`}>{statuses.map(s=><button key={s} type="button" disabled={saving} aria-pressed={marks[r.student_id]===s} onClick={()=>{setMarks(old=>({...old,[r.student_id]:s}));setDirty(true);setNotice("");}} className={`min-w-12 rounded-lg border px-3 py-2 text-sm font-bold ${marks[r.student_id]===s?colors[s]:"bg-white text-slate-600"}`}>{labels[s]}</button>)}</div></div>)}</div>{!rows.length&&<p className="text-center text-sm text-slate-500">ไม่มีรายชื่อที่พร้อมเช็ก</p>}
    {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-800 font-bold">{notice}</p>}
    <div className="sticky bottom-0 bg-white border-t py-3 flex flex-wrap items-center gap-3"><button disabled={saving||loading||!dirty||!rows.length||done!==rows.length} onClick={()=>void save()} className="rounded-xl bg-red-700 text-white px-5 py-3 font-bold disabled:opacity-40">{saving?"กำลังบันทึก...":`บันทึกเช็กชื่อ (${done}/${rows.length})`}</button><span className="text-sm text-slate-600">{done!==rows.length?"เลือกสถานะให้ครบทุกคนก่อนบันทึก":dirty?"ยังไม่ได้บันทึกการแก้ไข":""}</span></div></>}
    </section>}
  </div></main>;
}
