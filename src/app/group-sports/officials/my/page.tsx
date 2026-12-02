"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { CertificateContext, CertificateEvent, CertificatePlacement } from "@/lib/group-sports/certificates";

type Label=CertificatePlacement & {school:string;entry_name:string};
type Receipt={consistent:boolean;placements:number;ranks:number;medals:number;certificates:number;published_at:string};
type Fixture={id:string;match_no:number;stage:string;team1:string;team2:string;status:string;score1:number|null;score2:number|null;penalty1:number|null;penalty2:number|null;updated_at:string;date:string|null;time:string|null};
type Preview={event_id:string;total:number;done:number;status:string;placements:CertificatePlacement[];labels:Label[];receipt:Receipt|null;can_record:boolean;referee:boolean;rov_access:boolean;football:Fixture[]};
const panel="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6";
const primary="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#0755ce] px-4 py-2 text-sm font-bold text-white disabled:opacity-40";
const secondary="inline-flex min-h-10 items-center justify-center rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-bold text-blue-900 disabled:opacity-40";
const input="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm text-slate-900";
const sports:Record<string,string>={FB:"football",FS:"futsal",BB:"basketball",VB:"volleyball",ST:"takraw",PT:"petanque",TT:"table-tennis",BX:"boxing",AT:"athletics",ES:"esports"};
const sportOptions=[
 {key:"FB",name:"ฟุตบอล",icon:"⚽"},{key:"FS",name:"ฟุตซอล",icon:"⚽"},{key:"BB",name:"บาสเกตบอล",icon:"🏀"},
 {key:"VB",name:"วอลเลย์บอล",icon:"🏐"},{key:"ST",name:"เซปักตะกร้อ",icon:"🏐"},{key:"PT",name:"เปตอง",icon:"🎯"},
 {key:"TT",name:"เทเบิลเทนนิส",icon:"🏓"},{key:"BX",name:"มวยสากล",icon:"🥊"},{key:"AT",name:"กรีฑา",icon:"🏃"},{key:"ES",name:"E-Sport (RoV)",icon:"🎮"},
 {key:"OTHER",name:"รายการอื่น",icon:"🏅"}
];
function sportKey(e:CertificateEvent){const key=(e.event_code||"").split("-")[1];return Object.prototype.hasOwnProperty.call(sports,key)?key:"OTHER";}
const statusLabel:Record<string,string>={ready:"พร้อมยืนยันอันดับ",published:"ประกาศผลแล้ว",incomplete:"ผลยังไม่ครบ",ambiguous:"ต้องตรวจสอบอันดับ / ใบสมัคร",manual:"ต้องตรวจสอบกติกาเฉพาะรายการ",no_permission:"ยังไม่ได้รับสิทธิ์ประกาศ"};
function errorText(e:unknown){return e&&typeof e==="object"&&"message" in e?String(e.message):String(e);}
function sportHref(e:CertificateEvent){const key=(e.event_code||"").split("-")[1];return sports[key]?`/group-sports/${sports[key]}?code=${encodeURIComponent(e.event_code||"")}${key==="ES"?"&tab=matches":""}`:null;}

export default function UnifiedRefereeCenter(){
 const [context,setContext]=useState<CertificateContext|null>(null),[assigned,setAssigned]=useState<string[]>([]),[email,setEmail]=useState("");
 const [selected,setSelected]=useState(""),[sport,setSport]=useState(""),[filter,setFilter]=useState(""),[preview,setPreview]=useState<Preview|null>(null);
 const [loading,setLoading]=useState(true),[checking,setChecking]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const busy=false;
 const active=useRef(true),request=useRef(0);
 const loadContext=useCallback(async()=>{
  const auth=await supabase.auth.getUser();if(auth.error||!auth.data.user)throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google ที่ได้รับมอบหมาย");
  const [c,r]=await Promise.all([supabase.rpc("sports_cert_context"),supabase.rpc("sports_event_referee_my_events")]);
  if(c.error||r.error)throw c.error||r.error;
  const ctx=c.data as CertificateContext;
  if(ctx.role!=="admin"&&ctx.role!=="official")throw new Error("หน้านี้สำหรับกรรมการกีฬาและแม่แอดมินเท่านั้น");
  if(!active.current)return;
  setContext(ctx);setAssigned(((r.data||[]) as {id:string}[]).map(x=>x.id));setEmail(auth.data.user.email||"");
  const requested=new URLSearchParams(window.location.search).get("event");
  const initial=ctx.events.find(e=>e.id===requested)||ctx.events[0];
  setSelected(old=>ctx.events.some(e=>e.id===old)?old:initial?.id||"");
  setSport(old=>ctx.events.some(e=>sportKey(e)===old)?old:initial?sportKey(initial):"");
 },[]);
 const loadPreview=useCallback(async(id:string)=>{
  const seq=++request.current;setChecking(true);setPreview(null);setError("");
  try{const r=await supabase.rpc("sports_unified_preview_v1",{p_event:id});if(r.error)throw r.error;if(active.current&&seq===request.current)setPreview(r.data as Preview);}
  catch(e){if(active.current&&seq===request.current)setError(errorText(e));}
  finally{if(active.current&&seq===request.current)setChecking(false);}
 },[]);
 useEffect(()=>{active.current=true;void loadContext().catch(e=>{if(active.current)setError(errorText(e));}).finally(()=>{if(active.current)setLoading(false);});return()=>{active.current=false;request.current++;};},[loadContext]);
 useEffect(()=>{if(selected)void loadPreview(selected);return()=>{request.current++;};},[selected,loadPreview]);
 const event=context?.events.find(e=>e.id===selected),current=preview?.event_id===selected?preview:null;
 const isRov=event?.event_code?.startsWith("GS3-ES-");
 const mayScore=!!event&&(context?.role==="admin"||assigned.includes(event.id)||(isRov&&current?.rov_access===true));
 const allEvents=context?.events||[];
 const groups=sportOptions.map(s=>({...s,count:allEvents.filter(e=>sportKey(e)===s.key).length})).filter(s=>s.count>0);
 const events=allEvents.filter(e=>sportKey(e)===sport&&`${e.sport_name} ${e.event_code}`.toLowerCase().includes(filter.toLowerCase().trim()));
 function chooseSport(key:string){if(busy)return;setSport(key);setFilter("");setSelected(allEvents.find(e=>sportKey(e)===key)?.id||"");setNotice("");setError("");}
 const publishedCount=allEvents.filter(e=>e.result_status==="published").length;
 const recordCount=allEvents.filter(e=>e.can_record).length;
 return <main className="min-h-screen bg-[#eaf5ed] p-3 text-slate-900 sm:p-6"><div className="mx-auto max-w-6xl space-y-4">
  <header className="rounded-2xl bg-gradient-to-r from-[#07123d] to-[#0755ce] p-5 text-white sm:p-7"><Link href="/group-sports" className="text-sm font-bold underline">← กลับหน้าหลัก</Link><p className="mt-3 text-xs font-bold tracking-wider text-amber-200">PHULANGKA GAMES 2026</p><h1 className="text-2xl font-black sm:text-3xl">ศูนย์ปฏิบัติงานกรรมการกีฬา</h1><p className="mt-2 text-sm text-blue-100">บันทึกผลรายคู่ · ยืนยันอันดับครั้งเดียว · เหรียญและเกียรติบัตร</p>{email&&<p className="mt-2 text-xs text-white">{email}</p>}</header>
  {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">{error}</div>}{notice&&<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">{notice}</div>}
  {loading?<div className={panel}>กำลังตรวจสอบสิทธิ์...</div>:!context?<div className={panel}><Link href="/login" className={primary}>เข้าสู่ระบบ Google</Link></div>:<>
   <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[[allEvents.length,"รายการที่เข้าถึงได้"],[publishedCount,"ประกาศผลแล้ว"],[allEvents.length-publishedCount,"ยังไม่ประกาศผล"],[recordCount,"ได้รับสิทธิ์ประกาศ"]].map(([v,l])=><div key={l} className={panel}><p className="text-xs font-bold text-slate-600">{l}</p><strong className="text-3xl text-blue-900">{v}</strong></div>)}</section>
   {context.role==="admin"&&<section className={panel}><Link href="/group-sports/officials" className={primary}>เปิดศูนย์มอบหมายกรรมการ (แม่แอดมิน) →</Link><p className="mt-2 text-xs text-slate-600">หน้านี้ใช้ปฏิบัติงานตามสิทธิ์เท่านั้น การมอบหมายและระงับสิทธิ์อยู่ในศูนย์กลาง</p></section>}
   <section className={panel}><h2 className="text-lg font-black text-blue-950">1. เลือกประเภทกีฬาและรุ่น</h2><p className="mt-1 text-sm text-slate-600">แสดงเฉพาะรายการที่บัญชีนี้เข้าถึงได้ · รหัสรายการกำกับเพื่อป้องกันเลือกรุ่นผิด</p><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{groups.map(g=><button type="button" key={g.key} aria-pressed={sport===g.key} disabled={busy} onClick={()=>chooseSport(g.key)} className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center text-sm font-bold ${sport===g.key?"border-blue-700 bg-[#0755ce] !text-white":"border-blue-100 bg-blue-50 !text-blue-950 hover:bg-blue-100"}`}><span className="text-2xl" aria-hidden="true">{g.icon}</span>{g.name}<span className="text-xs font-normal">{g.count} รายการ</span></button>)}</div><div className="mt-3 grid gap-2 sm:grid-cols-2"><input className={input} disabled={busy} placeholder="ค้นหากีฬา / รุ่น / รหัส" value={filter} onChange={e=>setFilter(e.target.value)}/><select className={input} disabled={busy} value={selected} onChange={e=>{setSelected(e.target.value);setNotice("");}}>{event&&!events.some(e=>e.id===selected)&&<option value={selected}>{event.sport_name}</option>}{events.map(e=><option key={e.id} value={e.id}>{e.sport_name} · {e.event_code||"ไม่ระบุรหัส"} {e.result_status==="published"?" · ประกาศแล้ว":""}</option>)}</select></div>{!events.length&&<p className="mt-3 text-sm text-slate-600">ไม่พบรุ่นตามคำค้น</p>}{!event&&<p className="mt-3">ยังไม่มีรายการที่ได้รับมอบหมาย</p>}{event&&<div className="mt-3 flex flex-wrap gap-2"><button className={secondary} disabled={busy||checking} onClick={()=>void loadPreview(event.id)}>โหลดผลล่าสุด</button>{mayScore&&sportHref(event)&&(!isRov||current?.rov_access)&&<Link prefetch={false} target="_blank" rel="noopener noreferrer" className={primary} href={sportHref(event)!}>2. เปิดหน้าบันทึกผลกีฬา ↗</Link>}<Link prefetch={false} className={secondary} href={`/group-sports/results/event?event=${encodeURIComponent(event.id)}`}>บันทึกอันดับรางวัล / ออกเกียรติบัตร</Link></div>}
   {event&&<div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">ขั้นตอน: เปิดหน้ากีฬาในแท็บใหม่เพื่อบันทึกผล → กลับมาที่แท็บนี้และกดโหลดผลล่าสุด → ยืนยันอันดับ → ตรวจสอบเหรียญและเกียรติบัตร</div>}
   {isRov&&current&&!current.rov_access&&<p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">บัญชีนี้ยังไม่มีสิทธิ์บันทึกคะแนน RoV ในระบบเดิม ติดต่อผู้ดูแลเพื่อมอบหมายสิทธิ์ RoV โดยเฉพาะ</p>}
   </section>
   {checking&&<div className={panel}>กำลังอ่านผลจากรายการที่เลือก...</div>}
   {current&&event&&<><section className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-black text-blue-950">3. ตรวจสอบและยืนยันอันดับ · {event.sport_name} <span className="text-xs font-normal text-slate-600">{event.event_code}</span></h2><span className={`rounded-full px-3 py-1 text-sm font-bold ${current.status==="ready"||current.status==="published"?"bg-emerald-100 text-emerald-900":"bg-amber-100 text-amber-900"}`}>{statusLabel[current.status]||"ตรวจสอบข้อมูล"}</span></div>{current.total>0&&<><p className="mt-3 text-sm">ผลที่เสร็จแล้ว {current.done} / {current.total} {event.event_code?.startsWith("GS3-AT-")?"ช่วง":"คู่"}</p><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-emerald-600" style={{width:`${Math.min(100,100*current.done/current.total)}%`}}/></div></>}
   {current.status==="ready"&&<div className="mt-4 space-y-3"><h3 className="font-bold">อันดับที่ระบบดึงจากผลการแข่งขัน</h3>{current.labels.map(p=><div key={`${p.rank}-${p.slot}`} className="rounded-xl border border-blue-100 bg-blue-50 p-3"><b>{p.rank===1?"🥇 ชนะเลิศ":p.rank===2?"🥈 รองชนะเลิศอันดับ 1":"🥉 รองชนะเลิศอันดับ 2"}{p.slot===2?" ร่วม":""}</b><p>{p.school}</p><p className="text-xs text-slate-600">{p.entry_name}</p></div>)}{/* scoped-awards-v1: canonical award route */}<p className="text-sm font-bold text-emerald-800">พร้อมตรวจสอบและยืนยันที่ปุ่มบันทึกอันดับรางวัลด้านบน</p><p className="text-xs text-slate-600">ระบบตรวจอันดับจากฐานข้อมูลซ้ำก่อนประกาศ ไม่ต้องกรอกอันดับใหม่</p></div>}
   {current.status==="published"&&<div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><h3 className="font-bold text-emerald-900">{current.receipt?.consistent?"ผลอันดับ เหรียญ และเกียรติบัตรสอดคล้องกัน":"ต้องตรวจสอบความสอดคล้องกับผู้ดูแล"}</h3>{current.receipt&&<div className="mt-2 grid grid-cols-3 gap-2 text-center"><div><strong>{current.receipt.ranks}</strong><p className="text-xs">อันดับ</p></div><div><strong>{current.receipt.medals}</strong><p className="text-xs">เหรียญ</p></div><div><strong>{current.receipt.certificates}</strong><p className="text-xs">เกียรติบัตร</p></div></div>}<p className="mt-2 text-sm">ไม่สามารถประกาศซ้ำผ่านศูนย์นี้ หากผิดพลาดให้ผู้ดูแลตรวจสอบ</p>{context.role==="admin"&&<Link className={secondary} href="/group-sports/results/corrections">แก้ไขผลหลังประกาศ</Link>}</div>}
   {!["ready","published"].includes(current.status)&&<p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{current.status==="no_permission"?(context.role==="admin"?"บัญชีผู้ดูแลตรวจสอบรายการได้ทั้งหมด แต่การประกาศอันดับต้องได้รับมอบหมายเป็นกรรมการรายการนั้นโดยตรงตามสิทธิ์เดิม":"บัญชีนี้ยังไม่ได้รับมอบหมายสิทธิ์ประกาศอันดับในรายการนี้"):current.status==="incomplete"?"บันทึกผลให้ครบและตรวจสอบโปรแกรมก่อนประกาศ": "ระบบยังไม่สามารถยืนยันอันดับอัตโนมัติได้ เช่น ผลเสมอ ชื่อทีมไม่ตรงใบสมัคร หรือกติกาพิเศษ โปรดให้ผู้จัดตรวจสอบ ไม่เดาอันดับ"}</p>}
   </section>
   {/* single-entry-results-v2: canonical score route */}
   </>}
  </>}
 </div></main>;
}
