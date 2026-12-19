"use client";
import { registrationAlert } from "@/lib/group-sports/sports-dialog";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import ThaiDatePicker from "@/components/group-sports/ThaiDatePicker";

type Mode = "football"|"futsal"|"basketball"|"volleyball"|"takraw"|"tabletennis"|"petanque"|"esports"|"basic"|"individual";
type Info = {entry_id:string; event_code:string;event_name:string;mode:Mode;count:number;maximum:number;remaining:number};
type NewPlayer = {full_name:string;student_code:string;jersey_number:string;birth_date:string;weight_kg:string;height_cm:string;note:string;grade_level:string;player_role:string;player_note:string;ign:string;team_role:string;play_position:string};
const blank = ():NewPlayer => ({full_name:"",student_code:"",jersey_number:"",birth_date:"",weight_kg:"",height_cm:"",note:"",grade_level:"",player_role:"",player_note:"",ign:"",team_role:"",play_position:""});
const ctl = "min-h-10 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm focus:outline-blue-600";
const btn = "rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-900 hover:bg-blue-50 disabled:opacity-50";
const needsJersey = (mode:Mode)=>["football","futsal","basketball","volleyball","takraw"].includes(mode);
const needsBirth = (mode:Mode)=>["football","futsal","volleyball","takraw","tabletennis"].includes(mode);
const errorText=(e:unknown)=> e && typeof e==="object" && "message" in e ? String(e.message) : String(e);

/** Separate APPEND path. Never submits an existing full roster to a replace/delete RPC. */
export default function SchoolLateRosterAppend({entryId,onSaved}:{entryId:string;onSaved?:()=>void}) {
 const [open,setOpen]=useState(false),[info,setInfo]=useState<Info|null>(null);
 const [rows,setRows]=useState<NewPlayer[]>([blank()]);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 async function toggle(){
   if(open){setOpen(false);return;}
   setBusy(true);setError("");setMessage("");
   try {
     const {data,error:e}=await supabase.rpc("sports_school_append_info_v1",{p_entry:entryId});
     if(e) throw e;
     if(!data) throw new Error("เฉพาะบัญชีโรงเรียนเจ้าของใบสมัครที่ส่งแล้วเท่านั้น");
     setInfo(data as Info);setRows([blank()]);setOpen(true);
   }catch(e){setError(errorText(e));} finally{setBusy(false);}
 }
 function change(i:number,key:keyof NewPlayer,value:string){setRows(old=>old.map((p,j)=>j===i?{...p,[key]:value}:p));}
 async function submit(){
  if(!info||!info.remaining||busy)return;
  let committed=false;
  setBusy(true);setError("");setMessage("");
  try{
    const payload=rows.map(p=>Object.fromEntries(Object.entries(p).map(([key,value])=>[key,value.trim()])));
    if(payload.some(p=>!p.full_name)) throw new Error("กรุณากรอกชื่อ–สกุลนักกีฬาทุกคน");
    if(rows.length>info.remaining) throw new Error("จำนวนที่เพิ่มเกินโควตาคงเหลือ");
    const {data,error:e}=await supabase.rpc("sports_school_append_roster_v1",{p_entry:entryId,p_players:payload});
    if(e)throw e;
    if(data?.entry_id!==entryId||data.added!==payload.length||typeof data.total!=="number"){
      const note="จำนวนรายชื่อที่ระบบยืนยันไม่ตรงกับที่ส่ง";
      setError(note+" กรุณาตรวจสอบใบสมัครเดิม");await registrationAlert.uncertain(note);return;
    }
    committed=true;
    setInfo({...info,count:Number(data?.total??info.count+rows.length),remaining:info.maximum-Number(data?.total??info.count+rows.length)});
    setRows([blank()]);setMessage(`เพิ่มรายชื่อสำเร็จ ${Number(data?.added||payload.length)} คน · รายชื่อเดิมยังอยู่ครบ`);
    onSaved?.();
    await registrationAlert.success("เพิ่มรายชื่อในใบสมัครเดิม "+data.added+" คน รวม "+data.total+" คน","เพิ่มนักกีฬาสำเร็จ");
  }catch(e){
    if(committed){const note="เพิ่มรายชื่อแล้ว แต่โหลดข้อมูลใหม่ไม่ได้";setError(note);await registrationAlert.partial(note);}
    else{setError(errorText(e));await registrationAlert.failure(e);}
  }finally{setBusy(false);}
 }
 return <div className="mt-2 w-full text-left">
   <button type="button" className={btn} disabled={busy} aria-expanded={open} onClick={()=>void toggle()}>{busy?"กำลังตรวจสอบ…":open?"ปิดเพิ่มนักกีฬา":"＋ เพิ่มนักกีฬาในใบสมัครเดิม"}</button>
   {error&&<p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">{error}</p>}
   {message&&<p role="status" className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-800">{message}</p>}
   {open&&info&&<div className="mt-3 space-y-3 rounded-xl border border-blue-300 bg-blue-50/40 p-3 text-sm">
      <div><strong>{info.event_name}</strong><p className="text-slate-600">ลงทะเบียนแล้ว {info.count}/{info.maximum} คน · เพิ่มได้อีก {info.remaining} คน</p></div>
      {info.remaining>0&&info.mode!=="individual"? <>
       {rows.map((p,i)=><div key={i} className="space-y-2 rounded-xl border border-blue-200 bg-white p-3">
        <div className="flex items-center justify-between"><strong>นักกีฬาที่เพิ่ม คนที่ {i+1}</strong>{rows.length>1&&<button type="button" className={btn} onClick={()=>setRows(v=>v.filter((_,j)=>j!==i))}>ลบแถว</button>}</div>
        <div className="grid gap-2 sm:grid-cols-2">
         <label>ชื่อ–สกุล<input className={ctl} value={p.full_name} maxLength={160} placeholder="ชื่อ–สกุล พร้อมคำนำหน้า" onChange={e=>change(i,"full_name",e.target.value)}/></label>
         <label>รหัสนักเรียน (ถ้ามี)<input className={ctl} value={p.student_code} maxLength={80} onChange={e=>change(i,"student_code",e.target.value)}/></label>
         {needsJersey(info.mode)&&<label>หมายเลขเสื้อ<input className={ctl} inputMode="numeric" value={p.jersey_number} onChange={e=>change(i,"jersey_number",e.target.value)}/></label>}
         {(needsBirth(info.mode)||info.mode==="basketball")&&<label>วันเกิด {info.mode==="basketball"?"(ถ้ามี)":""}<ThaiDatePicker className={ctl} value={p.birth_date} onChange={v=>change(i,"birth_date",v)}/></label>}
         {info.mode==="volleyball"&&<><label>น้ำหนัก (กก.)<input className={ctl} inputMode="decimal" value={p.weight_kg} onChange={e=>change(i,"weight_kg",e.target.value)}/></label><label>ส่วนสูง (ซม.)<input className={ctl} inputMode="decimal" value={p.height_cm} onChange={e=>change(i,"height_cm",e.target.value)}/></label><label>หมายเหตุ (ถ้ามี)<input className={ctl} value={p.note} maxLength={200} onChange={e=>change(i,"note",e.target.value)}/></label></>}
         {(["football","futsal","basketball","basic","petanque"].includes(info.mode))&&<label>ระดับชั้น (ถ้ามี)<input className={ctl} value={p.grade_level} onChange={e=>change(i,"grade_level",e.target.value)}/></label>}
         {(["football","futsal","basketball"].includes(info.mode))&&<label>ตำแหน่งผู้เล่น (ถ้ามี)<input className={ctl} value={p.player_role} maxLength={59} onChange={e=>change(i,"player_role",e.target.value)}/></label>}
         {info.mode==="esports"&&<><label>ชื่อในเกม<input className={ctl} value={p.ign} onChange={e=>change(i,"ign",e.target.value)}/></label><label>หน้าที่ในทีม<input className={ctl} value={p.team_role} onChange={e=>change(i,"team_role",e.target.value)}/></label><label>ตำแหน่งเล่น<input className={ctl} value={p.play_position} onChange={e=>change(i,"play_position",e.target.value)}/></label></>}
        </div>
       </div>)}
       <div className="flex flex-wrap gap-2"><button type="button" className={btn} disabled={busy||rows.length>=info.remaining} onClick={()=>setRows(v=>[...v,blank()])}>+ เพิ่มแถว</button><button type="button" disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 font-bold text-white disabled:opacity-50" onClick={()=>void submit()}>{busy?"กำลังบันทึก…":`ยืนยันเพิ่ม ${rows.length} คน`}</button></div>
       <p className="text-xs text-slate-500">เพิ่มเฉพาะรายชื่อใหม่ ไม่ลบหรือเปลี่ยนรายชื่อเดิม · หากกีฬานั้นใช้รูปถ่าย ให้กลับไปแนบรูปนักกีฬาใหม่ในเมนูใบสมัครเดิม</p>
      </>:<p className="rounded-lg bg-white p-3 text-slate-700">{info.mode==="individual"?"รายการเดี่ยวแยกใบสมัครตามคน กรุณาใช้เมนูลงทะเบียนรายการใหม่":"รายชื่อนักกีฬาครบจำนวนแล้ว"}</p>}
   </div>}
 </div>;
}
