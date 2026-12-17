"use client";
import {SearchableSelect} from "@/components/sa/ClubChoicePicker";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
import type {ClubAccessItem} from "@/lib/sa-club-access";

type Status="PRESENT"|"ABSENT"|"LEAVE"|"LATE";
type Identity={items:ClubAccessItem[];year:string;today:string;teacherName:string;admin:boolean};
type Student={student_id:string;full_name:string;grade_level:string;classroom:string;no:number|string|null;counts:Record<Status,number>;recorded:number;missing:number};
type Report={year:string;club:ClubAccessItem;start:string;end:string;sessionCount:number;rows:Student[];unmatched:number;duplicateCollapsed:number;historicalMarks:number;invalidMarks:number};
const statuses=["PRESENT","ABSENT","LEAVE","LATE"] as const;
const label=(item:ClubAccessItem,items:ClubAccessItem[])=>items.filter(x=>x.club_name===item.club_name).length>1?`${item.club_name} · ${item.sourceTitle}`:item.club_name;
const endpoint="/api/teacher/club-attendance";
export default function ClubStudentSummary(){
  const [identity,setIdentity]=useState<Identity|null>(null),[id,setId]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(""),[report,setReport]=useState<Report|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState("");
  const seq=useRef(0),account=useRef<string|null>(null);
  async function request(params:URLSearchParams,n:number){
    const {data,error}=await supabase.auth.getSession();if(n!==seq.current)return null;
    if(error||!data.session)throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");account.current=data.session.user.id;
    const res=await fetch(endpoint+"?"+params.toString(),{headers:{Authorization:`Bearer ${data.session.access_token}`},cache:"no-store"});
    const body=await res.json().catch(()=>null);if(!res.ok||!body)throw new Error(body?.error||"โหลดข้อมูลไม่สำเร็จ");return body;
  }
  async function init(){const n=++seq.current;setLoading(true);setError("");setIdentity(null);setReport(null);setId("");try{
    const body=await request(new URLSearchParams(),n) as Identity|null;if(n!==seq.current||!body)return;setIdentity(body);setId(body.items.length===1?body.items[0].id:"");setFrom("2026-05-01");setTo(body.today);
  }catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}finally{if(n===seq.current)setLoading(false);}}
  useEffect(()=>{void init();const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{const next=session?.user.id??null;if(event==="SIGNED_OUT"||(event==="SIGNED_IN"&&account.current!==null&&account.current!==next)||event==="USER_UPDATED"){++seq.current;setIdentity(null);setReport(null);setId("");setLoading(false);setError("บัญชีเปลี่ยนแปลง กรุณาโหลดสิทธิ์ใหม่");}account.current=next;});return()=>{++seq.current;subscription.unsubscribe();};},[]);
  async function load(){const n=++seq.current;setReport(null);setError("");setLoading(true);setQuery("");try{const body=await request(new URLSearchParams({mode:"student-summary",id,from,to}),n) as Report|null;if(n===seq.current&&body)setReport(body);}catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}finally{if(n===seq.current)setLoading(false);}}
  function reset(){setReport(null);setError("");setQuery("");}
  const visible=report?.rows.filter(r=>`${r.full_name} ${r.student_id} ${r.grade_level}/${r.classroom}`.toLowerCase().includes(query.trim().toLowerCase()))??[];
  return <main className="min-h-screen bg-slate-50 p-2 sm:p-4 text-slate-800"><div className="mx-auto max-w-5xl space-y-3">
    <header className="rounded-xl bg-red-800 px-4 py-3 text-white"><Link href="/teacher/club" prefetch={false} className="text-xs underline">← กลับหน้าเช็กชื่อ</Link>{identity?.admin&&<Link href="/admin/club-attendance" prefetch={false} className="ml-4 text-xs underline">ติดตามรายวัน</Link>}<Link href="/teacher/club/evaluation" prefetch={false} className="ml-4 text-xs underline">ประเมินผล ผ/มผ</Link><h1 className="text-lg font-bold">สรุปการเข้าร่วมชุมนุมรายบุคคล</h1><p className="text-xs opacity-90">SA-39C · {identity?`${identity.teacherName} · ปี ${identity.year}`:"โรงเรียนเชียงคำวิทยาคม"}</p></header>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {!identity&&!loading&&<button onClick={()=>void init()} className="rounded-lg border bg-white px-4 py-2">โหลดสิทธิ์ใหม่</button>}
    {identity&&<section className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
      {identity.items.length===1?<h2 className="font-bold">{label(identity.items[0],identity.items)}</h2>:<label className="block text-sm font-medium">ชุมนุม<SearchableSelect label="ชุมนุม" items={[{value:"",label:"— เลือกชุมนุม —"},...identity.items.map(i=>({value:i.id,label:label(i,identity.items),search:String(i.orderNo??"")}))]} value={id} onChange={next=>{setId(next);reset();}} disabled={loading}/></label>}
      <div className="flex flex-wrap items-end gap-2"><label className="text-sm">ตั้งแต่วันที่<input type="date" value={from} min="2026-05-01" max={identity.today} disabled={loading} onChange={e=>{setFrom(e.target.value);reset();}} className="block rounded-lg border border-slate-300 p-2"/></label><label className="text-sm">ถึงวันที่<input type="date" value={to} min={from||"2026-05-01"} max={identity.today} disabled={loading} onChange={e=>{setTo(e.target.value);reset();}} className="block rounded-lg border border-slate-300 p-2"/></label><button disabled={loading||!id||!from||!to||from>to} onClick={()=>void load()} className="rounded-lg bg-red-700 px-4 py-2 text-white font-semibold disabled:opacity-40">{loading?"กำลังโหลด...":"แสดงผล"}</button></div>
      {!report&&!loading&&<p className="text-xs text-slate-500">เลือกช่วงวันที่และกดแสดงผล ไม่โหลดประวัติล่วงหน้า</p>}
    </section>}
    {loading&&<p role="status" className="text-center text-sm text-slate-500">กำลังโหลดข้อมูล...</p>}
    {report&&<section className="rounded-xl bg-white border border-slate-200 p-3 space-y-3"><div className="flex flex-wrap gap-x-5 gap-y-1 text-sm"><strong>{report.club.club_name}</strong><span>นักเรียน {report.rows.length} คน</span><span>วันที่มีการบันทึก {report.sessionCount} วัน</span></div>
    <p className="text-xs text-slate-500">สรุปจากทะเบียนปัจจุบันและผลที่บันทึกจริงเท่านั้น ไม่รวมวันที่ไม่มีการบันทึกทั้งชุมนุม และไม่ตีความสถานะที่หายไปว่าเป็นขาด ยังไม่คิดชั่วโมงหรือผล ผ/มผ</p>
    {(report.unmatched>0||report.duplicateCollapsed>0||report.historicalMarks>0||report.invalidMarks>0)&&<p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">แถวรอตรวจ {report.unmatched} · แถวซ้ำที่ตัดออก {report.duplicateCollapsed} · ผลเดิมนอกทะเบียนพร้อมใช้ {report.historicalMarks} สถานะ · สถานะไม่ถูกต้อง {report.invalidMarks} (ไม่แก้ข้อมูลต้นฉบับ)</p>}
    {!report.sessionCount&&<p className="text-sm text-amber-800">ยังไม่มีผลเช็กชื่อในช่วงวันที่นี้</p>}
    <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหาชื่อ / รหัส / ชั้น" aria-label="ค้นหานักเรียน" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
    <div className="overflow-x-auto"><table className="w-full text-sm whitespace-nowrap"><thead className="bg-slate-100"><tr>{["นักเรียน","ชั้น/ห้อง","มา","ขาด","ลา","สาย","บันทึกแล้ว","ไม่มีสถานะ"].map(x=><th key={x} className="p-2 text-left">{x}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.student_id} className="border-b border-slate-200"><td className="p-2"><strong>{r.full_name}</strong><p className="text-xs text-slate-500">{r.student_id}</p></td><td className="p-2">ม.{String(r.grade_level).replace(/^ม\.?\s*/,"")}/{r.classroom}</td>{statuses.map(s=><td key={s} className="p-2 tabular-nums">{r.counts[s]}</td>)}<td className="p-2 tabular-nums">{r.recorded}/{report.sessionCount}</td><td className="p-2 tabular-nums">{r.missing}</td></tr>)}</tbody></table>{!visible.length&&<p className="p-4 text-center text-sm text-slate-500">ไม่พบรายชื่อ</p>}</div></section>}
  </div></main>;
}
