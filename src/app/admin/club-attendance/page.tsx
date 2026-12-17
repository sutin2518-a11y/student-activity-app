"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";

type Item={id:string;club_name:string;sourceTitle:string|null;orderNo:string|null;saved:boolean;counts:{PRESENT:number;ABSENT:number;LEAVE:number;LATE:number};total:number;revision:number;updatedAt:string|null};
type Report={year:string;today:string;date:string;items:Item[];excludedGroups:number;unmatchedSessions:number};
const localDay=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export default function ClubAttendanceReport(){
  const [report,setReport]=useState<Report|null>(null),[date,setDate]=useState(""),[today,setToday]=useState(""),[query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[loading,setLoading]=useState(false),[error,setError]=useState("");
  const seq=useRef(0),account=useRef<string|null>(null);
  useEffect(()=>{
    const day=localDay();
    setToday(day);
    setDate(previous=>previous||day);
  },[]);
  useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{const id=session?.user.id??null;if(event==="SIGNED_OUT"||(event==="SIGNED_IN"&&account.current!==null&&id!==account.current)){++seq.current;setReport(null);setLoading(false);setError("กรุณาตรวจสอบบัญชีและกดแสดงผลใหม่");}account.current=id;});return()=>{++seq.current;subscription.unsubscribe();};},[]);
  async function load(){const n=++seq.current;setLoading(true);setReport(null);setError("");try{
    const {data,error}=await supabase.auth.getSession();if(n!==seq.current)return;if(error||!data.session)throw new Error("กรุณาเข้าสู่ระบบแอดมิน");account.current=data.session.user.id;
    const res=await fetch("/api/teacher/club-attendance?"+new URLSearchParams({mode:"daily-report",date}),{headers:{Authorization:`Bearer ${data.session.access_token}`},cache:"no-store"});
    const body=await res.json().catch(()=>null);if(!res.ok||!body)throw new Error(body?.error||"โหลดรายงานไม่สำเร็จ");if(n===seq.current)setReport(body as Report);
  }catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"โหลดรายงานไม่สำเร็จ");}finally{if(n===seq.current)setLoading(false);}}
  const items=report?.items??[],saved=items.filter(i=>i.saved).length;
  const visible=items.filter(i=>(filter==="all"||(filter==="saved"?i.saved:!i.saved))&&`${i.club_name} ${i.sourceTitle??""} ${i.orderNo??""}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <main className="mx-auto max-w-6xl space-y-4 text-slate-800 p-2 sm:p-4">
    <header className="rounded-xl bg-blue-950 text-white p-4"><Link href="/admin/clubs" prefetch={false} className="text-xs underline">← ทะเบียนชุมนุม</Link><h1 className="text-xl font-bold">ติดตามการเช็กชื่อชุมนุม</h1><p className="text-xs text-blue-100">SA-39B · รายงานรายวันจากผลที่บันทึกจริง</p><Link href="/teacher/club/summary" prefetch={false} className="inline-block mt-2 rounded-lg border border-white/60 px-3 py-2 text-sm">สรุปการเข้าร่วมรายบุคคล</Link></header>
    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3"><label className="text-sm font-medium">วันที่<input type="date" value={date} min="2026-05-01" max={report?.today||today||undefined} disabled={loading||!today} onChange={e=>{setDate(e.target.value);setReport(null);setError("");}} className="block rounded-lg border border-slate-300 p-2"/></label><button disabled={loading||!today||!date||date>today} onClick={()=>void load()} className="rounded-lg bg-blue-800 text-white px-4 py-2 font-semibold disabled:opacity-50">{loading?"กำลังโหลด...":report?"รีเฟรชผล":"แสดงผล"}</button></div>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {!report&&!loading&&!error&&<p className="text-sm text-slate-500">เลือกวันที่แล้วกดแสดงผล ระบบจะไม่ดึงรายงานล่วงหน้า</p>}
    {report&&<section className="rounded-xl border border-slate-200 bg-white p-3 space-y-3"><div className="flex flex-wrap gap-x-5 gap-y-2 text-sm"><span>กลุ่มที่จับคู่แล้ว <strong>{items.length}</strong></span><span className="text-emerald-800">บันทึกแล้ว <strong>{saved}</strong></span><span className="text-amber-800">ยังไม่มีผล <strong>{items.length-saved}</strong></span><span>สถานะที่บันทึกในกลุ่มปัจจุบัน <strong>{items.reduce((n,i)=>n+i.total,0)}</strong></span></div>
    <p className="text-xs text-slate-500">นับตามกลุ่มสมัครที่ยืนยันการจับคู่แล้ว ไม่ใช่จำนวนชุมนุมตามคำสั่งหรือจำนวนนักเรียนไม่ซ้ำ และไม่ยืนยันว่ารายชื่อปัจจุบันครบทุกคน</p>{report.excludedGroups>0&&<p className="text-xs text-amber-800">ทะเบียนที่ยังไม่พร้อมจับคู่หรือไม่มีกลุ่มสมัคร {report.excludedGroups} รายการ ไม่รวมในรายงานนี้</p>}{report.unmatchedSessions>0&&<p className="text-sm text-amber-800">พบผลเก่าไม่ตรงกับกลุ่มปัจจุบัน {report.unmatchedSessions} รายการ ไม่รวมในยอดด้านบน ข้อมูลเดิมยังอยู่</p>}
    <div className="flex flex-wrap gap-2"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหาชุมนุม" aria-label="ค้นหาชุมนุม" className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2"/><select aria-label="สถานะ" value={filter} onChange={e=>setFilter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2"><option value="all">ทุกสถานะ</option><option value="saved">บันทึกแล้ว</option><option value="pending">ยังไม่มีผล</option></select></div>
    <div className="overflow-x-auto"><table className="w-full text-sm whitespace-nowrap"><thead className="bg-slate-100 text-left"><tr>{["ชุมนุม / กลุ่มสมัคร","สถานะ","มา","ขาด","ลา","สาย","รวม","บันทึกล่าสุด"].map(t=><th key={t} className="p-2">{t}</th>)}</tr></thead><tbody>{visible.map(i=><tr key={i.id} className="border-b border-slate-200"><td className="p-2"><strong>{i.club_name}</strong>{i.sourceTitle!==i.club_name&&<p className="text-xs text-slate-500">{i.sourceTitle}</p>}</td><td className={`p-2 ${i.saved?"text-emerald-800":"text-amber-800"}`}>{i.saved?"บันทึกแล้ว":"ยังไม่มีผล"}</td>{(["PRESENT","ABSENT","LEAVE","LATE"] as const).map(s=><td className="p-2 tabular-nums" key={s}>{i.saved?i.counts[s]:"–"}</td>)}<td className="p-2 tabular-nums">{i.saved?i.total:"–"}</td><td className="p-2">{i.updatedAt?new Date(i.updatedAt).toLocaleString("th-TH",{timeZone:"Asia/Bangkok",dateStyle:"short",timeStyle:"short"}):"–"}</td></tr>)}</tbody></table>{!visible.length&&<p className="p-4 text-center text-slate-500">ไม่พบรายการ</p>}</div></section>}
  </main>;
}
