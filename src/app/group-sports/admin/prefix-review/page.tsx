"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";
import { BATCH_LIMIT, SPORT_NAMES, ISSUE_NAMES, DEFAULT_FILTERS, filterCandidates, batchSelect, toggleSelection, prefixOptions, finalName, blockedReason, type Candidate, type Filters } from "@/lib/group-sports/prefix-review-model";

const btn="rounded-xl bg-[#0755ce] px-4 py-3 font-bold !text-white disabled:opacity-40";
const secondary="rounded-xl border border-blue-200 bg-white px-4 py-3 font-bold text-blue-900 disabled:opacity-40";
const field="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900";
const msg=(e:unknown)=>e&&typeof e==='object'&&'message' in e?String(e.message):String(e);
export default function PrefixReview(){
 const [rows,setRows]=useState<Candidate[]|null>(null),[selected,setSelected]=useState<string[]>([]),[filters,setFilters]=useState<Filters>({...DEFAULT_FILTERS}),[overrides,setOverrides]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const locked=useRef(false);
 const visible=useMemo(()=>filterCandidates(rows||[],filters),[rows,filters]);
 const schools=useMemo(()=>[...new Set((rows||[]).map(x=>x.school_name))].sort((a,b)=>a.localeCompare(b,'th')),[rows]);
 const sports=useMemo(()=>[...new Set((rows||[]).map(x=>x.sport_code))].sort((a,b)=>(SPORT_NAMES[a]||a).localeCompare(SPORT_NAMES[b]||b,'th')),[rows]);
 const safeCount=(rows||[]).filter(x=>x.can_apply).length;
 const visibleSafe=visible.filter(x=>x.can_apply).length;
 const approved=visible.filter(x=>x.can_apply&&x.new_name&&selected.includes(x.athlete_id));
 const blockedCounts=useMemo(()=>{
  const counts=new Map<string,number>();
  for(const row of rows||[]) if(!row.can_apply){const reason=blockedReason(row);counts.set(reason,(counts.get(reason)||0)+1);}
  return [...counts].sort((a,b)=>b[1]-a[1]);
 },[rows]);
 function changeFilter(key:keyof Filters,value:string){setFilters(old=>({...old,[key]:value}));setSelected([]);}
 function resetFilters(){setFilters({...DEFAULT_FILTERS});setSelected([]);}
 async function fetchRows(){
  const r=await supabase.rpc('sports_prefix_review_v2');
  if(r.error)throw r.error;
  if(!Array.isArray(r.data))throw new Error('ข้อมูลไม่ถูกต้อง');
  setRows(r.data as Candidate[]);setSelected([]);setOverrides({});
 }
 async function scan(){
  if(locked.current)return;
  locked.current=true;setBusy(true);setError('');setNotice('');setRows(null);setSelected([]);setOverrides({});
  try{await fetchRows();}catch(e){setError(msg(e));}finally{locked.current=false;setBusy(false);}
 }
 async function apply(){
  if(locked.current||!approved.length||approved.length>BATCH_LIMIT)return;
  locked.current=true;setBusy(true);setError('');setNotice('');
  let committed=false;
  try{
   if(!await sportsConfirm(`รับรองว่าตรวจคำนำหน้าจากเอกสารจริงแล้วครบทั้ง ${approved.length} รายการที่เลือก และไม่มีโรงเรียนกำลังแก้ใบสมัครหรือแนบรูปในช่วงนี้?`))return;
   const r=await supabase.rpc('sports_prefix_apply_v2',{p_rows:approved.map(x=>({athlete_id:x.athlete_id,old_name:x.old_name,proposed_name:x.new_name,new_name:finalName(x,overrides[x.athlete_id])})),p_confirm:true});
   if(r.error)throw r.error;
   committed=true;setNotice(`แก้คำนำหน้าสำเร็จ ${r.data} รายการ`);setRows(null);setSelected([]);setOverrides({});
   await fetchRows();
  }catch(e){
   setError(committed?'บันทึกสำเร็จแล้ว แต่โหลดรายการใหม่ไม่สำเร็จ กรุณากดตรวจสอบรายชื่ออีกครั้ง: '+msg(e):'ไม่สามารถยืนยันผลการบันทึก กรุณาตรวจสอบรายชื่อใหม่ก่อนลองอีกครั้ง: '+msg(e));
   setRows(null);setSelected([]);setOverrides({});
  }finally{locked.current=false;setBusy(false);}
 }
 const filtersUI=<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
  <label className="space-y-1 text-sm font-semibold"><span>โรงเรียน</span><select className={field} value={filters.school} disabled={busy} onChange={e=>changeFilter('school',e.target.value)}><option value="">ทุกโรงเรียน</option>{schools.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
  <label className="space-y-1 text-sm font-semibold"><span>ชนิดกีฬา</span><select className={field} value={filters.sport} disabled={busy} onChange={e=>changeFilter('sport',e.target.value)}><option value="">ทุกชนิดกีฬา</option>{sports.map(s=><option key={s} value={s}>{SPORT_NAMES[s]||s}</option>)}</select></label>
  <label className="space-y-1 text-sm font-semibold"><span>ประเภทคำนำหน้า</span><select className={field} value={filters.issue} disabled={busy} onChange={e=>changeFilter('issue',e.target.value)}><option value="">ทุกประเภท</option>{Object.entries(ISSUE_NAMES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <label className="space-y-1 text-sm font-semibold"><span>สถานะการแก้ไข</span><select className={field} value={filters.status} disabled={busy} onChange={e=>changeFilter('status',e.target.value)}><option value="">ทั้งหมด</option><option value="safe">แก้ไขได้หลังรับรอง</option><option value="blocked">ต้องตรวจเพิ่มเติม</option></select></label>
 </div>;
 return <main className="min-h-screen bg-[#eaf5ed] p-4 text-slate-900 sm:p-6"><div className="mx-auto max-w-6xl space-y-4">
  <header className="rounded-2xl bg-gradient-to-r from-[#07123d] to-[#0755ce] p-6 text-white"><Link href="/group-sports/officials/my" className="text-sm font-bold underline">← กลับศูนย์กรรมการ</Link><h1 className="mt-3 text-2xl font-black">ตรวจคำนำหน้าชื่อนักกีฬา</h1><p className="mt-2 text-sm text-blue-100">เฉพาะแม่แอดมิน · ตรวจสอบก่อนบันทึก · ไม่แตะชื่อที่มีคำนำหน้าเต็มแล้ว</p></header>
  <section className="space-y-3 rounded-2xl border border-blue-100 bg-white p-5"><p>ขยายตัวย่อเดิม หรือเสนอคำนำหน้าจากรุ่นและเพศเฉพาะผู้ไม่มีคำนำหน้า ต้องเทียบเอกสารจริงก่อนรับรองทุกคน</p><p className="text-sm text-amber-900">ข้ามใบสมัครที่มีรูปผูกกับชื่อเดิม เกียรติบัตร ผลประกาศ กรีฑา และมวย ไม่ย้ายรูป ไม่แก้ผล และไม่เปลี่ยนสิทธิ์รับสมัคร</p><button type="button" className={btn} disabled={busy} onClick={()=>void scan()}>{busy?'กำลังดำเนินการ...':'ตรวจสอบรายชื่อ (อ่านอย่างเดียว)'}</button></section>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-900">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-900">{notice}</p>}
  {rows&&<>
   <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="สรุปรายการตรวจสอบ">
    <div className="rounded-2xl border border-blue-100 bg-white p-4"><p className="text-sm font-semibold">ควรตรวจสอบทั้งหมด</p><p className="text-3xl font-black text-blue-900">{rows.length}</p></div>
    <button type="button" disabled={busy} onClick={()=>changeFilter('status','safe')} className="rounded-2xl border border-emerald-200 bg-white p-4 text-left"><p className="text-sm font-semibold">แก้ไขได้หลังรับรอง</p><p className="text-3xl font-black text-emerald-700">{safeCount}</p></button>
    <button type="button" disabled={busy} onClick={()=>changeFilter('status','blocked')} className="rounded-2xl border border-amber-200 bg-white p-4 text-left"><p className="text-sm font-semibold">ต้องตรวจสอบเพิ่มเติม</p><p className="text-3xl font-black text-amber-800">{rows.length-safeCount}</p></button>
   </section>
   {!!blockedCounts.length&&<details className="rounded-2xl border border-amber-200 bg-white p-4"><summary className="cursor-pointer font-bold text-amber-900">เหตุผลที่ยังแก้ไขไม่ได้ ({rows.length-safeCount} รายการ)</summary><div className="mt-3 space-y-2">{blockedCounts.map(([reason,count])=><div key={reason} className="flex items-start justify-between gap-2 rounded-lg bg-amber-50 p-2 text-sm"><span>{reason}</span><span className="shrink-0 font-bold">{count} รายการ</span></div>)}</div></details>}
   <section className="space-y-3 rounded-2xl bg-white p-4">
    <input className={field} aria-label="ค้นหาชื่อนักกีฬา โรงเรียน หรือรายการ" placeholder="ค้นหาโรงเรียน / รายการ / ชื่อ" value={filters.search} onChange={e=>changeFilter('search',e.target.value)} disabled={busy}/>
    {filtersUI}
    <div className="flex flex-wrap items-center gap-2"><button type="button" className={secondary} disabled={busy||!Object.values(filters).some(Boolean)} onClick={resetFilters}>ล้างตัวกรอง</button><span className="text-sm text-slate-600">แสดง {visible.length} รายการ · แก้ไขได้ {visibleSafe} รายการ · เปลี่ยนตัวกรองจะล้างการเลือก</span></div>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 p-3"><div><p className="font-bold text-blue-900">เลือกแล้ว {approved.length}/{BATCH_LIMIT} รายการ</p><p className="text-xs text-slate-700">เลือกเป็นชุดจากผลที่แสดงเท่านั้น ยังไม่บันทึกจนกว่าจะรับรอง</p></div><div className="flex flex-wrap gap-2"><button type="button" className={btn} disabled={busy||approved.length>=BATCH_LIMIT||approved.length>=visibleSafe} onClick={()=>setSelected(old=>batchSelect(visible,old))}>เลือกที่แก้ได้ สูงสุด 50</button><button type="button" className={secondary} disabled={busy||!selected.length} onClick={()=>setSelected([])}>ยกเลิกการเลือกทั้งหมด</button></div></div>
    <div className="max-h-[60vh] space-y-2 overflow-auto">{visible.map(x=>{
     const options=prefixOptions(x),name=finalName(x,overrides[x.athlete_id]);
     return <div key={x.athlete_id} className={`rounded-xl border p-3 ${x.can_apply?'border-slate-200':'border-amber-200 bg-amber-50/50'}`}><label className="flex items-start gap-3"><input type="checkbox" className="mt-1" disabled={busy||!x.can_apply||(!selected.includes(x.athlete_id)&&selected.length>=BATCH_LIMIT)} checked={selected.includes(x.athlete_id)} onChange={e=>{const checked=e.target.checked;setSelected(old=>toggleSelection(old,x,checked));}}/><span className="min-w-0"><span className="block text-xs text-slate-600">{x.school_name} · {x.event_name}</span><span className="block font-medium">เดิม: {x.old_name}</span><span className="block font-bold text-blue-900">เสนอ: {x.new_name||'ตรวจสอบเอง'}</span><span className={`block text-xs ${x.can_apply?'text-slate-600':'text-amber-800'}`}>{blockedReason(x)}</span>{!x.can_apply&&<span className="text-xs font-bold text-amber-900">ไม่อนุญาตแก้ผ่านหน้านี้</span>}</span></label>
      {!!options.length&&<div className="ml-6 mt-2 space-y-1"><label className="flex flex-wrap items-center gap-2 text-sm"><span>คำนำหน้าตามเอกสารจริง</span><select className="rounded-lg border border-slate-300 bg-white p-2 text-sm" value={overrides[x.athlete_id]||''} disabled={busy} onChange={e=>{const value=e.target.value;setOverrides(old=>({...old,[x.athlete_id]:value}));setSelected(old=>old.filter(id=>id!==x.athlete_id));}}><option value="">ใช้ตามที่เสนอ</option>{options.map(p=><option key={p} value={p}>{p}</option>)}</select></label>{name!==x.new_name&&<p className="font-semibold text-emerald-800">จะบันทึก: {name}</p>}</div>}
     </div>;
    })}</div>{!visible.length&&<p className="py-4 text-center text-sm text-slate-600">ไม่พบรายการตามเงื่อนไข</p>}
    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3"><button type="button" className={btn} disabled={busy||!approved.length} onClick={()=>void apply()}>รับรองและบันทึกเฉพาะที่เลือก ({approved.length})</button><span className="text-xs text-slate-600">บันทึกแล้วตรวจรายชื่อใหม่อัตโนมัติ · ไม่บันทึกรายการที่ไม่ได้เลือก</span></div>
   </section>
  </>}
 </div></main>;
}
