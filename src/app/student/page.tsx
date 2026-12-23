"use client";
import {saAlert} from "@/lib/sa-dialog";


import React,{useState,useEffect} from "react";
import {myAccount,type Identity} from "@/lib/sa-accounts";
import {supabase} from "@/lib/supabase";
import Link from "next/link";
import {gradeNumber} from "@/lib/student-dashboard/normalize";

export default function StudentDashboardPage() {
  const [info,setInfo]=useState<Identity|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true,n=0;
    async function load(){
      const current=++n;
      try{const student=await myAccount();if(active&&current===n){setInfo(student);setError("")}}
      catch(e){if(active&&current===n){setInfo(null);setError(e instanceof Error?e.message:"ตรวจสอบบัญชีไม่ได้")}}
    }
    let owner:string|null|undefined;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const sub=supabase.auth.onAuthStateChange((event,session)=>{
      const id=session?.user.id??null;
      if(id===owner && event!=="USER_UPDATED")return;
      owner=id; ++n; clearTimeout(timer); setInfo(null);setError("");
      if(!id){setError("กรุณาเข้าสู่ระบบ");return;}
      timer=setTimeout(()=>{if(active)void load()},0);
    });
    return()=>{active=false;++n;clearTimeout(timer);sub.data.subscription.unsubscribe()};
  },[]);
  if(!info)return <main className="p-8 text-center">{error||"กำลังตรวจสอบทะเบียนนักเรียน…"}{error&&<a className="block p-4 text-red-800 underline" href="/login">เข้าสู่ระบบอีกครั้ง</a>}</main>;
  return (
    <div className="min-h-screen bg-slate-100 font-sans p-4 md:p-8 flex flex-col justify-between">
      <div className="max-w-5xl mx-auto w-full space-y-6">
        {/* ส่วนหัว Header */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-rose-100 text-rose-700 rounded-full text-xs font-bold">
                นักเรียน
              </span>
              <span className="text-xs text-slate-400 font-medium">
                โรงเรียนเชียงคำวิทยาคม
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-800 mt-2">
              ศูนย์รวมกิจกรรมพัฒนาผู้เรียน
            </h1><p className="mt-3 font-semibold">{info.name}</p><p className="text-sm text-slate-600">{info.grade}/{info.room} · เลขที่ {info.number??"–"} · {info.code}@chiangkham.ac.th</p>
          </div>
          <button className="rounded-xl border px-4 py-2 text-sm" onClick={async()=>{const {error}=await supabase.auth.signOut({scope:"local"});if(error){await saAlert("ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง");return}window.location.replace("/login")}}>ออกจากระบบ</button>
        </div>

        <Link href="/student/dashboard" prefetch={false} className="flex min-h-20 items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-900 px-5 py-4 text-white shadow-sm hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
          <span><strong className="block text-lg">📊 ภาพรวมกิจกรรมของฉัน</strong><span className="mt-1 block text-sm text-emerald-50">ตรวจสอบชุมนุม จิตอาสา ผลประเมิน และเครื่องแบบเฉพาะ ม.ต้น</span></span><span aria-hidden="true">›</span>
        </Link>

        {/* การ์ดเมนูกิจกรรม 3 หมวด (กดคลิกได้ทั้งกล่อง) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* การ์ดที่ 1: ชุมนุม */}
          <Link
            href="/student/club" prefetch={false}
            className="bg-red-600 hover:bg-red-700 rounded-3xl p-6 text-white shadow-md flex flex-col justify-between h-64 relative overflow-hidden group hover:shadow-xl transition transform hover:-translate-y-1 cursor-pointer"
          >
            <div>
              <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center text-2xl mb-4">
                👥
              </div>
              <h2 className="text-xl font-bold mb-1">กิจกรรมชุมนุม</h2>
              <p className="text-xs text-red-100 font-normal">
                เลือกและลงทะเบียนกิจกรรมชุมนุมประจำภาคเรียน
              </p>
            </div>
            <div className="inline-flex items-center justify-end gap-1 text-xs font-bold text-white group-hover:underline mt-auto">
              เข้าสู่หน้ากิจกรรม ➔
            </div>
          </Link>

          {/* การ์ดที่ 2: กิจกรรมเครื่องแบบ */}
          {(() => { const grade=gradeNumber(info.grade); return grade!==null && grade>=1 && grade<=3; })() && <Link
            href="/student/dashboard#uniform"
            className="bg-blue-600 hover:bg-blue-700 rounded-3xl p-6 text-white shadow-md flex flex-col justify-between h-64 relative overflow-hidden group hover:shadow-xl transition transform hover:-translate-y-1 cursor-pointer"
          >
            <div>
              <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center text-2xl mb-4">
                🎓
              </div>
              <h2 className="text-xl font-bold mb-1">กิจกรรมเครื่องแบบ</h2>
              <p className="text-xs text-blue-100 font-normal">
                ตรวจสอบสังกัด การเช็กชื่อ และผลประเมินเครื่องแบบ (เฉพาะ ม.ต้น)
              </p>
            </div>
            <div className="inline-flex items-center justify-end gap-1 text-xs font-bold text-white group-hover:underline mt-auto">
              เข้าสู่หน้ากิจกรรม ➔
            </div>
          </Link>}

          {/* การ์ดที่ 3: กิจกรรมเพื่อสังคมฯ */}
          <Link
            href="/student/volunteer"
            className="bg-emerald-600 hover:bg-emerald-700 rounded-3xl p-6 text-white shadow-md flex flex-col justify-between h-64 relative overflow-hidden group hover:shadow-xl transition transform hover:-translate-y-1 cursor-pointer"
          >
            <div>
              <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center text-2xl mb-4">
                🌱
              </div>
              <h2 className="text-xl font-bold mb-1">
                กิจกรรมเพื่อสังคมและสาธารณประโยชน์
              </h2>
              <p className="text-xs text-emerald-100 font-normal">
                สรุปสถิติจิตอาสาสะสม และคลังภาพกิจกรรมจิตอาสา
              </p>
            </div>
            <div className="inline-flex items-center justify-end gap-1 text-xs font-bold text-white group-hover:underline mt-auto">
              เข้าสู่หน้ากิจกรรม ➔
            </div>
          </Link>
        </div>

        {/* ปุ่มย้อนกลับ */}
        <div className="text-center pt-4">
          <Link
            href="/"
            className="text-xs font-bold text-slate-500 hover:text-slate-800 transition"
          >
            ← กลับไปหน้าหลักโรงเรียน
          </Link>
        </div>
      </div>
    </div>
  );
}