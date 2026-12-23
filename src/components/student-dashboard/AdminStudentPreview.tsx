"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
import StudentDashboard from "./StudentDashboard";

type StudentRow={student_id_card:string;full_name:string;grade_level:string;classroom:string;no:number|null};
export default function AdminStudentPreview(){
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState<StudentRow|null>(null);
  const [rows,setRows]=useState<StudentRow[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const controller=useRef<AbortController|null>(null);
  const search=useCallback(async()=>{
    controller.current?.abort();
    const abort=new AbortController();controller.current=abort;
    setLoading(true);setError("");setRows([]);
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session)throw new Error("กรุณาเข้าสู่ระบบผู้ดูแลระบบก่อน");
      const res=await fetch(`/api/student/dashboard?mode=preview-search&q=${encodeURIComponent(query.trim())}`,
        {headers:{Authorization:`Bearer ${session.access_token}`},cache:"no-store",signal:abort.signal});
      const body=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(body.error||"ไม่มีสิทธิ์เปิดหน้าตรวจสอบข้อมูลนักเรียน");
      if(!abort.signal.aborted)setRows(Array.isArray(body.rows)?body.rows:[]);
    }catch(e){if(!abort.signal.aborted)setError(e instanceof Error?e.message:"ค้นหาไม่สำเร็จ");}
    finally{if(!abort.signal.aborted)setLoading(false);}
  },[query]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  return <main className="mx-auto max-w-5xl space-y-4 px-3 py-5 text-slate-900">
    <div className="rounded-xl bg-blue-950 p-5 text-white">
      <Link href="/admin" className="text-sm font-bold underline">← กลับแอดมิน</Link>
      <h1 className="mt-3 text-2xl font-black">ตรวจสอบหน้ากิจกรรมของนักเรียน</h1>
      <p className="mt-1 text-sm text-blue-100">แอดมินหลัก · ใช้ค้นหานักเรียนและตรวจข้อมูลจริงในโหมดอ่านอย่างเดียว</p>
    </div>
    <form className="flex flex-wrap gap-2 rounded-xl border bg-white p-4" onSubmit={e=>{e.preventDefault();void search();}}>
      <input aria-label="ค้นหานักเรียน" className="min-w-56 flex-1 rounded-lg border border-slate-300 px-4 py-3" value={query}
        placeholder="รหัสนักเรียน หรือชื่อ-สกุล (อย่างน้อย 2 ตัวอักษร)" onChange={e=>setQuery(e.target.value)} minLength={2} maxLength={48}/>
      <button type="submit" className="rounded-lg bg-blue-800 px-5 py-3 font-bold text-white disabled:opacity-50" disabled={loading||query.trim().length<2}>ค้นหา</button>
    </form>
    {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {loading&&<p role="status">กำลังค้นหา…</p>}
    {rows.length>0&&<div className="max-h-72 overflow-auto rounded-xl border bg-white">
      {rows.map(r=><button type="button" key={r.student_id_card} onClick={()=>{setSelected(r);setRows([]);}}
        className="flex w-full flex-wrap items-center justify-between gap-2 border-b p-3 text-left text-sm hover:bg-blue-50">
        <span><strong>{r.full_name}</strong><span className="ml-2 text-slate-600">{r.student_id_card}</span></span>
        <span>ม.{r.grade_level}/{r.classroom} · เลขที่ {r.no??"—"}</span>
      </button>)}
    </div>}
    {selected&&<section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3">
        <span className="text-sm font-bold text-blue-950">กำลังดู: {selected.full_name} · รหัส {selected.student_id_card}</span>
        <button type="button" onClick={()=>setSelected(null)} className="rounded-lg border border-blue-400 bg-white px-3 py-2 text-sm">ปิดมุมมอง</button>
      </div>
      <StudentDashboard key={selected.student_id_card} previewCode={selected.student_id_card}/>
    </section>}
    {!selected&&<p className="rounded-xl border bg-slate-50 p-4 text-sm text-slate-700">เลือกนักเรียนจากผลค้นหา เพื่อดูการสมัครชุมนุม กิจกรรมเพื่อสังคมฯ และเครื่องแบบเฉพาะ ม.ต้น โดยไม่เปลี่ยนตัวตนผู้เข้าสู่ระบบ</p>}
  </main>;
}
