"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import Swal from "sweetalert2";
import {supabase} from "@/lib/supabase";
import {volunteerApi,type SocialRecord,timeText,todayThailand,statusLabel} from "@/lib/sa43-volunteer-client";

type StudentData={year:string;student:{card:string;name:string;grade:string;room:string};records:SocialRecord[];totalMinutes:number;legacyNotIncluded:boolean};
const SCRIPT="https://script.google.com/macros/s/AKfycbyh7rvOidqQd93BJ1hcbr2XTpApqBkYc-SG5V0aS76xV1njVdji9mu1vYKN1bRfv_vg/exec";
async function uploadImage(file:File):Promise<string>{
  if(!file.type.startsWith("image/")||file.size>5*1024*1024)throw Error("แนบได้เฉพาะรูปไม่เกิน 5 MB");
  const bytes=await new Promise<string>((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(",")[1]);fr.onerror=()=>rej(Error("อ่านรูปไม่สำเร็จ"));fr.readAsDataURL(file);});
  const response=await fetch(SCRIPT,{method:"POST",body:JSON.stringify({fileData:bytes,fileName:`volunteer_${Date.now()}_${file.name}`,mimeType:file.type})});
  const result=await response.json().catch(()=>null);
  if(!response.ok||result?.status!=="success"||typeof result.url!=="string"||!/^https:\/\//.test(result.url))throw Error("อัปโหลดหลักฐานไม่สำเร็จ ยังไม่ได้บันทึกกิจกรรม");
  return result.url;
}
export default function StudentVolunteerPage(){
 const [data,setData]=useState<StudentData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[saving,setSaving]=useState(false);
 const [activity,setActivity]=useState(""),[day,setDay]=useState(todayThailand()),[hours,setHours]=useState(1),[minutes,setMinutes]=useState(0),[description,setDescription]=useState(""),[file,setFile]=useState<File|null>(null);
 const generation=useRef(0);
 const submitEvent=useRef<{fingerprint:string;key:string}|null>(null);
 async function load(){const id=++generation.current;setLoading(true);setError("");setData(null);
   try{const result=await volunteerApi<StudentData>("GET",{scope:"student"});if(id===generation.current)setData(result);}catch(e){if(id===generation.current)setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}finally{if(id===generation.current)setLoading(false);}
 }
 useEffect(()=>{void load();let timeout:ReturnType<typeof setTimeout>|undefined;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event)=>{if(event==="SIGNED_IN"||event==="SIGNED_OUT"){clearTimeout(timeout);timeout=setTimeout(()=>void load(),0);}});
  return()=>{++generation.current;clearTimeout(timeout);subscription.unsubscribe();};
 },[]);
 async function submit(e:FormEvent){e.preventDefault();if(saving||!data)return;setSaving(true);
  try{const fingerprint=JSON.stringify([activity,day,hours,minutes,description,file?.name,file?.size,file?.lastModified]);
   if(submitEvent.current?.fingerprint!==fingerprint)submitEvent.current={fingerprint,key:crypto.randomUUID()};
   const event_key=submitEvent.current!.key;
   const evidence_url=file?await uploadImage(file):"";
   await volunteerApi("POST",undefined,{event_key,activity_name:activity,activity_date:day,hours,minutes,description,evidence_url});
   await Swal.fire({icon:"success",title:"ส่งกิจกรรมสำเร็จ",text:"บันทึกแล้ว รอครูที่ปรึกษาตรวจสอบ",confirmButtonColor:"#b91c1c"});
   submitEvent.current=null;setActivity("");setHours(1);setMinutes(0);setDescription("");setFile(null);await load();
  }catch(e){await Swal.fire({icon:"error",title:"บันทึกไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}finally{setSaving(false);}
 }
 const current=data?.records.filter(r=>!r.legacy)||[];const old=data?.records.filter(r=>r.legacy)||[];
 return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-800"><div className="mx-auto max-w-5xl space-y-5">
   <header className="rounded-2xl bg-white p-6 shadow-sm border border-rose-100"><h1 className="text-2xl font-bold text-rose-800">กิจกรรมเพื่อสังคมและสาธารณประโยชน์</h1>
   <p className="text-sm text-slate-500 mt-1">บันทึกกิจกรรมและชั่วโมงสะสม · ยังไม่ประเมินผ่าน/ไม่ผ่าน</p>
   {data&&<div className="mt-4 flex flex-wrap items-center gap-3"><span className="font-semibold">{data.student.name} · ม.{data.student.grade}/{data.student.room}</span><span className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">ปี {data.year} · ชั่วโมงอนุมัติ {timeText(data.totalMinutes)}</span></div>}
   </header>
   {loading&&<p role="status" className="rounded-xl bg-white p-5">กำลังตรวจสอบบัญชีและรายการกิจกรรม...</p>}
   {error&&<div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800">{error} <button className="underline ml-2" onClick={()=>void load()}>ลองใหม่</button></div>}
   {data&&<div className="grid gap-5 lg:grid-cols-[340px_1fr]">
    <form onSubmit={submit} className="rounded-2xl border bg-white p-5 space-y-4 shadow-sm h-fit"><h2 className="font-semibold">+ บันทึกกิจกรรมใหม่</h2>
     <label className="block text-sm">ชื่อกิจกรรม *<input required minLength={2} maxLength={200} value={activity} onChange={e=>setActivity(e.target.value)} className="mt-1 w-full rounded-lg border p-3" placeholder="เช่น บำเพ็ญประโยชน์ในชุมชน"/></label>
     <label className="block text-sm">วันที่ทำกิจกรรม *<input required type="date" max={todayThailand()} value={day} onChange={e=>setDay(e.target.value)} className="mt-1 w-full rounded-lg border p-3"/></label>
     <div className="grid grid-cols-2 gap-3"><label className="text-sm">ชั่วโมง<input required type="number" min={0} max={24} value={hours} onChange={e=>setHours(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-3"/></label><label className="text-sm">นาที<input required type="number" min={0} max={59} value={minutes} onChange={e=>setMinutes(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-3"/></label></div>
     <label className="block text-sm">รายละเอียด<textarea rows={3} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)} className="mt-1 w-full rounded-lg border p-3"/></label>
     <label className="block text-sm">รูปหลักฐาน (ไม่บังคับ)<input type="file" accept="image/*" onChange={e=>setFile(e.target.files?.[0]||null)} className="mt-1 block w-full text-xs"/></label>
     <button disabled={saving} className="w-full rounded-xl bg-rose-700 py-3 text-white font-semibold disabled:opacity-50">{saving?"กำลังบันทึก...":"ส่งให้ครูตรวจสอบ"}</button>
    </form>
    <section className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="font-semibold">ประวัติปีการศึกษา {data.year}</h2>
     <p className="mt-1 text-xs text-slate-500">นับเฉพาะรายการที่อนุมัติแล้วในปีปัจจุบัน ไม่ใช่ผลการประเมิน</p>
     <div className="mt-4 space-y-3">{current.length===0?<p className="text-sm text-slate-500">ยังไม่มีรายการในปีการศึกษานี้</p>:current.map(r=><div key={r.key} className="rounded-xl border p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{r.activity_name}</strong><span className="text-sm">{statusLabel(r.status)}</span></div><p className="mt-1 text-sm text-slate-600">{r.activity_date} · {r.hours} ชม. {r.minutes} นาที</p><p className="text-sm">{r.description}</p>{r.evidence_url&&<a className="text-xs text-blue-700 underline" href={r.evidence_url} target="_blank" rel="noopener noreferrer">ดูหลักฐาน</a>}</div>)}</div>
     {old.length>0&&<div className="mt-6 border-t pt-4"><h3 className="font-semibold">ประวัติเดิมที่ไม่ระบุปีการศึกษา ({old.length} รายการ)</h3><p className="text-xs text-amber-700">เก็บรักษาไว้ แต่ไม่นำมารวมกับชั่วโมงสะสมปีปัจจุบัน</p><div className="mt-2 max-h-56 overflow-auto space-y-2">{old.map(r=><p key={r.key} className="rounded-lg bg-slate-50 p-3 text-sm">{r.activity_name} · {r.hours} ชม. {r.minutes} นาที · {statusLabel(r.status)}</p>)}</div></div>}
    </section>
   </div>}
 </div></main>;
}
