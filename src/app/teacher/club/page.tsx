"use client";
import {saConfirm} from "@/lib/sa-dialog";

import {openActivity,activityWrite} from "@/lib/ckw-perf/activity-open";
import {singleRead} from "@/lib/ckw-perf/pending";
import {useEffect,useRef,useState,useEffectEvent,useCallback} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
import {SearchableClubPicker} from "@/components/sa/ClubChoicePicker";
import type {ClubAccessItem} from "@/lib/sa-club-access";

type Status="PRESENT"|"ABSENT"|"LEAVE"|"LATE";
type Student={student_id:string;full_name:string;grade_level:string;classroom:string;no:number|string|null};
type Identity={items:ClubAccessItem[];year:string;teacherName:string;admin:boolean;review:number;today:string};
type Detail={rows:Student[];marks:Record<string,Status>;revision:number;updatedAt:string|null;unmatched:number;duplicateCollapsed:number};
const statuses:Status[]=["PRESENT","ABSENT","LEAVE","LATE"];
const labels:Record<Status,string>={PRESENT:"มา",ABSENT:"ขาด",LEAVE:"ลา",LATE:"สาย"};
const colors:Record<Status,string>={PRESENT:"bg-emerald-700 text-white",ABSENT:"bg-red-700 text-white",LEAVE:"bg-amber-500 text-slate-900",LATE:"bg-blue-700 text-white"};
const label=(c:ClubAccessItem,items:ClubAccessItem[])=>items.filter(x=>x.club_name===c.club_name).length>1&&c.sourceTitle?`${c.club_name} · ${c.sourceTitle}`:c.club_name;
const endpoint="/api/teacher/club-attendance";
async function call(path:string,body?:unknown,token?:string){
  if(!token){const {data,error}=await supabase.auth.getSession();if(error||!data.session?.access_token)throw new Error("กรุณาเข้าสู่ระบบด้วย Google โรงเรียน");token=data.session.access_token;}
  if(!body && path.startsWith("?initial=1")){
    const {response,data}=await openActivity(token,endpoint+path,path.includes("fresh=1"));
    if(!response.ok||!data)throw Error(data?.error||"ติดต่อระบบไม่สำเร็จ");
    return data;
  }
  const run=async()=>{
  const response=await fetch(endpoint+path,{method:body?"POST":"GET",headers:{Authorization:`Bearer ${token}`,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
  const result=await response.json().catch(()=>null);if(!response.ok||!result)throw new Error(result?.error||"ติดต่อระบบไม่สำเร็จ");return result;
  };
  return body?activityWrite(run):path.includes("fresh=1")?run():singleRead(token,endpoint+path,run);
}
import {useRouter} from "next/navigation";
export default function TeacherClubPage(){
  const router=useRouter();
  const [identity,setIdentity]=useState<Identity|null>(null),[selected,setSelected]=useState<ClubAccessItem|null>(null),[detail,setDetail]=useState<Detail|null>(null),[date,setDate]=useState(""),[marks,setMarks]=useState<Record<string,Status>>({}),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[dirty,setDirty]=useState(false);
  const seq=useRef(0),account=useRef<string|null>(null),saveLock=useRef(false);
  async function load(item:ClubAccessItem,day:string){
    const n=++seq.current;setSelected(item);setDate(day);setDetail(null);setMarks({});setDirty(false);setLoading(true);setError("");setNotice("");
    try{const d=await call("?"+new URLSearchParams({id:item.id,date:day})) as Detail;if(n!==seq.current)return;setDetail(d);setMarks(d.marks);}
    catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}
    finally{if(n===seq.current)setLoading(false);}
  }
  async function refresh(force=false){
    const n=++seq.current;setIdentity(null);setSelected(null);setDetail(null);setMarks({});setDirty(false);setLoading(true);setError("");setNotice("");
    try{const {data,error}=await supabase.auth.getSession();if(n!==seq.current)return;account.current=data.session?.user.id??null;if(error||!data.session?.access_token)throw new Error("กรุณาเข้าสู่ระบบด้วย Google โรงเรียน");const i=await call("?initial=1"+(force?"&fresh=1":""),undefined,data.session.access_token) as Identity&{initial?:Detail};if(n!==seq.current)return;setIdentity(i);setDate(i.today);if(i.items.length===1){if(i.initial){setSelected(i.items[0]);setDetail(i.initial);setMarks(i.initial.marks);setLoading(false);}else void load(i.items[0],i.today);}else setLoading(false);}
    catch(e){if(n===seq.current){setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");setLoading(false);}}
  }
  const openPage=useEffectEvent(()=>void refresh());
  const invalidate=useCallback(()=>{seq.current+=1;},[]);
  useEffect(()=>{
    let timer=setTimeout(()=>openPage(),0);
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event!=="SIGNED_OUT"&&event!=="SIGNED_IN"&&event!=="USER_UPDATED")return;
      const id=session?.user.id??null;
      if(id===account.current&&event!=="USER_UPDATED")return;
      account.current=id;
      invalidate();clearTimeout(timer);
      setIdentity(null);setSelected(null);setDetail(null);setMarks({});setDirty(false);setNotice("");setError("");
      timer=setTimeout(()=>openPage(),0);
    });
    return ()=>{clearTimeout(timer);invalidate();subscription.unsubscribe();};
  },[invalidate]);
  useEffect(()=>{if(!dirty)return;const handler=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler);},[dirty]);
  const canLeave=async ()=>!saving&&(!dirty||await saConfirm("ยังไม่ได้บันทึกการเช็กชื่อ ต้องการออกจากรายการนี้หรือไม่?"));
  const rows=detail?.rows??[],done=rows.filter(r=>statuses.includes(marks[r.student_id])).length;
  async function save(){if(!detail||!selected||saveLock.current||done!==rows.length||!rows.length)return;if(!await saConfirm(`ยืนยันบันทึกการเช็กชื่อ ${rows.length} คน วันที่ ${date} ?`))return;saveLock.current=true;setSaving(true);setError("");setNotice("");const n=seq.current;
    try{const result=await call("",{id:selected.id,date,revision:detail.revision,marks:rows.map(r=>({student_id:r.student_id,status:marks[r.student_id]}))});if(n!==seq.current)return;setDetail({...detail,revision:result.revision,updatedAt:result.updatedAt,marks:{...marks}});setDirty(false);setNotice(`บันทึกสำเร็จ ${result.count} คน · ครั้งที่ ${result.revision}`);}
    catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"บันทึกไม่สำเร็จ");}finally{saveLock.current=false;setSaving(false);}}
  return <main data-ckw-dirty={dirty} data-ckw-saving={saving} className="min-h-screen bg-slate-50 p-2 sm:p-4 text-slate-800"><div className="mx-auto max-w-4xl space-y-3">
    <header className="rounded-xl bg-red-800 px-4 py-3 text-white flex flex-wrap items-center justify-between gap-2"><div><Link href="/" onClick={async e=>{if(!dirty&&!saving)return;e.preventDefault();const url=e.currentTarget.href;if(await canLeave())router.push(url);}} className="text-xs underline">← กลับหน้าหลักระบบกิจกรรม</Link><h1 className="text-lg font-bold">เช็กชื่อชุมนุม</h1><p className="text-xs opacity-90">{identity?`${identity.teacherName} · ปี ${identity.year}`:"โรงเรียนเชียงคำวิทยาคม"}</p></div>{identity&&<div className="flex flex-wrap items-center gap-2"><Link prefetch={false} href="/teacher/club/rules" onClick={async e=>{if(!dirty&&!saving)return;e.preventDefault();const url=e.currentTarget.href;if(await canLeave())router.push(url);}} className="rounded-lg border border-white/60 px-3 py-2 text-sm">แก้เงื่อนไขรับสมัคร</Link><Link prefetch={false} href="/teacher/club/summary" onClick={async e=>{if(!dirty&&!saving)return;e.preventDefault();const url=e.currentTarget.href;if(await canLeave())router.push(url);}} className="rounded-lg border border-white/60 px-3 py-2 text-sm">สรุปการเข้าร่วม</Link><Link prefetch={false} href="/teacher/club/evaluation" onClick={async e=>{if(!dirty&&!saving)return;e.preventDefault();const url=e.currentTarget.href;if(await canLeave())router.push(url);}} className="rounded-lg border border-white/60 px-3 py-2 text-sm">ประเมินผล ผ/มผ</Link><button disabled={saving||loading} onClick={async ()=>{if(await canLeave())void refresh(true);}} className="rounded-lg border border-white/60 px-3 py-2 text-sm">รีเฟรช</button></div>}</header>
    {error&&!detail&&<div role="alert" className="rounded-lg bg-red-50 p-3 text-red-800 text-sm">{error}</div>}
    {!identity&&!loading&&<div className="flex flex-wrap gap-2"><Link prefetch={false} href="/login?activity=teacher.club" className="rounded-xl bg-red-700 px-4 py-3 font-bold text-white">เข้าสู่ระบบ Google Workspace</Link><button onClick={()=>void refresh()} className="rounded-xl border bg-white px-4 py-3">ลองใหม่</button></div>}
    {identity&&identity.items.length>1&&<div className="space-y-1"><p className="text-sm font-semibold">ชุมนุม</p><SearchableClubPicker<ClubAccessItem> key={identity.year+":"+identity.teacherName} items={identity.items} value={selected} disabled={loading||saving} allowClear={false} clearOnType={false} getKey={c=>c.id} getLabel={c=>label(c,identity.items)} getSearchText={c=>`${c.sourceTitle??""} ${c.orderNo??""}`} getHint={c=>c.orderNo?`#${c.orderNo}`:""} onChange={async c=>{if(c&&c.id!==selected?.id&&await canLeave())void load(c,date||identity.today);}}/></div>}
    {identity&&identity.items.length===0&&<p className="text-sm text-slate-500">ไม่พบชุมนุมที่พร้อมเช็กชื่อ กรุณาตรวจทะเบียนและการมอบหมาย</p>}
    {identity?.admin&&<Link href="/teacher/club/preview" onClick={async e=>{if(!dirty&&!saving)return;e.preventDefault();const url=e.currentTarget.href;if(await canLeave())router.push(url);}} className="text-xs text-blue-700 underline">ตรวจกลุ่มรอยืนยัน</Link>}
    {!!identity?.review&&<p className="text-xs text-amber-800">มีการมอบหมายที่ยังรอตรวจสอบ {identity.review} รายการ</p>}
    {loading&&<p role="status" className="text-center p-5 text-slate-500">กำลังเปิดรายชื่อและสถานะเช็กชื่อชุมนุม…</p>}
    {selected&&identity&&<section className="rounded-xl bg-white border border-slate-200 p-3 sm:p-4 space-y-3"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-bold text-lg">{label(selected,identity.items)}</h2></div><label className="text-sm font-bold">วันที่ <input type="date" value={date} min="2026-05-01" max={identity.today} disabled={loading||saving} onChange={async e=>{const v=e.target.value;if(v&&await canLeave())void load(selected,v);}} className="rounded-xl border p-2"/></label></div>
    {!loading&&!detail&&<button onClick={()=>void load(selected,date)} className="rounded-xl border px-4 py-2">โหลดรายชื่ออีกครั้ง</button>}
    {detail&&<><div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-slate-200 py-2 text-sm"><span className="font-semibold">เช็กแล้ว {done}/{rows.length}</span>{statuses.map(s=><span key={s} className="text-slate-600">{labels[s]} <strong className="text-slate-900">{rows.filter(r=>marks[r.student_id]===s).length}</strong></span>)}</div>
    {(detail.unmatched>0||detail.duplicateCollapsed>0)&&<p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">ทะเบียนมี {detail.unmatched} แถวรอตรวจสอบ · ตัดแถวซ้ำที่ตรงกัน {detail.duplicateCollapsed} แถว ไม่บันทึกให้รายชื่อที่ยังจับคู่ไม่ได้</p>}
    <div className="flex flex-wrap items-center gap-2"><button disabled={saving||!rows.length||done===rows.length} onClick={async ()=>{if(await saConfirm("กำหนดสถานะมาให้เฉพาะคนที่ยังไม่ได้เช็กชื่อใช่หรือไม่?")){setMarks(old=>({...Object.fromEntries(rows.map(r=>[r.student_id,"PRESENT" as Status])),...old}));setDirty(true);setNotice("");}}} className="rounded-xl bg-emerald-700 px-4 py-2 text-white font-bold disabled:opacity-50">มา (เฉพาะคนที่ยังไม่ได้เช็ก)</button><span className="text-xs text-slate-500">{detail.revision?`บันทึกแล้วครั้งที่ ${detail.revision}${dirty?" · มีการแก้ไขที่ยังไม่ได้บันทึก":""}`:"ยังไม่เคยบันทึกวันนี้"}</span></div>
    <div className="divide-y divide-slate-200">{rows.map((r,i)=><div key={r.student_id} className="py-2 flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="font-semibold text-sm">{i+1}. {r.full_name}</p><p className="text-xs text-slate-500">{r.student_id} · ม.{String(r.grade_level).replace(/^ม\.?\s*/,"")}/{r.classroom} · เลขที่ {r.no??"–"}</p></div><div className="flex gap-1" role="group" aria-label={`สถานะ ${r.full_name}`}>{statuses.map(s=><button key={s} type="button" disabled={saving} aria-pressed={marks[r.student_id]===s} onClick={()=>{setMarks(old=>({...old,[r.student_id]:s}));setDirty(true);setNotice("");}} className={`min-w-11 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold ${marks[r.student_id]===s?colors[s]:"bg-white text-slate-600"}`}>{labels[s]}</button>)}</div></div>)}</div>{!rows.length&&<p className="text-center text-sm text-slate-500">ไม่มีรายชื่อที่พร้อมเช็ก</p>}
    <div className="sticky bottom-0 bg-white border-t border-slate-200 py-3 flex flex-wrap items-center gap-2">{error&&<p role="alert" className="w-full text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="w-full text-sm text-emerald-800 font-bold">{notice}</p>}<button disabled={saving||loading||!dirty||!rows.length||done!==rows.length} onClick={()=>void save()} className="rounded-xl bg-red-700 text-white px-5 py-3 font-bold disabled:opacity-40">{saving?"กำลังบันทึก...":`บันทึกเช็กชื่อ (${done}/${rows.length})`}</button><span className="text-sm text-slate-600">{done!==rows.length?"เลือกสถานะให้ครบทุกคนก่อนบันทึก":dirty?"ยังไม่ได้บันทึกการแก้ไข":""}</span></div></>}
    </section>}
  </div></main>;
}
