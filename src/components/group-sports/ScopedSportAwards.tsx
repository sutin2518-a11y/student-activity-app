"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";
import { emptyPlacements, certificateAward, type CertificateContext, type CertificateEvent, type CertificatePlacement, type CertificateEntry, type CertificateResult } from "@/lib/group-sports/certificates";

type DirectMember = {id:string;name:string;position:number|null};
type DirectEntry = {id:string; school_name:string; entry_name:string; athletes:string[];members?:DirectMember[]};
const isFlexibleTeam=(e:CertificateEvent)=>/^GS3-(FB|FS|BB|VB|ST|PT|TT)-/.test(e.event_code||"")&&e.event_code!=="GS3-ST-UM"&&e.event_type!=="athletics";
const isAthletics=(e:CertificateEvent)=>e.event_code?.startsWith("GS3-AT-")===true;
type DirectContext = {event_id:string; allowed:boolean; reason:string; entries:DirectEntry[]; counts:number[]; three_team_exception?:boolean; takraw_pending_bronze?:boolean; flexible_bronze?:boolean; boxing_direct?:boolean; athletics_direct?:boolean;athlete_count?:number};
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

// Append-only path: existing takraw exception or an explicitly pending team result.
type LateBronzeContext={event_id:string;pending:boolean;updated_at?:string;entries:DirectEntry[];next_slot?:number;target_count?:number};
function TakrawLateBronze({eventId,onSaved,flexible=false}:{eventId:string;onSaved:(message:string)=>void;flexible?:boolean}){
  const [data,setData]=useState<LateBronzeContext|null>(null),[selected,setSelected]=useState("");
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const active=useRef(false),seq=useRef(0),mutation=useRef(false);
  const refresh=useCallback(async()=>{
    const request=++seq.current;setLoading(true);setError("");setSelected("");setData(null);
    try{
      const r=await supabase.rpc(flexible?"sports_team_late_bronze_context_594l94":"sports_takraw_late_bronze_context_594l93",{p_event:eventId});if(r.error)throw r.error;
      const d=r.data as LateBronzeContext;
      if(!d||d.event_id!==eventId||!Array.isArray(d.entries)||(d.pending&&!d.updated_at))throw new Error("ข้อมูลรายการไม่ตรงกัน");
      if(active.current&&request===seq.current)setData(d);
    }catch(e){if(active.current&&request===seq.current)setError(errorText(e));}
    finally{if(active.current&&request===seq.current)setLoading(false);}
  },[eventId,flexible]);
  useEffect(()=>{active.current=true;void refresh();return()=>{active.current=false;seq.current++;};},[refresh]);
  async function append(){
    if(mutation.current||busy||loading||!data?.pending||!data.updated_at)return;
    const entry=data.entries.find(e=>e.id===selected);if(!entry)return;
    mutation.current=true;setBusy(true);setError("");
    try{
      if(!await sportsConfirm(`รับรองว่า ${entry.school_name} ได้อันดับ 3${(data.next_slot??2)===2?" ร่วม":""} ตามผลจริง และส่งรายชื่อครบแล้ว? จะเพิ่มเฉพาะทีมนี้`))return;
      const r=await supabase.rpc(flexible?"sports_team_late_bronze_submit_594l94":"sports_takraw_late_bronze_submit_594l93",{p_event:eventId,p_entry:entry.id,p_expected_updated_at:data.updated_at,p_confirm:true});if(r.error)throw r.error;
      const receipt=r.data as Receipt&{new_certificates:number;numbering_enabled:boolean};
      if(!receipt?.consistent||receipt.medals!==2+(data.next_slot??2))throw new Error("กรุณาโหลดผลล่าสุดเพื่อตรวจสอบ");
      if(active.current)onSaved(`เพิ่มอันดับ 3${(data.next_slot??2)===2?" ร่วม":""} สำเร็จ · ${receipt.new_certificates} เกียรติบัตรใหม่${receipt.numbering_enabled?"":" · ตรวจสอบการจัดสรรเลขในทะเบียนกลาง"}`);
    }catch(e){if(active.current)setError(errorText(e));}
    finally{mutation.current=false;if(active.current)setBusy(false);}
  }
  if(!loading&&!error&&!data?.pending)return null;
  return <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><b>🥉 อันดับ 3 {(data?.next_slot??2)===2?"ร่วม (ทีมที่ 2)":"(ทีมที่ 1)"}</b><button type="button" className={secondary} disabled={loading||busy} onClick={()=>void refresh()}>โหลดรายชื่อใหม่</button></div>
    {loading?<p className="text-sm">กำลังโหลดรายชื่อ...</p>:error?<p role="alert" className="text-sm text-red-800">{error}</p>:data?.entries.length===0?<p className="text-sm">รอโรงเรียนส่งรายชื่อ</p>:data?.pending?<>
      <label className="block text-sm font-bold">โรงเรียน<select className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2" value={selected} disabled={busy} onChange={e=>setSelected(e.target.value)}><option value="">เลือกโรงเรียน</option>{data.entries.map(e=><option key={e.id} value={e.id}>{e.school_name} — {e.athletes.join(" / ")||e.entry_name}</option>)}</select></label>
      <button type="button" className={primary} disabled={!selected||busy} onClick={()=>void append()}>{busy?"กำลังบันทึก...":((data.next_slot??2)===2?"เพิ่มอันดับ 3 ร่วม":"เพิ่มอันดับ 3")}</button>
    </>:null}
  </div>;
}

// Exactly one event. Never fall back to the first event on invalid links or missing rights.
export default function ScopedSportAwards({eventId}:{eventId:string}) {
  const router=useRouter();
  const [selectedEventId,setSelectedEventId]=useState(eventId);
  const [availableEvents,setAvailableEvents]=useState<CertificateEvent[]>([]);
  const [event,setEvent]=useState<CertificateEvent|null>(null);
  const [role,setRole]=useState<CertificateContext["role"]|null>(null);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [publishedLabels,setPublishedLabels]=useState<Label[]>([]);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const [mode,setMode]=useState<"auto"|"direct">("auto");
  const [direct,setDirect]=useState<DirectContext|null>(null),[directLoading,setDirectLoading]=useState(false),[directError,setDirectError]=useState("");
  const [bronze,setBronze]=useState<number|null>(null),[picks,setPicks]=useState<CertificatePlacement[]>([]),[confirmed,setConfirmed]=useState(false);
  const [pendingBronze,setPendingBronze]=useState(false);
  const [twoTeamTarget,setTwoTeamTarget]=useState<number|null>(null);
  const [memberPicks,setMemberPicks]=useState<Record<number,string[]>>({});
  const directRequest=useRef(0);
  const request=useRef(0),active=useRef(false),mutation=useRef(false);
  const load=useCallback(async()=>{
    const targetEventId=selectedEventId;
    const seq=++request.current;const current=()=>active.current&&request.current===seq;
    setLoading(true);setError("");setPreview(null);setEvent(null);setPublishedLabels([]);directRequest.current++;setDirect(null);setDirectLoading(false);setDirectError("");setMode("auto");setBronze(null);setPendingBronze(false);setTwoTeamTarget(null);setPicks([]);setMemberPicks({});setConfirmed(false);
    try {
      if(!validEventId(targetEventId))throw new Error("ลิงก์ไม่มีรหัสรายการที่ถูกต้อง กรุณากลับไปเลือกกีฬาและรุ่นใหม่");
      const auth=await supabase.auth.getUser();if(auth.error||!auth.data.user)throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีกรรมการที่ได้รับมอบหมาย");
      const c=await supabase.rpc("sports_cert_context");if(c.error)throw c.error;
      const ctx=c.data as CertificateContext;
      if(ctx.role!=="official"&&ctx.role!=="admin")throw new Error("บัญชีนี้ไม่มีสิทธิ์บันทึกอันดับรางวัล");
      if(!current())return;
      const selected=ctx.events.find(e=>e.id.toLowerCase()===targetEventId.toLowerCase());
      if(!selected)throw new Error("ไม่พบรายการนี้ในสิทธิ์ของบัญชี กรุณาติดต่อผู้ดูแล ไม่เปลี่ยนไปยังรายการอื่นอัตโนมัติ");

      // Scope the in-page selector to the current sport only.
      // Event codes follow the pattern GS3-BX-36M, GS3-AT-025, etc.
      // Comparing the competition + sport segments prevents unrelated sports
      // from appearing while retaining every event of the same sport.
      const selectedSportScope=(selected.event_code||"").split("-").slice(0,2).join("-");
      const sameSportEvents=ctx.events.filter(item=>{
        if(item.id.toLowerCase()===selected.id.toLowerCase())return true;
        const itemScope=(item.event_code||"").split("-").slice(0,2).join("-");
        if(selectedSportScope && itemScope)return itemScope===selectedSportScope;
        return item.sport_name===selected.sport_name;
      });
      setAvailableEvents(sameSportEvents);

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
          const result=await supabase.rpc(isAthletics(selected)?"sports_ath_direct_context_594i":"sports_direct_award_context_v1",{p_event:selected.id});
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
  },[selectedEventId]);
  useEffect(()=>{active.current=true;void load();return()=>{active.current=false;request.current++;};},[load]);
  useEffect(()=>{setSelectedEventId(eventId);},[eventId]);
  const exact=!!event&&event.id.toLowerCase()===selectedEventId.toLowerCase()&&preview?.event_id===event.id;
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
    setBronze(n);setPendingBronze(false);setTwoTeamTarget(null);setConfirmed(false);setMemberPicks({});
    setPicks(n===null?[]:emptyPlacements(n!==2).filter(p=>n!==0||p.rank!==3));
  }
  async function openDirect(){
    if(!event||!canDirect||busy||directLoading)return;
    setMode("direct");setDirect(null);chooseBronze(null);setDirectError("");setDirectLoading(true);
    const seq=++directRequest.current;
    try{
      const r=await supabase.rpc(isAthletics(event)?"sports_ath_direct_context_594i":"sports_direct_award_context_v1",{p_event:event.id});if(r.error)throw r.error;
      const d=r.data as DirectContext;
      if(!d||d.event_id!==event.id||!Array.isArray(d.entries)||!Array.isArray(d.counts)||d.counts.some(n=>![0,1,2].includes(n)))throw new Error("ข้อมูลรายการไม่ตรงกัน");
      if(!active.current||seq!==directRequest.current)return;
      setDirect(d);if(d.counts.length===1)chooseBronze(d.counts[0]);
    }catch(e){if(active.current&&seq===directRequest.current)setDirectError(errorText(e));}
    finally{if(active.current&&seq===directRequest.current)setDirectLoading(false);}
  }
  const selectedMembers=(p:CertificatePlacement,i:number)=>{
    const en=direct?.entries.find(e=>e.id===p.entry_id);
    return (en?.members??[]).filter(m=>(memberPicks[i]??[]).includes(m.id));
  };
  const athMembersReady=!direct?.athletics_direct||([1,4].includes(direct.athlete_count??0)&&picks.every((p,i)=>selectedMembers(p,i).length===direct.athlete_count));
  const directReady=!!(athMembersReady&&canDirect&&direct?.allowed&&direct.event_id===event?.id&&bronze!==null&&direct.counts.includes(bronze)&&confirmed&&(!direct.flexible_bronze||bronze!==0||twoTeamTarget!==null)&&picks.length===bronze+2&&picks.every(p=>direct.entries.some(e=>e.id===p.entry_id))&&new Set(picks.map(p=>p.entry_id)).size===picks.length);
  async function publishDirect(){
    if(mutation.current||busy||loading||!event||!directReady||bronze===null)return;
    mutation.current=true;setBusy(true);setDirectError("");setNotice("");
    try{
      const summary=picks.map((p,i)=>{const en=direct?.entries.find(e=>e.id===p.entry_id);return `อันดับ ${p.rank}${p.slot===2?" ร่วม":""}: ${en?.school_name||""} ${(direct?.athletics_direct?selectedMembers(p,i).map(m=>m.name).join(" / "):en?.athletes.join(" / "))||en?.entry_name||""}`;}).join("\n");
      if(!await sportsConfirm(`ยืนยันผลอย่างเป็นทางการของ ${event.sport_name}\n${summary}${direct?.flexible_bronze&&bronze===0?(twoTeamTarget?`\nรับรองว่ามีอันดับ 3 จริง ${twoTeamTarget} ทีม แต่ยังไม่ส่งรายชื่อ และจะเพิ่มภายหลัง`:"\nรับรองว่าผลจริงไม่มีอันดับ 3"): (direct?.takraw_pending_bronze||pendingBronze)&&bronze===1?"\nรับรองว่าอันดับ 3 ร่วมอีกทีมยังไม่ส่งรายชื่อและจะเพิ่มภายหลัง":direct?.three_team_exception?"\nรับรองว่ามีผู้แข่งขันจริง 3 ทีม และผู้จัดอนุญาตให้มีอันดับ 3 เพียงทีมเดียว":""}\nระบบจะประกาศผล เหรียญ และเกียรติบัตร โดยไม่สร้างคะแนนรายคู่${direct?.boxing_direct?"\nมวย: ประกาศแล้วจะล็อกการนำเข้าสาย/ผลชกย้อนหลัง และยังไม่มีเมนูแก้ไขผลมวยหลังประกาศ":""}`))return;
      const r=direct?.athletics_direct
        ?await supabase.rpc("sports_ath_direct_submit_594i",{p_event:event.id,p_awards:picks.map((p,i)=>({...p,members:selectedMembers(p,i).map(m=>({id:m.id,name:m.name}))})),p_confirm:true})
        :direct?.flexible_bronze&&bronze===0?await supabase.rpc("sports_two_team_award_submit_594l97",{p_event:event.id,p_awards:picks,p_target:twoTeamTarget,p_confirm:true})
        :direct?.flexible_bronze?await supabase.rpc("sports_team_award_submit_594l94",{p_event:event.id,p_awards:picks,p_bronze:bronze,p_confirm:true,p_pending:pendingBronze})
        :await supabase.rpc("sports_direct_award_submit_v1",{p_event:event.id,p_awards:picks,p_bronze:bronze,p_confirm:true});if(r.error)throw r.error;
      const receipt=r.data as Receipt;if(!receipt?.consistent)throw new Error("ยังไม่ยืนยันความสอดคล้อง กรุณาโหลดข้อมูลล่าสุด");
      setNotice(`ประกาศอันดับโดยตรงสำเร็จ · ${receipt.medals} เหรียญ · ${receipt.certificates} เกียรติบัตร`);await load();
    }catch(e){setDirectError(errorText(e));setConfirmed(false);}finally{mutation.current=false;setBusy(false);}
  }
  const single=event?.event_type==="athletics"||["GS3-BB-15M","GS3-BB-15F","GS3-BB-UF"].includes(event?.event_code||"");
  const rows:CertificatePlacement[]=exact&&preview?.status==="published"?publishedLabels:ready?preview!.placements:event&&!event.event_code?.startsWith("GS3-BX-")?emptyPlacements(single):[];
  return <main className="min-h-screen bg-[#eaf5ed] pb-12 text-slate-900">
    <header className="bg-gradient-to-r from-[#07123d] via-[#1246cb] to-[#009bdd] px-4 py-4 sm:py-5 text-white"><div className="mx-auto max-w-6xl">
      <Link href={`/group-sports/officials/my?event=${encodeURIComponent(eventId)}`} className="text-sm font-bold underline">← กลับศูนย์กรรมการกีฬา</Link>
      <h1 className="mt-2 text-xl font-black sm:text-2xl">บันทึกอันดับรางวัล</h1>
    </div></header>
    <div className="mx-auto mt-5 max-w-6xl space-y-4 px-4">
      {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">{error}</p>}
      {notice&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">{notice}</p>}
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {event?<><h2 className="text-base font-black text-blue-950 sm:text-lg">{event.sport_name}</h2><div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500"><span>{event.event_code}</span><Link href={sportHref(event)} className="font-bold text-blue-800 underline">กลับหน้ากีฬา</Link></div></>:<h2 className="font-black text-blue-950">รายการแข่งขัน</h2>}
          </div>
          <button type="button" className={secondary} disabled={busy||loading} onClick={()=>{setNotice("");void load();}}>โหลดล่าสุด</button>
        </div>
        <div className="mt-4 border-t border-blue-100 pt-4">
          <label className="block text-sm font-bold text-slate-700">
            เลือกรายการแข่งขันที่ได้รับมอบหมาย
            <select
              className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              value={selectedEventId}
              disabled={busy||loading||availableEvents.length===0}
              onChange={e=>{
                const nextId=e.target.value;
                if(!validEventId(nextId)||nextId===selectedEventId)return;
                setNotice("");setError("");
                router.replace(`/group-sports/results/event?event=${encodeURIComponent(nextId)}`,{scroll:false});
              }}
            >
              {availableEvents.map(item=><option key={item.id} value={item.id}>
                {item.sport_name}{item.event_code?` · ${item.event_code}`:""}{item.result_status==="published"?" · บันทึกแล้ว":item.result_status==="rejected"?" · ส่งกลับแก้ไข":" · ยังไม่บันทึก"}
              </option>)}
            </select>
          </label>
          <p className="mt-2 text-xs text-slate-500">แสดงเฉพาะรายการที่บัญชีนี้มีสิทธิ์เข้าถึง เลือกรายการถัดไปได้โดยไม่ต้องกลับไปศูนย์กรรมการกีฬา</p>
        </div>
      </section>
      {loading&&<div role="status" className={panel}>กำลังโหลดข้อมูล...</div>}
      {event&&<section className={panel}>
        {exact&&preview&&preview.status!=="published"&&(!event.can_record||!preview.can_record||preview.status==="no_permission")&&<p role="alert" className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{messages.no_permission}</p>}
        {canDirect&&<div className="flex flex-wrap gap-2" role="group" aria-label="วิธีบันทึกอันดับ"><button type="button" disabled={busy||loading} aria-pressed={mode==="auto"} className={mode==="auto"?primary:secondary} onClick={()=>{directRequest.current++;setDirectLoading(false);setMode("auto");setConfirmed(false);}}>คำนวณจากผลการแข่งขัน</button><button type="button" disabled={busy||loading||directLoading} aria-pressed={mode==="direct"} className={mode==="direct"?primary:secondary} onClick={()=>void openDirect()}>บันทึกอันดับโดยตรง</button></div>}
        {mode==="direct"&&canDirect?<div className="mt-4 space-y-3">
          <p className="text-xs text-slate-500">ระบบบันทึกอันดับ v9.7.1</p>
          {directLoading&&<p>กำลังโหลดรายชื่อผู้เข้าแข่งขัน...</p>}
          {directError&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{directError}</p>}
          {direct&&!direct.allowed&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{direct.reason||"ยังไม่พร้อมบันทึกอันดับโดยตรง"}</p>}
          {direct?.allowed&&<>
            {direct.athletics_direct&&<p className="text-sm text-slate-700">เลือกอันดับและนักกีฬาตามผลจริงได้โดยตรง ไม่ต้องบันทึกรายงานตัวหรือปิดผลรอบชิงก่อน</p>}
            {direct.flexible_bronze&&direct.counts.length===1&&direct.counts[0]===0&&<p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-900">มีใบสมัครพร้อมรายชื่อ 2 โรงเรียน · ระบบเลือกบันทึกอันดับ 1–2 ให้อัตโนมัติ</p>}
            {(direct.counts.length>1||direct.flexible_bronze)&&!(direct.flexible_bronze&&direct.counts.length===1&&direct.counts[0]===0)&&<label className="block text-sm font-bold">จำนวนอันดับ 3<select className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2" disabled={busy} value={bronze??""} onChange={e=>chooseBronze(e.target.value===""?null:Number(e.target.value))}><option value="">เลือกจำนวนอันดับ 3</option>{(direct.flexible_bronze?[0,1,2]:direct.counts).map(n=><option key={n} value={n} disabled={!direct.counts.includes(n)}>{n===2?`อันดับ 3 ร่วม (2 เหรียญทองแดง)${!direct.counts.includes(2)?" — รายชื่อไม่ครบ":""}`:n===1?(direct.takraw_pending_bronze?"บันทึก 3 ทีมก่อน (รออันดับ 3 ร่วมอีกทีม)":"อันดับ 3 เพียง 1 คน/ทีม"):"บันทึกอันดับ 1–2 เท่านั้น"}</option>)}</select></label>}
            {direct.flexible_bronze&&bronze===0&&<div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2 text-sm"><b>โปรดระบุสถานะอันดับ 3 ตามผลการแข่งขันจริง</b><label className="block">สถานะอันดับ 3<select className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2" value={twoTeamTarget??""} disabled={busy} onChange={e=>{setTwoTeamTarget(e.target.value===""?null:Number(e.target.value));setConfirmed(false);}}><option value="">เลือกสถานะอันดับ 3</option><option value="0">ไม่มีอันดับ 3 ตามผลจริง</option><option value="1">มีอันดับ 3 อีก 1 ทีม แต่ยังไม่ส่งรายชื่อ</option><option value="2">มีอันดับ 3 ร่วมอีก 2 ทีม แต่ยังไม่ส่งรายชื่อ</option></select></label><p className="text-xs text-slate-600">บันทึกเฉพาะอันดับ 1–2 ก่อน ไม่สร้างเหรียญหรือเกียรติบัตรสมมติ</p></div>}
            {direct.flexible_bronze&&bronze===1&&<div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm space-y-2"><label className="flex items-start gap-2"><input type="checkbox" checked={pendingBronze} disabled={busy} onChange={e=>{setPendingBronze(e.target.checked);setConfirmed(false);}}/><span>มีอันดับ 3 ร่วมอีก 1 ทีม แต่ยังไม่ส่งรายชื่อ (บันทึกทีมที่พร้อมก่อน แล้วเพิ่มอีกทีมภายหลัง)</span></label><p className="text-xs text-slate-600">ไม่เลือกช่องนี้ หากผลจริงมีอันดับ 3 เพียงทีมเดียว · ไม่สร้างรายชื่อหรือเกียรติบัตรสมมติ</p></div>}
            {picks.map((p,i)=><div key={`${p.rank}-${p.slot}`} className={`rounded-xl border p-3 ${p.rank===1?"border-amber-200 bg-amber-50":p.rank===2?"border-slate-200 bg-slate-50":"border-orange-200 bg-orange-50"}`}><label className="block font-bold" htmlFor={`direct-${i}`}>{p.rank===1?"🥇":p.rank===2?"🥈":"🥉"} อันดับ {p.rank}{p.slot===2?" ร่วม":""} — {awardName(p)}</label><select id={`direct-${i}`} className="mt-3 min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" disabled={busy} value={p.entry_id} onChange={e=>{const id=e.target.value;setConfirmed(false);setPicks(old=>old.map((x,j)=>j===i?{...x,entry_id:id}:x));const members=direct.entries.find(en=>en.id===id)?.members??[];setMemberPicks(old=>({...old,[i]:members.length===direct.athlete_count?members.map(m=>m.id):[]}));}}><option value="">เลือกโรงเรียน / ผู้แข่งขัน</option>{direct.entries.map(en=><option key={en.id} value={en.id} disabled={picks.some((x,j)=>j!==i&&x.entry_id===en.id)}>{en.school_name} — {en.athletes.join(" / ")||en.entry_name}</option>)}</select>{direct.athletics_direct&&p.entry_id&&<div className="mt-3 space-y-1"><p className="text-sm font-bold">ผู้ได้รับรางวัล ({selectedMembers(p,i).length}/{direct.athlete_count} คน)</p>{(direct.entries.find(en=>en.id===p.entry_id)?.members??[]).map(m=><label key={m.id} className="flex items-center gap-2 rounded-lg bg-white p-2 text-sm"><input type={direct.athlete_count===1?"radio":"checkbox"} name={`award-member-${i}`} checked={(memberPicks[i]??[]).includes(m.id)} disabled={busy||((direct.athlete_count??0)>1&&(memberPicks[i]??[]).length>=(direct.athlete_count??0)&&!(memberPicks[i]??[]).includes(m.id))} onChange={e=>{const checked=e.target.checked;setConfirmed(false);setMemberPicks(old=>({...old,[i]:direct.athlete_count===1?[m.id]:checked?[...(old[i]??[]),m.id]:(old[i]??[]).filter(id=>id!==m.id)}));}}/>{m.name}{m.position!=null&&m.position>(direct.athlete_count??1)?" (สำรอง)":""}</label>)}</div>}</div>)}
            <label className="flex items-start gap-2 py-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={confirmed} disabled={busy||bronze===null||(direct.flexible_bronze&&bronze===0&&twoTeamTarget===null)} onChange={e=>setConfirmed(e.target.checked)}/>{(direct.takraw_pending_bronze||pendingBronze)&&bronze===1?"รับรองผลจริง และอันดับ 3 ร่วมอีกทีมยังไม่ส่งรายชื่อ":direct.three_team_exception?"รับรองผลทางการ: แข่งขันสิ้นสุดแล้ว มี 3 ทีมจริง และผู้จัดอนุมัติอันดับ 3 เพียงทีมเดียว":direct.athletics_direct?"รับรองว่าแข่งขันเสร็จแล้ว อันดับและนักกีฬาที่เลือกคือผู้ลงแข่งขันจริงตามผลทางการ":direct.boxing_direct?"รับรองผลทางการ: แข่งขันสิ้นสุดแล้ว ผู้ได้รับรางวัลได้ชกจริง ทองแดงตรงกับผู้แพ้รอบรองที่ได้ชกจริง และยอมรับการล็อกสาย/ผลชกย้อนหลัง":"รับรองว่าการแข่งขันสิ้นสุดแล้ว และรายชื่อ อันดับ กติการางวัลตรงกับผลทางการ"}</label>
            <div className="flex flex-wrap items-center gap-3"><button type="button" className={primary} disabled={!directReady||busy||loading} onClick={()=>void publishDirect()}>{busy?"กำลังบันทึก...":"ยืนยันบันทึกอันดับรางวัล"}</button></div>
          </>}
          {direct&&role==="admin"&&<Link prefetch={false} href="/group-sports?section=registration" className="inline-block text-xs font-bold text-blue-800 underline">จัดการใบสมัคร</Link>}
        </div>:<>
        {exact&&preview&&preview.status!=="ready"&&preview.status!=="published"&&preview.status!=="no_permission"&&<p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{messages[preview.status]||"ยังไม่พร้อมยืนยันอันดับ กรุณาตรวจสอบผลการแข่งขัน"}</p>}
        {(ready||(exact&&preview?.status==="published"))&&<div className="mt-4 space-y-3">{rows.map(p=>{const label=(preview?.status==="published"?publishedLabels:ready?preview?.labels:[])?.find(l=>l.rank===p.rank&&l.slot===p.slot&&l.entry_id===p.entry_id);return <div key={`${p.rank}-${p.slot}`} className={`rounded-xl border p-3 ${p.rank===1?"border-amber-200 bg-amber-50":p.rank===2?"border-slate-200 bg-slate-50":"border-orange-200 bg-orange-50"}`}><div className="flex items-center gap-3"><span className="text-2xl" aria-hidden="true">{p.rank===1?"🥇":p.rank===2?"🥈":"🥉"}</span><div><p className="text-xs font-bold">อันดับ {p.rank}{p.slot===2?" ร่วม":""}</p><p className="font-bold">{awardName(p)}</p></div></div><div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-sm" aria-label={awardName(p)}>{label?<><b>{label.school}</b>{label.entry_name&&<p className="mt-1 text-xs text-slate-600">{label.entry_name}</p>}</>:<span className="text-slate-500">รอผลการแข่งขันที่ยืนยันได้</span>}</div></div>;})}</div>}
        {exact&&preview?.status==="published"?<div className="mt-4 rounded-xl bg-emerald-50 p-4"><b>{event.event_code==="GS3-ST-UM"&&preview.receipt?.ranks===3?"บันทึกแล้ว 3 ทีม · รออันดับ 3 ร่วม":"ประกาศผลแล้ว · ไม่สามารถประกาศซ้ำ"}</b>{preview.receipt&&<p className="mt-2 text-sm">{preview.receipt.ranks} อันดับ · {preview.receipt.medals} เหรียญ · {preview.receipt.certificates} เกียรติบัตร · {preview.receipt.consistent?"ข้อมูลสอดคล้องกัน":"ต้องให้ผู้ดูแลตรวจสอบ"}</p>}{role==="admin"&&event.event_code?.startsWith("GS3-BX-")&&<p className="mt-2 text-sm text-amber-900">แก้ไขผลมวย: ติดต่อผู้ดูแล (ยังไม่มีเมนูแก้ไข)</p>}{role==="admin"&&!event.event_code?.startsWith("GS3-BX-")&&!(event.event_code==="GS3-ST-UM"&&preview.receipt?.ranks===3)&&<Link href="/group-sports/results/corrections" className="mt-2 inline-block text-sm font-bold text-blue-800 underline">แก้ไขผลหลังประกาศ (ผู้ดูแล)</Link>}</div>:<button type="button" disabled={!ready||loading||busy} onClick={()=>void finalize()} className={`${primary} mt-3`}>{busy?"กำลังบันทึก...":"ยืนยันบันทึกอันดับรางวัล"}</button>}
        {exact&&preview?.status==="published"&&isFlexibleTeam(event)&&event.can_record&&(preview.receipt?.ranks===2||preview.receipt?.ranks===3)&&<TakrawLateBronze key={event.id} eventId={event.id} flexible onSaved={message=>{setNotice(message);void load();}}/>}
        {exact&&preview?.status==="published"&&event.event_code==="GS3-ST-UM"&&event.can_record&&preview.receipt?.ranks===3&&<TakrawLateBronze key={event.id} eventId={event.id} onSaved={message=>{setNotice(message);void load();}}/>}
        </>}
      </section>}
    </div>
  </main>;
}
