"use client";
import {useEffect,useRef,useState} from "react";
import Swal from "sweetalert2";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
import {names,headers} from "@/lib/rotc/sheets";
import type {prepare} from "@/lib/rotc/prepare";
import {saConfirm} from "@/lib/sa-dialog";
type Preview=ReturnType<typeof prepare>["preview"];
type Counts={students:number;attendance:number;activities:number;volunteers:number};
type ImportConfig={year:string;threshold:number;ready:boolean;counts?:Counts};
async function api(body?:object, timeoutMs=45000){
 let sessionTimer:ReturnType<typeof setTimeout>|undefined;
 const sessionTimeout=new Promise<never>((_,reject)=>{
  sessionTimer=setTimeout(()=>reject(new Error("ตรวจบัญชีเข้าสู่ระบบใช้เวลานานเกินไป กรุณาเปิดหน้าแรกเข้าสู่ระบบใหม่")),15000);
 });
 const {data:{session}}=await Promise.race([supabase.auth.getSession(),sessionTimeout])
  .finally(()=>{if(sessionTimer)clearTimeout(sessionTimer)});
 if(!session)throw Error("กรุณาเข้าสู่ระบบ");
 let r:Response;
 try {
  r=await fetch("/api/rotc/import",{
   method:body?"POST":"GET",cache:"no-store",signal:AbortSignal.timeout(timeoutMs),
   headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
   body:body?JSON.stringify(body):undefined
  });
 } catch(e){
  if(e instanceof Error && (e.name==="TimeoutError"||e.name==="AbortError"))
    throw Error("การเชื่อมต่อหมดเวลารอ ผลการบันทึกยังไม่แน่นอน กรุณาตรวจยอดใน Supabase ก่อนทำรายการซ้ำ");
  throw Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ผลการบันทึกยังไม่แน่นอน กรุณาตรวจยอดก่อนลองใหม่");
 }
 const result=await r.json().catch(()=>null);
 if(!r.ok||!result)throw Error((result?.error||"ตรวจการเชื่อมต่อและขนาดไฟล์")+(result?.requestId?" (รหัสเหตุการณ์ "+result.requestId+")":""));
 return result
}
export default function ImportPage(){
 const [c,set]=useState<ImportConfig>(),[error,fail]=useState(""),[busy,wait]=useState(false),[done,finish]=useState(false);
 const [phase,setPhase]=useState(""),[lastCounts,setLastCounts]=useState<Counts>(),[unknown,setUnknown]=useState(false);
 const [checkingCounts,setCheckingCounts]=useState(false),[lastCheckedAt,setLastCheckedAt]=useState(""),[countsError,setCountsError]=useState("");
 const countCheckInFlight=useRef(false);
 const submitting=useRef(false);
 const [tables,store]=useState<string[][][]>([]),[p,show]=useState<Preview>(),[hash,sign]=useState(""),[excluded,skip]=useState<number[]>([]),[confirm,type]=useState(""),[checked,check]=useState(false);
 useEffect(()=>{
 api().then(r=>{set(r);setLastCounts(r.counts);if(r.counts)setLastCheckedAt(new Date().toLocaleString("th-TH"))}).catch(e=>fail(e.message));
 const {data}=supabase.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT"||event==="USER_UPDATED")window.location.replace("/rotc")});
 return ()=>data.subscription.unsubscribe()
 },[]);
 async function task(fn:()=>Promise<void>){
  wait(true);fail("");setPhase("กำลังตรวจไฟล์และเตรียมตัวอย่าง…");
  try{await fn();setPhase("ตรวจไฟล์เสร็จแล้ว")}catch(e){
   const msg=e instanceof Error?e.message:"อ่านไฟล์ไม่ได้";
   fail(msg);setPhase("ตรวจไฟล์ไม่สำเร็จ: "+msg);
  }finally{wait(false)}
 }
 async function refreshImportStatus(options?:{silent?:boolean}){
  if(countCheckInFlight.current)return null;
  countCheckInFlight.current=true;
  setCheckingCounts(true);
  setCountsError("");
  setPhase("กำลังอ่านยอดล่าสุดจาก Supabase…");
  try{
   const result:ImportConfig=await api(undefined,30000);
   if(!result.counts)throw Error("เซิร์ฟเวอร์ไม่ส่งยอดข้อมูลกลับมา กรุณาตรวจการเชื่อมต่อ Supabase");
   set(result);
   setLastCounts(result.counts);
   const when=new Date().toLocaleString("th-TH",{dateStyle:"medium",timeStyle:"medium"});
   setLastCheckedAt(when);
   setPhase("ตรวจยอดล่าสุดสำเร็จเมื่อ "+when);
   if(!options?.silent){
    await Swal.fire({
     icon:"success",title:"ตรวจยอด Supabase สำเร็จ",
     html:`<div style="line-height:1.9;text-align:left">ทะเบียน <b>${result.counts.students.toLocaleString("th-TH")}</b> คน<br>เช็กชื่อ <b>${result.counts.attendance.toLocaleString("th-TH")}</b> รายการ<br>ประกาศ <b>${result.counts.activities.toLocaleString("th-TH")}</b> กิจกรรม<br>จิตอาสา <b>${result.counts.volunteers.toLocaleString("th-TH")}</b> รายการ</div>`,
     footer:"ข้อมูลปีการศึกษา "+result.year+" · ตรวจเมื่อ "+when,
     confirmButtonColor:"#065f46",confirmButtonText:"ตกลง"
    });
   }
   return result;
  }catch(e){
   const msg=e instanceof Error?e.message:"ไม่สามารถตรวจยอดได้";
   setCountsError(msg);
   setPhase("ตรวจยอดไม่สำเร็จ: "+msg);
   if(!options?.silent){
    await Swal.fire({icon:"error",title:"ตรวจยอด Supabase ไม่สำเร็จ",text:msg,confirmButtonColor:"#920d23",confirmButtonText:"รับทราบ"});
   }
   return null;
  }finally{
   countCheckInFlight.current=false;
   setCheckingCounts(false);
  }
 }
 async function applyImport(){
  if(submitting.current||busy||!c||!p||!hash||!checked||confirm!==c.year||p.errors.length)return;
  setPhase("กำลังเปิดหน้าต่างยืนยันการนำเข้า…");
  let agreed=false;
  try {agreed=await saConfirm("บันทึกข้อมูล นศท. ปี "+c.year+" ลง Supabase ตามยอดที่ตรวจแล้วหรือไม่?");}
  catch(e){const msg=e instanceof Error?e.message:"ไม่สามารถเปิดหน้าต่างยืนยันได้";fail(msg);setPhase("เปิดหน้าต่างยืนยันไม่สำเร็จ: "+msg);return;}
  if(!agreed){setPhase("ยกเลิกการนำเข้า ยังไม่มีการส่งคำสั่งบันทึก");return;}
  submitting.current=true;wait(true);fail("");setUnknown(false);
  setPhase("กำลังส่งข้อมูลไป Supabase และบันทึกเป็นชุดเดียว ห้ามปิดหน้านี้หรือกดยืนยันซ้ำ…");
  try{
   const result=await api({action:"apply",tables,year:c.year,excluded,hash,confirm},120000);
   if(!result?.ok)throw Error("เซิร์ฟเวอร์ยังไม่ยืนยันว่าบันทึกสำเร็จ");
   setLastCounts(result.counts);store([]);show(undefined);finish(true);
   setPhase("บันทึกสำเร็จ ฐานข้อมูลยืนยันผลแล้ว");
   await Swal.fire({icon:"success",title:"นำเข้าข้อมูลสำเร็จ",text:"Supabase ยืนยันว่าบันทึกข้อมูลแล้ว ตรวจยอดด้านล่างได้เลย",confirmButtonColor:"#065f46",confirmButtonText:"ตกลง"});
  }catch(e){
   const msg=e instanceof Error?e.message:"นำเข้าไม่สำเร็จ";
   fail(msg);setUnknown(true);
   setPhase("ยังยืนยันผลการนำเข้าไม่ได้ · กำลังตรวจสถานะฐานข้อมูล…");
   const current=await refreshImportStatus({silent:true});
   const statusText=current&&!current.ready?"ตรวจพบข้อมูลของปีนี้แล้ว กรุณาตรวจยอดเพื่อยืนยันว่าเป็นรายการที่เพิ่งนำเข้า":"ยังไม่สามารถยืนยันว่าบันทึกแล้วหรือไม่";
   setPhase(statusText+" · อย่ากดยืนยันซ้ำโดยไม่ตรวจสอบ");
   await Swal.fire({icon:"error",title:"ยังไม่สามารถยืนยันผลการนำเข้า",text:msg+" · "+statusText,confirmButtonColor:"#920d23",confirmButtonText:"รับทราบ"});
  }finally{wait(false);submitting.current=false;}
 }
 async function preview(rows:string[][][],omit:number[]){
 sign("");type("");check(false);
 const result=await api({action:"preview",year:c?.year,tables:rows,excluded:omit});
 show(result.preview);sign(result.hash)
 }
 async function read(file:File){
 show(undefined);store([]);skip([]);sign("");
 if(!/\.xlsx$/i.test(file.name)||file.size>15000000)throw Error("เลือกไฟล์ .xlsx ไม่เกิน 15 MB");
 const X=await import("xlsx");
 const book=X.read(await file.arrayBuffer(),{sheets:names});
 const rows=names.map((name,i)=>{
 const sheet=book.Sheets[name];
 if(!sheet||!sheet["!ref"])throw Error("ไม่พบชีต "+name);
 const range=X.utils.decode_range(sheet["!ref"]);
 if(range.e.r>20000)throw Error("ชีตมีแถวเกินกำหนด "+name);
 range.s={c:0,r:0};range.e.c=headers[i].length-1;
 return X.utils.sheet_to_json<unknown[]>(sheet,{range,header:1,raw:true,defval:"",blankrows:true}).map((r,k)=>headers[i].map((_,j)=>{
 const v=r[j];
 if(k&&j===[-1,-1,3,0,6,-1][i]&&typeof v==="number")return X.SSF.format("yyyy-mm-dd",v,{date1904:book.Workbook?.WBProps?.date1904});
 return String(v??"").trim()
 }))
 });
 if(new Blob([JSON.stringify(rows)]).size>3800000)throw Error("ข้อมูล 6 ชีตเกิน 3.8 MB");
 store(rows);await preview(rows,[])
 }
 const btn="rounded-xl bg-emerald-900 px-4 py-3 font-bold text-white disabled:opacity-40";
 const countLine=(v?:Counts)=>v?`ทะเบียน ${v.students} คน · เช็กชื่อ ${v.attendance} · ประกาศ ${v.activities} · จิตอาสา ${v.volunteers}`:"ยังไม่มีผลตรวจยอด";
 const refreshButton=(label:string)=><button
  type="button" disabled={checkingCounts} onClick={()=>void refreshImportStatus()}
  className="mt-3 min-h-11 rounded-lg border-2 border-current bg-white px-4 py-2 font-bold text-emerald-950 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-70"
 >{checkingCounts?"กำลังตรวจยอดจาก Supabase…":label}</button>;
 const refreshFeedback=<div role="status" aria-live="polite" className="mt-3 space-y-1 text-sm">
  {checkingCounts&&<p className="font-bold text-blue-800">กำลังเชื่อมต่อ Supabase เพื่อตรวจยอดล่าสุด…</p>}
  {lastCheckedAt&&<p className="font-semibold">ตรวจยอดเมื่อ: {lastCheckedAt}</p>}
  {countsError&&<p role="alert" className="rounded-lg bg-red-100 p-3 font-bold text-red-900">ตรวจยอดไม่สำเร็จ: {countsError}</p>}
 </div>;
 return <main className="min-h-screen bg-emerald-50 p-4 text-slate-900"><div className="mx-auto max-w-4xl space-y-4">
 <header className="rounded-2xl bg-emerald-950 p-6 text-white"><Link href="/rotc">← ระบบ นศท.</Link><h1 className="mt-4 text-2xl font-bold">นำเข้าข้อมูลนักศึกษาวิชาทหาร</h1><p>ทะเบียนเริ่มต้น · ปีการศึกษา {c?.year||"…"}</p></header>
 {error&&<p role="alert" className="rounded-xl bg-red-100 p-4 text-red-950">{error}</p>}
 {busy&&<p role="status" aria-live="polite" className="rounded-xl border border-blue-300 bg-blue-50 p-3 font-semibold text-blue-900">{phase||"กำลังประมวลผล…"}</p>}
 {done?<section role="status" className="rounded-xl border border-green-300 bg-green-50 p-5 font-bold text-green-950"><h2>นำเข้าสำเร็จ · เซิร์ฟเวอร์ยืนยันผลแล้ว</h2><p className="mt-2 text-sm font-normal">{countLine(lastCounts)}</p><p className="mt-2 text-sm font-normal">ตรวจทะเบียนและเปิดสิทธิ์ครูที่ได้รับการยืนยันแล้ว</p>{refreshButton("ตรวจยอดล่าสุดจาก Supabase")}{refreshFeedback}</section>
 :c&&!c.ready?<section className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950"><h2 className="font-bold">ปีนี้มีข้อมูลแล้ว ระบบปิดการนำเข้าซ้ำเพื่อป้องกันข้อมูลทับกัน</h2><p className="my-2">{countLine(lastCounts)}</p><p className="text-sm">การพบข้อมูลไม่ได้ยืนยันว่าเป็นข้อมูลจากการกดครั้งล่าสุด กรุณาเทียบกับยอดที่ตรวจไว้</p>{refreshButton("ตรวจยอดล่าสุดจาก Supabase")}{refreshFeedback}</section>
 :c&&<fieldset disabled={busy} className="space-y-4">
 <section className="rounded-xl bg-white p-5"><h2 className="font-bold">1 · เลือกไฟล์ Excel ของโรงเรียน</h2><p className="my-2 text-sm">อ่านเฉพาะ 6 ชีต นศท. ส่งข้อมูลไปตรวจที่เซิร์ฟเวอร์โดยยังไม่บันทึก</p>
 <input className="max-w-full file:rounded-lg file:bg-green-100 file:p-3" type="file" accept=".xlsx" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void task(()=>read(file))}}/></section>
 {p&&<>
 <section className="rounded-xl bg-white p-5"><h2 className="mb-3 font-bold">2 · ตรวจยอดและตัวอย่าง 3 แถวแรก</h2>
 {names.map((name,i)=><details key={name} className="border-b border-slate-200 py-3"><summary>{name} · {p.counts[i]} แถว</summary>{p.samples[i].map((r,j)=><p key={j} className="break-words py-1 text-sm">{r}</p>)}</details>)}
 {p.errors.length>0&&<p className="text-red-900">แก้ไฟล์ก่อนนำเข้า · {p.errors.join(", ")}</p>}
 <details><summary>พักการเช็กชื่อ {p.held.length} แถว</summary>{p.held.join(" / ")}</details>
 <details><summary>ตรวจสังกัดครู · บัญชีใหม่ยังไม่เปิดสิทธิ์</summary>{p.staff.map(t=><p key={t.email}>{t.name} · {t.email} · {t.company}</p>)}</details></section>
 <section className="rounded-xl bg-white p-5"><h2 className="font-bold">3 · ตรวจจิตอาสา {p.issues.length} แถว</h2>
 <p className="my-2 text-sm">ติ๊กเพื่อเว้นแถวที่ไม่ต้องการนำเข้า แถวที่ไม่ติ๊กจะถูกนำเข้าทั้งหมด รวมถึงรายการที่อาจซ้ำ</p>
 <div className="max-h-80 overflow-auto">{p.issues.map(r=><label key={r.row} className="block border-b border-slate-200 py-3 text-sm"><input type="checkbox" checked={excluded.includes(r.row)} onChange={e=>{skip(e.target.checked?[...excluded,r.row]:excluded.filter(n=>n!==r.row));sign("");check(false)}}/> เว้นแถว {r.row} · <b className="text-amber-900">{r.text}</b><br/>{r.info}</label>)}</div>
 <button className={btn} onClick={()=>task(()=>preview(tables,excluded))}>คำนวณใหม่ · เว้น {excluded.length} แถว</button></section>
 {hash&&<section className="space-y-3 rounded-xl bg-white p-5"><h2 className="font-bold">4 · ตรวจยอดก่อนบันทึก</h2>
 <p>{p.accepted.map((n,i)=>names[i]+" "+n).join(" · ")}</p>
 <p>ผ่าน {p.passed} คน ตามเกณฑ์ {c.threshold} กิจกรรม · ผลต่างจากชีตเดิม {p.mismatch.length} แถว {p.mismatch.join(", ")}</p>
 <p>ผลเดิมใช้เทียบเท่านั้น ประกาศทั้งหมดจะปิดรับไว้ก่อน ครูเดิมคงสิทธิ์เดิม</p>
 <label className="block"><input type="checkbox" checked={checked} onChange={e=>check(e.target.checked)}/> ตรวจรายการที่อาจซ้ำ หลักฐานและสังกัดแล้ว</label>
 <input className="w-full rounded-lg border p-3" placeholder={"พิมพ์ปี "+c.year+" เพื่อยืนยัน"} value={confirm} onChange={e=>type(e.target.value)}/>
 <button type="button" className={btn} disabled={!checked||confirm!==c.year||!!p.errors.length||busy} onClick={()=>void applyImport()}>{busy?"กำลังบันทึก…":"ยืนยันนำเข้า"}</button>
 <div role="status" aria-live="polite" className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900">
  <p className="font-bold">สถานะการนำเข้า</p><p className="mt-1">{phase||"ยังไม่ได้กดยืนยันนำเข้า"}</p>
  {error&&<p className="mt-2 font-bold text-red-900">ข้อผิดพลาด: {error}</p>}
  {unknown&&<p className="mt-2 font-semibold text-amber-900">ผลการบันทึกยังไม่แน่นอน อย่ากดยืนยันซ้ำก่อนตรวจสอบ</p>}
  <p className="mt-2">ยอดล่าสุดใน Supabase: {countLine(lastCounts)}</p>
  {refreshButton("ตรวจสถานะฐานข้อมูลอีกครั้ง")}{refreshFeedback}
 </div></section>}
 </>}
 </fieldset>}
 </div></main>
}
