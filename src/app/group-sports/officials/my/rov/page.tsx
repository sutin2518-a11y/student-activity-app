"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";

type Match = { id:string; no:string; stage:string; team1:string|null; team2:string|null; status:string; score1:number|null; score2:number|null; version:string; ready:boolean };
type Board = { name:string; code:string; published:boolean; event_status:string; matches:Match[] };
const labels:Record<string,string>={group:"แบ่งกลุ่ม",knockout:"รอบแพ้คัดออก",semifinal:"รองชนะเลิศ",final:"ชิงชนะเลิศ",third_place:"ชิงอันดับ 3"};
const scoreOptions=["2-0","2-1","0-2","1-2"];
const errorText=(e:unknown)=>e&&typeof e==="object"&&"message" in e?String(e.message):String(e);
const btn="rounded-xl bg-blue-700 px-4 py-2 font-bold text-white disabled:opacity-40";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default function RovRefereeScores(){
 const [event,setEvent]=useState(""); const [board,setBoard]=useState<Board|null>(null);
 const [scores,setScores]=useState<Record<string,string>>({}); const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const lock=useRef(false),seq=useRef(0);
 const load=useCallback(async(id:string)=>{
  const request=++seq.current;setLoading(true);setError("");setBoard(null);setScores({});
  try{if(!uuid.test(id))throw new Error("ไม่พบรายการแข่งขัน");const r=await supabase.rpc("sports_rov_referee_board_v1",{p_event:id});if(r.error)throw r.error;if(!r.data)throw new Error("ไม่พบรายการ");if(request===seq.current)setBoard(r.data as Board);}
  catch(e){if(request===seq.current)setError(errorText(e));}finally{if(request===seq.current)setLoading(false);}
 },[]);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get("event")||"";setEvent(id);void load(id);const {data}=supabase.auth.onAuthStateChange(ev=>{if(ev==="SIGNED_OUT"){seq.current++;setBoard(null);setLoading(false);setError("กรุณาเข้าสู่ระบบใหม่");}});return()=>{seq.current++;data.subscription.unsubscribe();};},[load]);
 async function save(m:Match){
  const selected=scores[m.id];if(lock.current||!board||board.published||!m.ready||!scoreOptions.includes(selected))return;
  lock.current=true;setBusy(true);setError("");setNotice("");
  try{if(!await sportsConfirm(`ยืนยันผลคู่ ${m.no}\n${m.team1} ${selected} ${m.team2}\nบันทึกครั้งแรกเท่านั้น หากต้องแก้ไขให้ติดต่อผู้ดูแล`))return;
   const [a,b]=selected.split("-").map(Number);const r=await supabase.rpc("sports_rov_referee_score_v1",{p_event:event,p_match:m.id,p_expected:m.version,p_score1:a,p_score2:b});if(r.error)throw r.error;
   setNotice("บันทึกผลสำเร็จ");await load(event);
  }catch(e){setError(errorText(e));}finally{lock.current=false;setBusy(false);}
 }
 return <main className="min-h-screen bg-[#eaf5ed] p-3 text-slate-900 sm:p-6"><div className="mx-auto max-w-4xl space-y-4">
  <header className="rounded-2xl bg-gradient-to-r from-[#07123d] to-[#0755ce] p-5 text-white"><Link className="text-sm underline" href={`/group-sports/officials/my?event=${encodeURIComponent(event)}`}>← ศูนย์ปฏิบัติงานกรรมการ</Link><h1 className="mt-2 text-2xl font-black">บันทึกผลการแข่งขัน RoV</h1><p className="mt-1 text-sm">{board?.name||"เฉพาะรายการที่ได้รับมอบหมาย"} {board?.code}</p></header>
  <div className="flex flex-wrap gap-2"><button className={btn} disabled={busy||loading} onClick={()=>void load(event)}>โหลดข้อมูลล่าสุด</button>{board&&<Link className="rounded-xl border border-blue-200 bg-white px-4 py-2 font-bold text-blue-900" href={`/group-sports/results/event?event=${encodeURIComponent(event)}`}>บันทึกอันดับ 1–3 / เกียรติบัตร</Link>}</div>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-red-900">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-900">{notice}</p>}
  {loading&&<p>กำลังตรวจสอบสิทธิ์และโหลดผล...</p>}
  {board&&<><p className="rounded-xl bg-white p-3 text-sm">{board.published?"ประกาศอันดับแล้ว ไม่สามารถบันทึกคะแนนเพิ่มเติม":board.event_status==="draft"?"รายการยังไม่เผยแพร่":"บันทึกคะแนน Best of Three จากผลจริง · ไม่แก้ไขโปรแกรมหรือรายชื่อทีม"}</p>{!board.matches.length&&<p>ยังไม่มีคู่แข่งขัน</p>}{board.matches.map(m=><section key={m.id} className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm"><p className="text-xs font-bold text-blue-800">คู่ {m.no} · {labels[m.stage]||m.stage}</p><p className="mt-2 font-bold">{m.team1||"รอทีม"} — {m.team2||"รอทีม"}</p>{m.status==="completed"?<p className="mt-2 font-black text-emerald-800">ผล {m.score1} : {m.score2}</p>:m.ready&&!board.published?<div className="mt-3 flex flex-wrap items-center gap-2"><label className="flex items-center gap-2 text-sm font-bold">ผลการแข่งขัน<select className="rounded-lg border border-slate-300 bg-white p-2" value={scores[m.id]||""} disabled={busy} onChange={e=>setScores(old=>({...old,[m.id]:e.target.value}))}><option value="">เลือกผล</option>{scoreOptions.map(v=><option key={v}>{v}</option>)}</select></label><button className={btn} disabled={busy||!scores[m.id]} onClick={()=>void save(m)}>บันทึกผล</button></div>:<p className="mt-2 text-sm text-slate-600">ยังไม่พร้อมบันทึก / ยกเลิก / ประกาศแล้ว</p>}</section>)}</>}
 </div></main>;
}
