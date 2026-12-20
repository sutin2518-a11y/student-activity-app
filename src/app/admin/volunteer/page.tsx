"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import {supabase} from "@/lib/supabase";
import {volunteerApi,type SocialRecord,statusLabel} from "@/lib/sa43-volunteer-client";

type AdminData={year:string;records:SocialRecord[];source:"new"|"legacy";page:number;total:number};
export default function AdminVolunteerPage(){
 const [status,setStatus]=useState<"PENDING"|"APPROVED"|"REJECTED"|"ALL">("PENDING"),[source,setSource]=useState<"new"|"legacy">("new"),[page,setPage]=useState(0),[data,setData]=useState<AdminData|null>(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const generation=useRef(0);
 async function load(next=status){const n=++generation.current;setLoading(true);setData(null);setError("");
  try{const response=await volunteerApi<AdminData>("GET",{scope:"admin",status:next,source,page:String(page)});if(generation.current===n)setData(response);}catch(e){if(generation.current===n)setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}finally{if(generation.current===n)setLoading(false);}
 }
 useEffect(()=>{void load(status);return()=>{++generation.current;};},[status,source,page]);
 useEffect(()=>{let timer:ReturnType<typeof setTimeout>|undefined;const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{if(event==="SIGNED_IN"||event==="SIGNED_OUT"){clearTimeout(timer);timer=setTimeout(()=>void load(),0);}});return()=>{clearTimeout(timer);subscription.unsubscribe();};},[]);
 async function review(r:SocialRecord,newStatus:"APPROVED"|"REJECTED"){
  if(saving)return;const result=await Swal.fire({icon:"question",title:`${newStatus==="APPROVED"?"อนุมัติ":"ไม่อนุมัติ"}รายการนี้?`,text:r.activity_name,showCancelButton:true,confirmButtonText:"ยืนยัน",cancelButtonText:"ยกเลิก"});
  if(!result.isConfirmed)return;setSaving(true);
  try{await volunteerApi("PATCH",undefined,{key:r.key,status:newStatus});await load();await Swal.fire({icon:"success",title:"เปลี่ยนสถานะสำเร็จ",timer:1200,showConfirmButton:false});}
  catch(e){await Swal.fire({icon:"error",title:"ทำรายการไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}finally{setSaving(false);}
 }
 return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-800"><div className="max-w-6xl mx-auto space-y-5">
  <header className="rounded-2xl border bg-white p-6 shadow-sm"><h1 className="text-2xl font-bold text-rose-800">จัดการกิจกรรมเพื่อสังคมและสาธารณประโยชน์</h1><p className="text-sm text-slate-500 mt-1">แอดมินตรวจได้ทุกห้อง · ชั่วโมงสะสมโดยไม่ตัดสิน ผ/มผ</p>
   <div className="mt-4 flex flex-wrap gap-2"><Link className="rounded-xl bg-rose-700 text-white px-4 py-2 text-sm" style={{backgroundColor:"#9f1239",color:"#ffffff"}} href="/teacher/volunteer">บันทึกกิจกรรมรายห้อง</Link><Link className="rounded-xl bg-orange-600 text-white px-4 py-2 text-sm" style={{backgroundColor:"#c2410c",color:"#ffffff"}} href="/admin/volunteer-special">กิจกรรมพิเศษทั้งโรงเรียน</Link><Link className="rounded-xl border px-4 py-2 text-sm" href="/admin/volunteer-reports">รายงานชั่วโมงสะสม</Link><button onClick={()=>void load()} disabled={loading||saving} className="rounded-xl border px-4 py-2 text-sm">รีเฟรช</button></div>
  </header>
  <section className="rounded-2xl border bg-white p-5 shadow-sm"><div className="flex flex-wrap gap-2">{(["PENDING","APPROVED","REJECTED","ALL"] as const).map(s=><button key={s} onClick={()=>{setStatus(s);setPage(0);}} disabled={saving} className={`rounded-xl px-3 py-2 text-sm ${status===s?"bg-rose-700 text-white":"bg-slate-100"}`} style={status===s?{backgroundColor:"#9f1239",color:"#ffffff"}:{backgroundColor:"#f1f5f9",color:"#0f172a"}}>{s==="PENDING"?"รอตรวจสอบ":s==="APPROVED"?"อนุมัติแล้ว":s==="REJECTED"?"ไม่อนุมัติ":"ทั้งหมด"}</button>)}</div>
  <div className="mt-3 flex gap-2"><button onClick={()=>{setSource("new");setPage(0);}} className={`rounded-lg px-3 py-2 text-sm ${source==="new"?"bg-slate-800 text-white":"bg-slate-100"}`} style={source==="new"?{backgroundColor:"#1e293b",color:"#ffffff"}:{backgroundColor:"#f1f5f9",color:"#0f172a"}}>รายการปีปัจจุบัน</button><button onClick={()=>{setSource("legacy");setPage(0);}} className={`rounded-lg px-3 py-2 text-sm ${source==="legacy"?"bg-slate-800 text-white":"bg-slate-100"}`} style={source==="legacy"?{backgroundColor:"#1e293b",color:"#ffffff"}:{backgroundColor:"#f1f5f9",color:"#0f172a"}}>ประวัติเดิมไม่ระบุปี</button></div>
  {loading&&<p role="status" className="p-4 text-sm">กำลังโหลดรายการ...</p>}{error&&<div role="alert" className="mt-4 rounded-xl bg-rose-50 p-4 text-rose-800">{error}</div>}
  {data&&<><p className="text-sm mt-4 text-slate-500">ปีการศึกษา {data.year} · {source==="new"?"รายการใหม่":"ประวัติเดิม"}</p>
    <p className="text-xs text-slate-500 mt-1">หน้า {page+1} · แสดง {data.total? page*50+1:0}–{Math.min(data.total,(page+1)*50)} จาก {data.total} รายการ</p>
    <div className="mt-4 overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-50"><tr><th className="p-3">รหัสนักเรียน</th><th className="p-3">กิจกรรม</th><th className="p-3">วันที่</th><th className="p-3">เวลา</th><th className="p-3">สถานะ</th><th className="p-3">จัดการ</th></tr></thead><tbody className="divide-y">{data.records.map(r=><tr key={r.key}><td className="p-3">{r.student_card||"ไม่พบทะเบียนที่เชื่อม"}</td><td className="p-3"><strong>{r.activity_name}</strong>{r.legacy&&<div className="text-xs text-amber-700">รายการเดิม ไม่ระบุปี</div>}{r.evidence_url&&<a className="block text-xs text-blue-700 underline" href={r.evidence_url} target="_blank" rel="noopener noreferrer">ดูหลักฐาน</a>}</td><td className="p-3">{r.activity_date}</td><td className="p-3">{r.participated===false?"ไม่เข้าร่วม":`${Math.floor((r.approved_minutes??r.hours*60+r.minutes)/60)} ชม. ${(r.approved_minutes??r.hours*60+r.minutes)%60} นาที`}</td><td className="p-3">{statusLabel(r.status)}</td><td className="p-3"><div className="flex gap-2">{r.event_scope==="INDIVIDUAL"&&r.status!=="APPROVED"&&<button disabled={saving} onClick={()=>void review(r,"APPROVED")} className="rounded-lg bg-green-600 text-white px-3 py-2 text-xs disabled:opacity-50" style={{backgroundColor:"#15803d",color:"#ffffff"}}>อนุมัติ</button>}{r.event_scope==="INDIVIDUAL"&&r.status!=="REJECTED"&&<button disabled={saving} onClick={()=>void review(r,"REJECTED")} className="rounded-lg border border-red-300 text-red-700 px-3 py-2 text-xs disabled:opacity-50">ไม่อนุมัติ</button>}</div></td></tr>)}{data.records.length===0&&<tr><td className="p-5 text-center text-slate-500" colSpan={6}>{status==="PENDING"?"ยังไม่มีคำขอรออนุมัติ — กิจกรรมที่ครูบันทึกให้จะแสดงในแท็บอนุมัติแล้ว":"ไม่พบรายการในสถานะนี้"}</td></tr>}</tbody></table></div>
    <div className="mt-4 flex justify-end gap-2"><button disabled={page===0||saving||loading} onClick={()=>setPage(p=>p-1)} className="rounded-xl border px-4 py-2 text-sm disabled:opacity-40">ก่อนหน้า</button><button disabled={saving||loading||(page+1)*50>=data.total} onClick={()=>setPage(p=>p+1)} className="rounded-xl border px-4 py-2 text-sm disabled:opacity-40">ถัดไป</button></div>
  </>}
  </section>
 </div></main>;
}
