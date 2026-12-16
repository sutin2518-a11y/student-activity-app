"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { activityPreview, ActivityPreviewError } from "@/lib/sa-activity-preview-client";
import type { ClubAccessItem } from "@/lib/sa-club-access";

type Student = {id:string|number;student_id:string;full_name:string;grade_level:string;classroom:string;no:number|string|null};
type Identity = {teacherName:string;year:string;items:ClubAccessItem[];review:number;accessMode:"ADMIN_ALL"|"TEACHER_ASSIGNED"|"TEACHER_PENDING";onboardingPending?:boolean;hasAssignment?:boolean};
type Roster = {rows:Student[];unmatched:number;duplicateCollapsed:number;matchedRosterCount:number};
const gradeOf=(v:unknown)=>String(v??"").trim().replace(/^ม\.?\s*/,"");
const labelOf=(c:ClubAccessItem)=>c.sourceTitle===null?`${c.club_name} (ยังไม่มีกลุ่มที่ยืนยัน)`:
  !c.mappingApproved?`${c.club_name} (รอตรวจการจับคู่)`:
  c.sourceTitle!==c.club_name?`${c.club_name} · ${c.sourceTitle}`:c.club_name;

export default function TeacherClubPage(){
  const [identity,setIdentity]=useState<Identity|null>(null);
  const [selected,setSelected]=useState<ClubAccessItem|null>(null);
  const [roster,setRoster]=useState<Roster|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [needsLogin,setNeedsLogin]=useState(false);
  const [query,setQuery]=useState("");
  const [gradeFilter,setGradeFilter]=useState("ALL");
  const [roomFilter,setRoomFilter]=useState("ALL");
  const identitySeq=useRef(0), rosterSeq=useRef(0);
  async function loadRoster(item:ClubAccessItem){
    const seq=++rosterSeq.current;
    setSelected(item);setRoster(null);setGradeFilter("ALL");setRoomFilter("ALL");setLoading(true);setError("");
    try{
      const result=await activityPreview("CLUB",item.id) as Roster;
      if(seq!==rosterSeq.current)return;
      if(!Array.isArray(result.rows))throw new Error("ข้อมูลรายชื่อนักเรียนไม่ถูกต้อง");
      setRoster(result);
    }catch(e){if(seq===rosterSeq.current){setError(e instanceof Error?e.message:"โหลดรายชื่อไม่สำเร็จ");setNeedsLogin(e instanceof ActivityPreviewError&&e.status===401);}}
    finally{if(seq===rosterSeq.current)setLoading(false);}
  }
  async function refresh(){
    const seq=++identitySeq.current;++rosterSeq.current;
    setIdentity(null);setSelected(null);setRoster(null);setLoading(true);setError("");setNeedsLogin(false);setQuery("");
    try{
      const result=await activityPreview("CLUB") as Identity;
      if(seq!==identitySeq.current)return;
      if(!Array.isArray(result.items))throw new Error("ข้อมูลสิทธิ์ชุมนุมไม่ถูกต้อง");
      setIdentity(result);
      if(result.items.length===1&&result.accessMode==="TEACHER_ASSIGNED")void loadRoster(result.items[0]);
      else setLoading(false);
    }catch(e){if(seq===identitySeq.current){setError(e instanceof Error?e.message:"โหลดข้อมูลไม่สำเร็จ");setNeedsLogin(e instanceof ActivityPreviewError&&e.status===401);setLoading(false);}}
  }
  useEffect(()=>{
    void refresh();
    let timer:ReturnType<typeof setTimeout>|undefined;
    const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{
      if(event!=="SIGNED_OUT"&&event!=="SIGNED_IN"&&event!=="USER_UPDATED")return;
      ++identitySeq.current;++rosterSeq.current;clearTimeout(timer);
      setIdentity(null);setSelected(null);setRoster(null);setError("");setNeedsLogin(event==="SIGNED_OUT");setLoading(event!=="SIGNED_OUT");
      if(event!=="SIGNED_OUT")timer=setTimeout(()=>void refresh(),0);
    });
    return()=>{++identitySeq.current;++rosterSeq.current;clearTimeout(timer);subscription.unsubscribe();};
  },[]);
  const admin=identity?.accessMode==="ADMIN_ALL";
  const items=identity?.items??[];
  const filtered=items.filter(c=>labelOf(c).toLowerCase().includes(query.trim().toLowerCase()));
  const rows=roster?.rows??[];
  const grades=[...new Set(rows.map(r=>gradeOf(r.grade_level)).filter(Boolean))].sort((a,b)=>Number(a)-Number(b));
  const rooms=[...new Set(rows.filter(r=>gradeFilter==="ALL"||gradeOf(r.grade_level)===gradeFilter).map(r=>String(r.classroom??"")).filter(Boolean))].sort((a,b)=>Number(a)-Number(b));
  const shown=rows.filter(r=>(gradeFilter==="ALL"||gradeOf(r.grade_level)===gradeFilter)&&(roomFilter==="ALL"||String(r.classroom)===roomFilter));
  return <div className="min-h-screen bg-slate-50 p-3 md:p-6 text-slate-800"><main className="mx-auto max-w-6xl space-y-4">
    <header className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <Link href={admin?"/admin/clubs":identity?.onboardingPending?"/login":"/teacher"} className="text-xs font-bold text-purple-700 hover:underline">← กลับเมนูหลัก</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-bold">🧩 {admin?"ตรวจสอบรายชื่อนักเรียนชุมนุม":"ชุมนุมของฉัน"}</h1><p className="mt-1 text-sm text-slate-500">{identity?.teacherName??""}{identity?` · ปีการศึกษา ${identity.year}`:""}{admin?" · ผู้ดูแลระบบ":""}</p></div><button disabled={loading} onClick={()=>void refresh()} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold disabled:opacity-50">รีเฟรช</button></div>
      <p className="mt-3 text-xs text-slate-500">SA-35.2 · ดูรายชื่อเท่านั้น ยังไม่เปิดเช็กชื่อหรือประเมินผล</p>
    </header>
    {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {needsLogin&&<Link href="/login" className="inline-block rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white">เข้าสู่ระบบ</Link>}
    {identity&&<section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{admin?"เลือกชุมนุมหรือกลุ่มสมัคร":"ชุมนุมที่ได้รับมอบหมาย"}</h2><span className="text-sm text-slate-500">{items.length} รายการ</span></div>
      {items.length>8&&<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหาชุมนุม" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"/>}
      {items.length>0?<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-72 overflow-auto">{filtered.map(c=><button key={c.id} onClick={()=>void loadRoster(c)} disabled={loading} className={`rounded-xl border p-3 text-left text-sm font-semibold disabled:opacity-70 ${selected?.id===c.id?"bg-purple-700 text-white border-purple-700":"bg-white border-slate-200 hover:border-purple-500"}`}><span>{labelOf(c)}</span>{c.orderNo&&<span className="block text-xs opacity-80">ทะเบียน {c.orderNo}</span>}</button>)}</div>:<p className="text-sm text-slate-500">{identity.onboardingPending?(identity.hasAssignment?"มีข้อมูลการมอบหมาย แต่บัญชีครูยังรอเปิดสิทธิ์":"ยังไม่ได้รับมอบหมายชุมนุม"):"ยังไม่มีชุมนุมที่ยืนยันการมอบหมายสำหรับบัญชีนี้ กรุณาติดต่อแอดมิน"}</p>}
      {identity.onboardingPending&&<p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">พบบัญชีในทะเบียนครูกลางแล้ว บัญชีครูใหม่ยังรอเปิดใช้งาน กรุณาติดต่อแอดมิน</p>}
      {items.length>0&&filtered.length===0&&<p className="text-sm text-slate-500">ไม่พบรายการตามคำค้น</p>}
      {!admin&&identity.review>0&&<p className="text-xs text-amber-800">มีการมอบหมาย {identity.review} รายการรอการตรวจสอบ</p>}
    </section>}
    {loading&&<p role="status" className="p-4 text-center text-sm text-slate-500">กำลังโหลดข้อมูล...</p>}
    {selected&&<section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div><h2 className="text-lg font-bold">รายชื่อนักเรียน · {labelOf(selected)}</h2>{roster&&<p className="mt-1 text-sm text-slate-500">แสดง {shown.length} / {rows.length} คน</p>}</div>
      {roster&&<>{!selected.mappingApproved&&<p className="text-xs text-amber-800">{selected.sourceTitle===null?"ยังไม่มีกลุ่มสมัครที่ยืนยันการจับคู่":"กลุ่มสมัครรอตรวจการจับคู่ (แอดมินเท่านั้น)"}</p>}
      {(grades.length>1||rooms.length>1)&&<div className="flex flex-wrap gap-2 text-sm">{grades.length>1&&<label>ระดับชั้น <select value={gradeFilter} onChange={e=>{setGradeFilter(e.target.value);setRoomFilter("ALL");}} className="rounded-lg border p-2"><option value="ALL">ทั้งหมด</option>{grades.map(g=><option key={g} value={g}>ม.{g}</option>)}</select></label>}{rooms.length>1&&<label>ห้อง <select value={roomFilter} onChange={e=>setRoomFilter(e.target.value)} className="rounded-lg border p-2"><option value="ALL">ทั้งหมด</option>{rooms.map(r=><option key={r} value={r}>{r}</option>)}</select></label>}</div>}
      {admin&&(roster.unmatched>0||roster.duplicateCollapsed>0)&&<p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">รอตรวจสอบ {roster.unmatched} แถว · แสดงรายการซ้ำในกลุ่มเดียวกันเพียงครั้งเดียว {roster.duplicateCollapsed} แถว</p>}
      {!admin&&roster.unmatched>0&&<p className="text-xs text-slate-500">มีข้อมูลบางรายการรอตรวจสอบโดยแอดมิน</p>}
      {shown.length>0?<div className="overflow-x-auto"><table className="w-full min-w-[440px] text-sm"><thead className="bg-slate-100 text-left text-slate-600"><tr>{["เลขที่","รหัสนักเรียน","ชื่อ–นามสกุล","ชั้น/ห้อง"].map(t=><th key={t} className="p-3">{t}</th>)}</tr></thead><tbody>{shown.map(r=><tr key={r.student_id} className="border-b border-slate-100"><td className="p-3">{r.no??"–"}</td><td className="p-3">{r.student_id}</td><td className="p-3 font-medium">{r.full_name}</td><td className="p-3">ม.{gradeOf(r.grade_level)}/{r.classroom}</td></tr>)}</tbody></table></div>:<p className="p-5 text-center text-sm text-slate-500">ไม่มีรายชื่อนักเรียนที่พร้อมแสดง</p>}</>}
    </section>}
  </main></div>;
}
