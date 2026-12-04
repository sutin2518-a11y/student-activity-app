"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";
import { emptyPlacements, certificateAward, type CertificateContext, type CertificateEvent, type CertificatePlacement, type CertificateEntry, type CertificateResult } from "@/lib/group-sports/certificates";

type DirectEntry = {id:string; school_name:string; entry_name:string; athletes:string[]};
type DirectContext = {event_id:string; allowed:boolean; reason:string; entries:DirectEntry[]; counts:number[]; three_team_exception?:boolean};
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
  const [mode,setMode]=useState<"auto"|"direct">("auto");
  const [direct,setDirect]=useState<DirectContext|null>(null),[directLoading,setDirectLoading]=useState(false),[directError,setDirectError]=useState("");
  const [bronze,setBronze]=useState<number|null>(null),[picks,setPicks]=useState<CertificatePlacement[]>([]),[confirmed,setConfirmed]=useState(false);
  const directRequest=useRef(0);
  const request=useRef(0),active=useRef(false),mutation=useRef(false);
  const load=useCallback(async()=>{
    const seq=++request.current;const current=()=>active.current&&request.current===seq;
    setLoading(true);setError("");setPreview(null);setEvent(null);setPublishedLabels([]);directRequest.current++;setDirect(null);setDirectLoading(false);setDirectError("");setMode("auto");setBronze(null);setPicks([]);setConfirmed(false);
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
      // v33.59.3d: direct-first for all permitted unpublished events. The existing
      // preview and publication RPCs remain the authority; automatic mode remains available.
      if(selected.can_record&&p.can_record&&p.status!=="published"){
        setMode("direct");setDirectLoading(true);
        const ds=++directRequest.current;
        try{
          const result=await supabase.rpc("sports_direct_award_context_v1",{p_event:selected.id});
          if(result.error)throw result.error;
          const d=result.data as DirectContext;
          if(!d||d.event_id!==selected.id||!Array.isArray(d.entries)||!Array.isArray(d.counts)||d.counts.some(n=>![0,1,2].includes(n)))throw new Error("ข้อมูลรายการไม่ตรงกัน");
          if(current()&&ds===directRequest.current){setDirect(d);if(d.counts.length===1){const n=d.counts[0];setBronze(n);setPicks(emptyPlacements(n!==2).filter(x=>n!==0||x.rank!==3));}}
        }catch(e){if(current()&&ds===directRequest.current)setDirectError(errorText(e));}
        finally{if(current()&&ds===directRequest.current)setDirectLoading(false);}
      }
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
  const canDirect=!!(exact&&event?.can_record&&preview?.can_record&&preview.status!=="published");
  function chooseBronze(n:number|null){
    setBronze(n);setConfirmed(false);
    setPicks(n===null?[]:emptyPlacements(n!==2).filter(p=>n!==0||p.rank!==3));
  }
  async function openDirect(){
    if(!event||!canDirect||busy||directLoading)return;
    setMode("direct");setDirect(null);chooseBronze(null);setDirectError("");setDirectLoading(true);
    const seq=++directRequest.current;
    try{
      const r=await supabase.rpc("sports_direct_award_context_v1",{p_event:event.id});if(r.error)throw r.error;
      const d=r.data as DirectContext;
      if(!d||d.event_id!==event.id||!Array.isArray(d.entries)||!Array.isArray(d.counts)||d.counts.some(n=>![0,1,2].includes(n)))throw new Error("ข้อมูลรายการไม่ตรงกัน");
      if(!active.current||seq!==directRequest.current)return;
      setDirect(d);if(d.counts.length===1)chooseBronze(d.counts[0]);
    }catch(e){if(active.current&&seq===directRequest.current)setDirectError(errorText(e));}
    finally{if(active.current&&seq===directRequest.current)setDirectLoading(false);}
  }
  const directReady=!!(canDirect&&direct?.allowed&&direct.event_id===event?.id&&bronze!==null&&direct.counts.includes(bronze)&&confirmed&&picks.length===bronze+2&&picks.every(p=>direct.entries.some(e=>e.id===p.entry_id))&&new Set(picks.map(p=>p.entry_id)).size===picks.length);
  async function publishDirect(){
    if(mutation.current||busy||loading||!event||!directReady||bronze===null)return;
    mutation.current=true;setBusy(true);setDirectError("");setNotice("");
    try{
      const summary=picks.map(p=>{const en=direct?.entries.find(e=>e.id===p.entry_id);return `อันดับ ${p.rank}${p.slot===2?" ร่วม":""}: ${en?.school_name||""} ${en?.athletes.join(" / ")||en?.entry_name||""}`;}).join("\n");
      if(!await sportsConfirm(`ยืนยันผลอย่างเป็นทางการของ ${event.sport_name}\n${summary}${direct?.three_team_exception?"\nรับรองว่ามีผู้แข่งขันจริง 3 ทีม และผู้จัดอนุญาตให้มีอันดับ 3 เพียงทีมเดียว":""}\nระบบจะประกาศผล เหรียญ และเกียรติบัตร โดยไม่สร้างคะแนนรายคู่`))return;
      const r=await supabase.rpc("sports_direct_award_submit_v1",{p_event:event.id,p_awards:picks,p_bronze:bronze,p_confirm:true});if(r.error)throw r.error;
      const receipt=r.data as Receipt;if(!receipt?.consistent)throw new Error("ยังไม่ยืนยันความสอดคล้อง กรุณาโหลดข้อมูลล่าสุด");
      setNotice(`ประกาศอันดับโดยตรงสำเร็จ · ${receipt.medals} เหรียญ · ${receipt.certificates} เกียรติบัตร`);await load();
    }catch(e){setDirectError(errorText(e));setConfirmed(false);}finally{mutation.current=false;setBusy(false);}
  }
  const single=event?.event_type==="athletics"||["GS3-BB-15M","GS3-BB-15F","GS3-BB-UF"].includes(event?.event_code||"");
  const rows:CertificatePlacement[]=exact&&preview?.status==="published"?publishedLabels:ready?preview!.placements:event&&!event.event_code?.startsWith("GS3-BX-")?emptyPlacements(single):[];
  return <main className="min-h-screen bg-[#eaf5ed] pb-12 text-slate-900">
    <header className="bg-gradient-to-r from-[#07123d] via-[#1246cb] to-[#009bdd] px-4 py-7 text-white"><div className="mx-auto max-w-6xl">
      <Link href={`/group-sports/officials/my?event=${encodeURIComponent(eventId)}`} className="text-sm font-bold underline">← กลับศูนย์กรรมการกีฬา</Link>
      <p className="mt-4 text-xs font-bold tracking-widest text-amber-300">PHULANGKA GAMES 2026 · CERTIFICATES</p><h1 className="mt-2 text-2xl font-black sm:text-3xl">บันทึกอันดับรางวัล</h1><p className="mt-2 text-sm text-blue-100">บันทึกอันดับโดยตรงเป็นหลัก · คำนวณจากผลได้เมื่อข้อมูลครบ · เหรียญและเกียรติบัตร</p>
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
        {canDirect&&<div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="วิธีบันทึกอันดับ"><button type="button" disabled={busy||loading} aria-pressed={mode==="auto"} className={mode==="auto"?primary:secondary} onClick={()=>{directRequest.current++;setDirectLoading(false);setMode("auto");setConfirmed(false);}}>คำนวณจากผลการแข่งขัน</button><button type="button" disabled={busy||loading||directLoading} aria-pressed={mode==="direct"} className={mode==="direct"?primary:secondary} onClick={()=>void openDirect()}>บันทึกอันดับโดยตรง</button></div>}
        {mode==="direct"&&canDirect?<div className="mt-4 space-y-3">
          <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900">ใช้เมื่อมีผลอันดับที่รับรองแล้ว ไม่ต้องกรอกคะแนนรายคู่ย้อนหลัง ระบบจะตรวจสอบใบสมัครและสิทธิ์ก่อนประกาศ</p>
          {directLoading&&<p>กำลังโหลดรายชื่อผู้เข้าแข่งขัน...</p>}
          {directError&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{directError}</p>}
          {direct&&!direct.allowed&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{direct.reason||"ยังไม่พร้อมบันทึกอันดับโดยตรง"}</p>}
          {direct?.allowed&&<>
            <p className="text-sm text-slate-600">ใบสมัครที่ผ่านเงื่อนไข {direct.entries.length} รายการ · ผู้ได้รับรางวัลต้องมีใบสมัครที่ผ่านเงื่อนไข ไม่ต้องรอทุกโรงเรียน</p>{role==="admin"&&<Link prefetch={false} href="/group-sports?section=registration" className="inline-block text-sm font-bold text-blue-800 underline">ตรวจสอบ/เพิ่มใบสมัครที่ขาดผ่านระบบลงทะเบียนเดิม →</Link>}
            {direct.three_team_exception&&<p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">พบใบสมัครที่ผ่านเงื่อนไข 3 ทีมจาก 3 โรงเรียน จึงเปิดให้บันทึกอันดับ 1–3 โดยไม่มีอันดับ 3 ร่วม เฉพาะเมื่อผู้จัดยืนยันว่ามีผู้แข่งขันจริง 3 ทีมและอนุญาตให้รางวัลเช่นนี้ หากมีทีมที่ยังลงทะเบียนไม่ครบ ให้แก้ใบสมัครก่อนแล้วโหลดข้อมูลใหม่</p>}
            {direct.counts.length>1&&<label className="block text-sm font-bold">กติการางวัลที่ยืนยันแล้ว<select className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2" disabled={busy} value={bronze??""} onChange={e=>chooseBronze(e.target.value===""?null:Number(e.target.value))}><option value="">เลือกจำนวนอันดับ 3 ตามผลทางการ</option>{direct.counts.map(n=><option key={n} value={n}>{n===2?"อันดับ 3 ร่วม (2 เหรียญทองแดง)":n===1?"อันดับ 3 เพียง 1 คน/ทีม":"ไม่มีอันดับ 3"}</option>)}</select></label>}
            {picks.map((p,i)=><div key={`${p.rank}-${p.slot}`} className={`rounded-xl border p-3 ${p.rank===1?"border-amber-200 bg-amber-50":p.rank===2?"border-slate-200 bg-slate-50":"border-orange-200 bg-orange-50"}`}><label className="block font-bold" htmlFor={`direct-${i}`}>{p.rank===1?"🥇":p.rank===2?"🥈":"🥉"} อันดับ {p.rank}{p.slot===2?" ร่วม":""} — {awardName(p)}</label><select id={`direct-${i}`} className="mt-3 min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" disabled={busy} value={p.entry_id} onChange={e=>{setConfirmed(false);setPicks(old=>old.map((x,j)=>j===i?{...x,entry_id:e.target.value}:x));}}><option value="">เลือกโรงเรียน / ผู้แข่งขัน</option>{direct.entries.map(en=><option key={en.id} value={en.id} disabled={picks.some((x,j)=>j!==i&&x.entry_id===en.id)}>{en.school_name} — {en.athletes.join(" / ")||en.entry_name}</option>)}</select></div>)}
            <label className="flex items-start gap-2 rounded-lg border border-blue-100 p-3 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} disabled={busy||bronze===null} onChange={e=>setConfirmed(e.target.checked)}/>{direct.three_team_exception?"ข้าพเจ้ารับรองว่าการแข่งขันสิ้นสุดแล้ว มีผู้แข่งขันจริงเพียง 3 ทีม ผู้จัดรับรองให้มีอันดับ 3 เพียงทีมเดียว และรายชื่อตรงกับผลทางการ":"ข้าพเจ้ารับรองว่าการแข่งขันสิ้นสุดแล้ว รายชื่อ อันดับ และกติการางวัลตรงกับผลอย่างเป็นทางการ"}</label>
            <button type="button" className={primary} disabled={!directReady||busy||loading} onClick={()=>void publishDirect()}>{busy?"กำลังบันทึก...":"ยืนยันบันทึกอันดับรางวัล"}</button>
          </>}
        </div>:<>
        {exact&&preview&&preview.status!=="ready"&&preview.status!=="published"&&<p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{messages[preview.status]||"ยังไม่พร้อมยืนยันอันดับ กรุณาตรวจสอบผลการแข่งขัน"}</p>}
        {ready&&<p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">ระบบดึงอันดับจากผลที่บันทึกแล้ว กรุณาตรวจสอบก่อนยืนยัน ไม่ต้องกรอกอันดับซ้ำ</p>}
        <div className="mt-4 space-y-3">{rows.map(p=>{const label=(preview?.status==="published"?publishedLabels:ready?preview?.labels:[])?.find(l=>l.rank===p.rank&&l.slot===p.slot&&l.entry_id===p.entry_id);return <div key={`${p.rank}-${p.slot}`} className={`rounded-xl border p-3 ${p.rank===1?"border-amber-200 bg-amber-50":p.rank===2?"border-slate-200 bg-slate-50":"border-orange-200 bg-orange-50"}`}><div className="flex items-center gap-3"><span className="text-2xl" aria-hidden="true">{p.rank===1?"🥇":p.rank===2?"🥈":"🥉"}</span><div><p className="text-xs font-bold">อันดับ {p.rank}{p.slot===2?" ร่วม":""}</p><p className="font-bold">{awardName(p)}</p></div></div><div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-sm" aria-label={awardName(p)}>{label?<><b>{label.school}</b>{label.entry_name&&<p className="mt-1 text-xs text-slate-600">{label.entry_name}</p>}</>:<span className="text-slate-500">รอผลการแข่งขันที่ยืนยันได้</span>}</div></div>;})}</div>
        {exact&&preview?.status==="published"?<div className="mt-4 rounded-xl bg-emerald-50 p-4"><b>ประกาศผลแล้ว · ไม่สามารถประกาศซ้ำ</b>{preview.receipt&&<p className="mt-2 text-sm">{preview.receipt.ranks} อันดับ · {preview.receipt.medals} เหรียญ · {preview.receipt.certificates} เกียรติบัตร · {preview.receipt.consistent?"ข้อมูลสอดคล้องกัน":"ต้องให้ผู้ดูแลตรวจสอบ"}</p>}{role==="admin"&&<Link href="/group-sports/results/corrections" className="mt-2 inline-block text-sm font-bold text-blue-800 underline">แก้ไขผลหลังประกาศ (ผู้ดูแล)</Link>}</div>:<><p className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">เมื่อยืนยันสำเร็จ ระบบจะประกาศอันดับ อัปเดตเหรียญ และออกเกียรติบัตร โดยตรวจสอบอันดับจากฐานข้อมูลซ้ำก่อนบันทึก</p><button type="button" disabled={!ready||loading||busy} onClick={()=>void finalize()} className={`${primary} mt-3`}>{busy?"กำลังบันทึก...":"ยืนยันบันทึกอันดับรางวัล"}</button></>}
        </>}
      </section>}
    </div>
  </main>;
}
