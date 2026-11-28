"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";
import { emptyPlacements, certificateAward, type CertificateContext, type CertificateEvent, type CertificatePlacement, type CertificateEntry, type CertificateResult } from "@/lib/group-sports/certificates";

type Label = CertificatePlacement & { school: string; entry_name: string };
type Receipt = { consistent: boolean; ranks: number; medals: number; certificates: number };
type Preview = { event_id: string; total: number; done: number; status: string; placements: CertificatePlacement[]; labels: Label[]; receipt: Receipt | null; can_record: boolean };
const panel = "rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6";
const primary = "inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0755ce] px-4 py-2.5 text-sm font-bold !text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-bold text-blue-900 disabled:opacity-45";
const messages: Record<string,string> = {
  incomplete: "ผลการแข่งขันยังไม่ครบ หรือโปรแกรมยังไม่พร้อมประกาศ กรุณาบันทึกผลในหน้ากีฬาให้เสร็จแล้วโหลดใหม่",
  manual: "ระบบยังยืนยันกติการางวัลของรายการนี้ไม่ได้ กรุณาให้ผู้จัดตรวจสอบก่อนประกาศ (รวมถึงกติกาอันดับ 3 ของ RoV)",
  ambiguous: "อันดับหรือรายชื่อผู้แข่งขันไม่ตรงกัน กรุณาตรวจสอบผลและใบสมัครก่อนประกาศ",
  no_permission: "บัญชีนี้ยังไม่ได้รับมอบหมายสิทธิ์ประกาศอันดับของรายการนี้",
};
function errorText(e:unknown){return e&&typeof e==="object"&&"message" in e?String(e.message):String(e);}
function validEventId(id:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);}
function awardName(p:CertificatePlacement){return certificateAward(p.rank,"award")+(p.rank===3&&p.slot===2?" (ร่วม)":"");}
const sports:Record<string,string>={FB:"football",FS:"futsal",BB:"basketball",VB:"volleyball",ST:"takraw",PT:"petanque",TT:"table-tennis",BX:"boxing",AT:"athletics",ES:"esports"};
function sportHref(e:CertificateEvent){const code=e.event_code||"",key=code.split("-")[1];return sports[key]?`/group-sports/${sports[key]}?code=${encodeURIComponent(code)}${key==="ES"?"&tab=matches":""}`:"/group-sports";}

// Exactly one event. Never fall back to the first event on invalid links or missing rights.
export default function ScopedSportAwards({eventId}:{eventId:string}) {
  const [event,setEvent]=useState<CertificateEvent|null>(null);
  const [role,setRole]=useState<CertificateContext["role"]|null>(null);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [publishedLabels,setPublishedLabels]=useState<Label[]>([]);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const request=useRef(0),active=useRef(false),mutation=useRef(false);
  const load=useCallback(async()=>{
    const seq=++request.current;const current=()=>active.current&&request.current===seq;
    setLoading(true);setError("");setPreview(null);setEvent(null);setPublishedLabels([]);
    try {
      if(!validEventId(eventId))throw new Error("ลิงก์ไม่มีรหัสรายการที่ถูกต้อง กรุณากลับไปเลือกกีฬาและรุ่นใหม่");
      const auth=await supabase.auth.getUser();if(auth.error||!auth.data.user)throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีกรรมการที่ได้รับมอบหมาย");
      const c=await supabase.rpc("sports_cert_context");if(c.error)throw c.error;
      const ctx=c.data as CertificateContext;
      if(ctx.role!=="official"&&ctx.role!=="admin")throw new Error("บัญชีนี้ไม่มีสิทธิ์บันทึกอันดับรางวัล");
      const selected=ctx.events.find(e=>e.id.toLowerCase()===eventId.toLowerCase());
      if(!selected)throw new Error("ไม่พบรายการนี้ในสิทธิ์ของบัญชี กรุณาติดต่อผู้ดูแล ไม่เปลี่ยนไปยังรายการอื่นอัตโนมัติ");
      if(!current())return;
      setEvent(selected);setRole(ctx.role);
      const response=await supabase.rpc("sports_unified_preview_v1",{p_event:selected.id});if(response.error)throw response.error;
      const p=response.data as Preview;
      if(!p||p.event_id!==selected.id||!Array.isArray(p.placements)||!Array.isArray(p.labels))throw new Error("ข้อมูลรายการไม่ตรงกับที่เลือก กรุณาโหลดใหม่");
      if(!current())return;
      setPreview(p);
      // Published results are read-only; if detail is not permitted, still show the receipt.
      if(p.status==="published"){
        try{
          const [d,a]=await Promise.all([supabase.rpc("sports_cert_result_details",{p_event:selected.id}),supabase.rpc("sports_cert_event_entries",{p_event:selected.id})]);
          if(current()&&!d.error&&!a.error){const detail=d.data as CertificateResult;const entries=(a.data||[]) as CertificateEntry[];setPublishedLabels((detail?.placements||[]).map(x=>{const en=entries.find(y=>y.id===x.entry_id);return {...x,school:en?.school_name||"ข้อมูลผู้รับรางวัลไม่สามารถแสดงได้",entry_name:en?.entry_name||""};}));}
        }catch{/* receipt still available */}
      }
    }catch(e){if(current())setError(errorText(e));}finally{if(current())setLoading(false);}
  },[eventId]);
  useEffect(()=>{active.current=true;void load();return()=>{active.current=false;request.current++;};},[load]);
  const exact=!!event&&event.id.toLowerCase()===eventId.toLowerCase()&&preview?.event_id===event.id;
  const ready=!!(exact&&event?.can_record&&preview?.can_record&&preview.status==="ready"&&preview.placements.length>0&&preview.labels.length===preview.placements.length&&preview.placements.every(x=>preview.labels.some(y=>x.rank===y.rank&&x.slot===y.slot&&x.entry_id===y.entry_id)));
  async function finalize(){
    if(mutation.current||busy||loading||!event||!preview||!ready)return;
    mutation.current=true;setBusy(true);setError("");setNotice("");
    try{
      if(!await sportsConfirm(`ยืนยันบันทึกอันดับรางวัลของ ${event.sport_name}? ระบบจะตรวจผลอีกครั้งก่อนประกาศเหรียญและออกเกียรติบัตร`))return;
      const r=await supabase.rpc("sports_unified_finalize_v1",{p_event:event.id,p_expected:preview.placements});if(r.error)throw r.error;
      const receipt=r.data as Receipt;if(!receipt?.consistent)throw new Error("ยังไม่ยืนยันความสอดคล้อง กรุณาโหลดผลล่าสุด");
      setNotice(`ประกาศผลสำเร็จ · ${receipt.medals} เหรียญ · ${receipt.certificates} เกียรติบัตร`);
      await load();
    }catch(e){setError(errorText(e));setPreview(null);}finally{mutation.current=false;setBusy(false);}
  }
  const single=event?.event_type==="athletics"||["GS3-BB-15M","GS3-BB-15F","GS3-BB-UF"].includes(event?.event_code||"");
  const rows:CertificatePlacement[]=exact&&preview?.status==="published"?publishedLabels:ready?preview!.placements:event&&!event.event_code?.startsWith("GS3-BX-")?emptyPlacements(single):[];
  return <main className="min-h-screen bg-[#eaf5ed] pb-12 text-slate-900">
    <header className="bg-gradient-to-r from-[#07123d] via-[#1246cb] to-[#009bdd] px-4 py-7 text-white"><div className="mx-auto max-w-6xl">
      <Link href="/group-sports/officials/my" className="text-sm font-bold underline">← กลับศูนย์กรรมการกีฬา</Link>
      <p className="mt-4 text-xs font-bold tracking-widest text-amber-300">PHULANGKA GAMES 2026 · CERTIFICATES</p><h1 className="mt-2 text-2xl font-black sm:text-3xl">บันทึกอันดับรางวัล</h1><p className="mt-2 text-sm text-blue-100">ตรวจสอบอันดับจากผลการแข่งขัน · ยืนยันครั้งเดียว · เหรียญและเกียรติบัตร</p>
    </div></header>
    <div className="mx-auto mt-5 max-w-6xl space-y-4 px-4">
      {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">{error}</p>}
      {notice&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">{notice}</p>}
      <section className={panel}><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-black text-blue-950">รายการแข่งขันที่เลือก</h2><p className="mt-1 text-sm text-slate-600">เฉพาะรายการที่เปิดจากหน้ากีฬา ไม่สามารถสลับไปยังรุ่นอื่นในหน้านี้</p></div><button type="button" className={secondary} disabled={busy||loading} onClick={()=>{setNotice("");void load();}}>โหลดข้อมูลล่าสุด</button></div>
        {event&&<><div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3"><p className="font-bold text-blue-950">{event.sport_name}</p><p className="mt-1 text-xs text-slate-600">{event.event_code} · {event.can_record?"ได้รับมอบหมายสิทธิ์ประกาศ":"ตรวจสอบได้ แต่ยังไม่มีสิทธิ์ประกาศ"}</p></div><Link href={sportHref(event)} className="mt-3 inline-block text-sm font-bold text-blue-800 underline">กลับหน้ากีฬา</Link></>}
      </section>
      {loading&&<div className={panel}>กำลังตรวจสอบสิทธิ์และผลการแข่งขัน...</div>}
      {event&&<section className={panel}><h2 className="text-lg font-black text-blue-950">บันทึกอันดับรางวัล — {event.sport_name}</h2>
        {exact&&preview&&preview.total>0&&<div className="mt-3"><p className="text-sm">ผลที่เสร็จแล้ว {preview.done} / {preview.total} {event.event_type==="athletics"?"ช่วง":"คู่"}</p><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-emerald-600" style={{width:`${Math.min(100,Math.max(0,100*preview.done/preview.total))}%`}}/></div></div>}
        {exact&&preview&&preview.status!=="ready"&&preview.status!=="published"&&<p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{messages[preview.status]||"ยังไม่พร้อมยืนยันอันดับ กรุณาตรวจสอบผลการแข่งขัน"}</p>}
        {ready&&<p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">ระบบดึงอันดับจากผลที่บันทึกแล้ว กรุณาตรวจสอบก่อนยืนยัน ไม่ต้องกรอกอันดับซ้ำ</p>}
        <div className="mt-4 space-y-3">{rows.map(p=>{const label=(preview?.status==="published"?publishedLabels:ready?preview?.labels:[])?.find(l=>l.rank===p.rank&&l.slot===p.slot&&l.entry_id===p.entry_id);return <div key={`${p.rank}-${p.slot}`} className={`rounded-xl border p-3 ${p.rank===1?"border-amber-200 bg-amber-50":p.rank===2?"border-slate-200 bg-slate-50":"border-orange-200 bg-orange-50"}`}><div className="flex items-center gap-3"><span className="text-2xl" aria-hidden="true">{p.rank===1?"🥇":p.rank===2?"🥈":"🥉"}</span><div><p className="text-xs font-bold">อันดับ {p.rank}{p.slot===2?" ร่วม":""}</p><p className="font-bold">{awardName(p)}</p></div></div><div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-sm" aria-label={awardName(p)}>{label?<><b>{label.school}</b>{label.entry_name&&<p className="mt-1 text-xs text-slate-600">{label.entry_name}</p>}</>:<span className="text-slate-500">รอผลการแข่งขันที่ยืนยันได้</span>}</div></div>;})}</div>
        {exact&&preview?.status==="published"?<div className="mt-4 rounded-xl bg-emerald-50 p-4"><b>ประกาศผลแล้ว · ไม่สามารถประกาศซ้ำ</b>{preview.receipt&&<p className="mt-2 text-sm">{preview.receipt.ranks} อันดับ · {preview.receipt.medals} เหรียญ · {preview.receipt.certificates} เกียรติบัตร · {preview.receipt.consistent?"ข้อมูลสอดคล้องกัน":"ต้องให้ผู้ดูแลตรวจสอบ"}</p>}{role==="admin"&&<Link href="/group-sports/results/corrections" className="mt-2 inline-block text-sm font-bold text-blue-800 underline">แก้ไขผลหลังประกาศ (ผู้ดูแล)</Link>}</div>:<><p className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">เมื่อยืนยันสำเร็จ ระบบจะประกาศอันดับ อัปเดตเหรียญ และออกเกียรติบัตร โดยตรวจสอบอันดับจากฐานข้อมูลซ้ำก่อนบันทึก</p><button type="button" disabled={!ready||loading||busy} onClick={()=>void finalize()} className={`${primary} mt-3`}>{busy?"กำลังบันทึก...":"ยืนยันบันทึกอันดับรางวัล"}</button></>}
      </section>}
    </div>
  </main>;
}
