"use client";
import {saConfirm} from "@/lib/sa-dialog";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import { SearchableSelect } from "@/components/sa/ClubChoicePicker";

type Verdict = "PASS" | "FAIL" | "PENDING";
type Room = {key:string;grade:string;room:string;count:number};
type Row = {id:string;name:string;no:number|null;normal:number;special:number;total:number;approved:number;pending:number;result:Verdict};
type Detail = {year:string;semester:number;room:Room;rows:Row[];revision:number;updatedAt:string|null;historicCount:number;legacyExcluded:boolean};
type Overview = {initial?:Detail;initialError?:string;year:string;admin:boolean;rooms:Room[];defaultSemester?:number;registryReady?:boolean};
const labels:Record<Verdict,string>={PASS:"ผ",FAIL:"มผ",PENDING:"ยังไม่ประเมิน"};
const minutes=(n:number)=>`${Math.floor(n/60)} ชม. ${n%60} นาที`;
async function api<T>(method:"GET"|"POST", query?:Record<string,string>, body?:unknown, expectedUser?:string):Promise<T>{
 const {data,error}=await supabase.auth.getSession();
 if(error||!data.session?.access_token)throw new Error("กรุณาเข้าสู่ระบบ Google Workspace");
 if(expectedUser&&expectedUser!==data.session.user.id)throw Error("บัญชีเปลี่ยน กรุณาโหลดข้อมูลใหม่");
 const search=query?`?${new URLSearchParams(query).toString()}`:"";
 const response=await fetch(`/api/teacher/volunteer-evaluation${search}`,{
  method,cache:"no-store",headers:{Authorization:`Bearer ${data.session.access_token}`,...(method==="POST"?{"Content-Type":"application/json"}:{})},
  body:method==="POST"?JSON.stringify(body):undefined,
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||"เกิดข้อผิดพลาด กรุณาลองใหม่");
 return result as T;
}
export default function VolunteerSemesterEvaluationPage(){
 const [overview,setOverview]=useState<Overview|null>(null);
 const [room,setRoom]=useState("");
 const [semester,setSemester]=useState("2");
 const [data,setData]=useState<Detail|null>(null);
 const [results,setResults]=useState<Record<string,Verdict>>({});
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [loadingRooms,setLoadingRooms]=useState(true);
 const generation=useRef(0),owner=useRef<string|null>(null);
 const receive=useCallback((next:Detail)=>{
   setData(next);setResults(Object.fromEntries(next.rows.map(r=>[r.id,r.result])) as Record<string,Verdict>);
 },[]);
 const loadRooms=useCallback(async()=>{
   const n=++generation.current;
   setLoadingRooms(true);setMessage("");
   try{
     const r=await api<Overview>("GET",{initial:"1"});
     if(n!==generation.current)return;
     const key=r.rooms[0]?.key??"",term=String(r.defaultSemester??2);
     setOverview({year:r.year,admin:r.admin,rooms:r.rooms,registryReady:r.registryReady,defaultSemester:r.defaultSemester});
     setSemester(term);setRoom(key);
     if(r.initialError)setMessage(r.initialError);
     else if(key){
       const initial=r.initial??await api<Detail>("GET",{room:key,semester:term});
       if(n===generation.current)receive(initial);
     }
   }catch(e){if(n===generation.current)setMessage(e instanceof Error?e.message:"โหลดห้องเรียนไม่สำเร็จ");}
   finally{if(n===generation.current)setLoadingRooms(false);}
 },[receive]);
 useEffect(()=>{
   let timer:ReturnType<typeof setTimeout>|undefined;
   let initialized=false;
   const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
     const next=session?.user.id??null;
     if(initialized&&next===owner.current&&event!=="USER_UPDATED")return;
     initialized=true;owner.current=next;generation.current++;clearTimeout(timer);
     setOverview(null);setData(null);setResults({});setRoom("");setBusy(false);setLoadingRooms(!!next);
     if(next)timer=setTimeout(()=>void loadRooms(),0);
     else setMessage("กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน");
   });
   return ()=>{clearTimeout(timer);generation.current++;subscription.unsubscribe();};
 },[loadRooms]);
 async function load(key:string,term:string){
   if(!key||busy)return;
   if(changed&&!await saConfirm("มีผลประเมินที่ยังไม่บันทึก ต้องการโหลดข้อมูลใหม่หรือไม่"))return;
   const n=++generation.current;
   setSemester(term);setRoom(key);setBusy(true);setMessage("");setData(null);setResults({});
   try{
     const next=await api<Detail>("GET",{room:key,semester:term});
     if(n===generation.current)receive(next);
   }catch(e){if(n===generation.current)setMessage(e instanceof Error?e.message:"โหลดผลประเมินไม่สำเร็จ");}
   finally{if(n===generation.current)setBusy(false);}
 }
 const valueOf=(r:Row)=>results[r.id]??r.result;
 const counts={pass:data?.rows.filter(r=>valueOf(r)==="PASS").length??0,
  fail:data?.rows.filter(r=>valueOf(r)==="FAIL").length??0,
  pending:data?.rows.filter(r=>valueOf(r)==="PENDING").length??0};
 const changed=Boolean(data?.rows.some(r=>valueOf(r)!==r.result));
 const changeAll=async(onlyPending:boolean)=>{
  if(!data||busy)return;
  const version=generation.current;
  const n=data.rows.filter(r=>!onlyPending||valueOf(r)==="PENDING").length;
  if(!n)return;
  const confirm=await Swal.fire({icon:"question",title:onlyPending?"ประเมิน ผ เฉพาะคนที่ยังไม่ประเมิน":"กำหนด ผ ทั้งหมด?",
    text:onlyPending?`จะเปลี่ยนเฉพาะ ${n} คนที่ยังไม่ประเมิน`:`จะตั้งผล ผ ทั้ง ${n} คน รวมคนที่เคยเป็น มผ (ยังไม่บันทึกจนกว่าจะกดยืนยัน)`,
    showCancelButton:true,confirmButtonText:"ตกลง",cancelButtonText:"ยกเลิก"});
  if(!confirm.isConfirmed||version!==generation.current)return;
  setResults(p=>({...p,...Object.fromEntries(data.rows.filter(r=>!onlyPending||(p[r.id]??r.result)==="PENDING").map(r=>[r.id,"PASS" as Verdict]))}));
 };
 const save=async()=>{
  if(!data||busy||!changed||!owner.current)return;
  const n=generation.current,user=owner.current;
  const confirm=await Swal.fire({icon:"warning",title:"ยืนยันบันทึกผลประเมิน ผ/มผ",
   text:`ม.${data.room.grade}/${data.room.room} ภาคเรียน ${semester} · ผ ${counts.pass} / มผ ${counts.fail} / ยังไม่ประเมิน ${counts.pending} คน`,
   showCancelButton:true,confirmButtonText:"ยืนยันบันทึก",cancelButtonText:"ยกเลิก"});
  if(!confirm.isConfirmed||n!==generation.current)return;
  setBusy(true);
  try{
   const saved=await api<{status:string;count:number;revision:number;acknowledgedAt:string}>("POST",undefined,{room:data.room.key,semester:data.semester,revision:data.revision,confirmed:true,
    results:data.rows.map(r=>({id:r.id,result:valueOf(r)}))},user);
   if(n!==generation.current)return;
   if(saved.status!=="SAVED"||saved.count!==data.rows.length||!Number.isSafeInteger(saved.revision)||saved.revision<=data.revision){
     setMessage("ยังยืนยันรุ่นผลประเมินไม่ได้ กรุณากดรีเฟรชก่อนทำรายการต่อ");setData(null);return;
   }
   receive({...data,revision:saved.revision,updatedAt:saved.acknowledgedAt??null,rows:data.rows.map(r=>({...r,result:valueOf(r)}))});
   await Swal.fire({icon:"success",title:"บันทึกผลประเมินแล้ว",timer:1200,showConfirmButton:false});

  }catch(e){if(n===generation.current)await Swal.fire({icon:"error",title:"บันทึกไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}
  finally{if(n===generation.current)setBusy(false);}
 };
 return <main className="min-h-screen bg-slate-50 px-3 py-5 text-slate-800">
  <div className="mx-auto max-w-6xl space-y-4">
   <header className="rounded-xl border bg-white p-4">
    <Link href="/" className="text-sm font-semibold text-red-800 underline">← กลับหน้าหลักระบบกิจกรรม</Link>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
     <div><h1 className="text-xl font-bold text-red-800">ประเมินผลกิจกรรมเพื่อสังคมฯ</h1>
      <p className="text-xs text-slate-500">ครูเป็นผู้ตัดสิน ผ/มผ · ชั่วโมงที่รับรองเป็นเพียงหลักฐานประกอบ · ไม่ตัดสินผ่านอัตโนมัติ</p></div>
     <Link href="/teacher/volunteer" className="rounded-lg border px-3 py-2 text-sm">ตรวจคำขอและรับรองชั่วโมง</Link>
    </div>
   </header>
   <section className="rounded-xl border bg-white p-4 space-y-3">
    {message&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{message}</p>}
    {overview?.registryReady===false&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">ปีทะเบียนยังไม่ตรงปฏิทินกลาง ห้ามบันทึกผลใหม่จนกว่าแอดมินจะเตรียมทะเบียนปีใหม่</p>}
    {loadingRooms?<p className="text-sm">กำลังตรวจสอบสิทธิ์ห้องที่ปรึกษา...</p>:<div className="grid gap-3 sm:grid-cols-3 sm:items-end">
     <SearchableSelect label="ห้องที่ปรึกษา" value={room} disabled={busy} onChange={key=>{if(key!==room)void load(key,semester)}}
       items={(overview?.rooms??[]).map(x=>({value:x.key,label:`ม.${x.grade}/${x.room} (${x.count} คน)`}))}/>
     <SearchableSelect label="ภาคเรียน" value={semester} disabled={busy} onChange={term=>{if(term!==semester)void load(room,term)}}
       items={[{value:"1",label:"ภาคเรียนที่ 1"},{value:"2",label:"ภาคเรียนที่ 2"}]}/>
     <button onClick={()=>void load(room,semester)} disabled={busy||!room} className="rounded-lg border px-4 py-2 text-sm">รีเฟรชผลล่าสุด</button>
    </div>}
    {busy&&<p className="text-sm text-slate-500">กำลังโหลดข้อมูล...</p>}
    {data&&<>
     <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <div className="flex flex-wrap gap-3"><span>ทั้งหมด <b>{data.rows.length}</b> คน</span>
       <span className="text-green-700">ผ <b>{counts.pass}</b></span>
       <span className="text-red-700">มผ <b>{counts.fail}</b></span>
       <span>ยังไม่ประเมิน <b>{counts.pending}</b></span></div>
      <div className="flex flex-wrap gap-2">
       <button disabled={busy||!data.rows.length} onClick={()=>void changeAll(true)} className="rounded-lg border border-green-500 px-3 py-2 text-xs text-green-700">ผ เฉพาะยังไม่ประเมิน</button>
       <button disabled={busy||!data.rows.length} onClick={()=>void changeAll(false)} className="rounded-lg border border-red-400 px-3 py-2 text-xs text-red-700">ผ่านทั้งหมด</button>
      </div>
     </div>
     <div className="overflow-auto rounded-xl border"><table className="w-full min-w-[720px] text-sm">
      <thead className="bg-slate-100"><tr><th className="p-2 text-left">เลขที่</th><th className="p-2 text-left">ชื่อ–สกุล</th><th className="p-2 text-center">ชั่วโมงปกติ</th>
       <th className="p-2 text-center">ชั่วโมงพิเศษ</th><th className="p-2 text-center">คำขอรอรับรอง</th><th className="p-2 text-center">ผลประเมิน</th></tr></thead>
      <tbody className="divide-y">{data.rows.map(r=><tr key={r.id}>
       <td className="p-2">{r.no??"–"}</td><td className="p-2"><b>{r.name}</b><div className="text-xs text-slate-500">{r.id}</div></td>
       <td className="p-2 text-center">{minutes(r.normal)}</td><td className="p-2 text-center">{minutes(r.special)}</td>
       <td className="p-2 text-center">{r.pending}</td><td className="p-2"><div className="flex justify-center gap-1">
       {(["PASS","FAIL","PENDING"] as Verdict[]).map(v=><button key={v} type="button" disabled={busy}
        onClick={()=>setResults(p=>({...p,[r.id]:v}))} aria-pressed={valueOf(r)===v}
        className={`rounded-lg border px-2 py-1.5 text-xs ${valueOf(r)===v?(v==="PASS"?"bg-green-600 text-white":v==="FAIL"?"bg-rose-700 text-white":"bg-slate-700 text-white"):"bg-white"}`}>{labels[v]}</button>)}
       </div></td>
      </tr>)}</tbody></table></div>
     <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-500">แสดงเฉพาะรายการ SA-43 ปีปัจจุบัน ไม่รวมประวัติเก่า · บันทึกผลแยกภาคเรียน</p>
      <button disabled={!changed||busy} onClick={()=>void save()} className="rounded-lg bg-red-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40">บันทึกผลประเมิน</button>
     </div>
    </>}
   </section>
  </div>
 </main>;
}
