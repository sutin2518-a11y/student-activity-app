"use client";
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase';

type School={id:string;name:string};
export type SearchEntry={id:string;school_id:string;status:string;entry_name:string;school_name:string;athlete_count:number};
const normal=(s:string)=>s.normalize('NFC').toLowerCase().replace(/\s+/g,'');
export function matchingSchoolIds(schools:School[],query:string){return schools.filter(s=>normal(s.name).includes(normal(query))).map(s=>s.id).sort();}
// Read only authorized schools in one selected event. RLS remains authoritative.
export async function readRegistrationEntries(eventId:string,schools:School[],ids:string[],options:{counts?:boolean;excludeWithdrawn?:boolean;signal?:AbortSignal}={}):Promise<SearchEntry[]>{
 const allowed=new Set(schools.map(s=>s.id)); const scope=[...new Set(ids.filter(id=>allowed.has(id)))];
 if(!eventId||!scope.length)return [];
 const names=new Map(schools.map(s=>[s.id,s.name]));const rows:SearchEntry[]=[];
 for(let offset=0;;offset+=500){
  let query=supabase.from('sports_entries').select('id,school_id,status,entry_name').eq('event_id',eventId).in('school_id',scope);
  if(options.excludeWithdrawn)query=query.neq('status','withdrawn');
  let request=query.order('id').range(offset,offset+499);if(options.signal)request=request.abortSignal(options.signal);
  const r=await request;if(r.error)throw r.error;
  const page=r.data||[];rows.push(...page.map(e=>({...e,school_name:names.get(e.school_id)||'',athlete_count:0})));if(page.length<500)break;
 }
 if(options.counts){const counts=new Map<string,number>();const rowIds=rows.map(r=>r.id);
  for(let i=0;i<rowIds.length;i+=100){for(let offset=0;;offset+=500){
   let q=supabase.from('sports_athletes').select('entry_id').in('entry_id',rowIds.slice(i,i+100)).order('id').range(offset,offset+499);if(options.signal)q=q.abortSignal(options.signal);
   const r=await q;if(r.error)throw r.error;const page=r.data||[];for(const a of page)counts.set(a.entry_id,(counts.get(a.entry_id)||0)+1);if(page.length<500)break;
  }}for(const row of rows)row.athlete_count=counts.get(row.id)||0;
 }
 return rows.sort((a,b)=>a.school_name.localeCompare(b.school_name,'th')||a.id.localeCompare(b.id));
}
const errorMessage=(e:unknown)=>e&&typeof e==='object'&&'message' in e?String(e.message):String(e);
export function useRegistrationEntrySearch(eventId:string,schools:School[],enabled:boolean,counts=false,excludeWithdrawn=false,revision=0){
 const [text,setText]=useState('');const [applied,setApplied]=useState<{eventId:string;query:string}|null>(null);const [reload,setReload]=useState(0);const [page,setPage]=useState(1);
 const [result,setResult]=useState<{key:string;rows:SearchEntry[];error:string}|null>(null);
 const active=enabled&&!!eventId&&applied?.eventId===eventId;
 const schoolIds=active?matchingSchoolIds(schools,applied!.query):[];
 const idKey=schoolIds.join(',');const schoolKey=JSON.stringify(schools.map(s=>[s.id,s.name]).sort((a,b)=>a[0].localeCompare(b[0])));
 const key=active?JSON.stringify([eventId,applied!.query,idKey,schoolKey,revision,reload,counts,excludeWithdrawn]):'';
 useEffect(()=>{if(!enabled){setApplied(null);setPage(1);}},[enabled]);
 useEffect(()=>{setApplied(null);setPage(1);setText('');},[eventId]);
 useEffect(()=>{if(!key)return;const controller=new AbortController();let cancelled=false;
  const allowed=(JSON.parse(schoolKey) as [string,string][]).map(([id,name])=>({id,name}));
  void readRegistrationEntries(eventId,allowed,idKey?idKey.split(','):[],{counts,excludeWithdrawn,signal:controller.signal}).then(rows=>{if(!cancelled)setResult({key,rows,error:''});}).catch(e=>{if(!cancelled)setResult({key,rows:[],error:errorMessage(e)});});
  return()=>{cancelled=true;controller.abort();};
 },[key,eventId,idKey,schoolKey,counts,excludeWithdrawn]);
 const current=key&&result?.key===key?result:null;const rows=current?.rows||[];const pages=Math.max(1,Math.ceil(rows.length/15));const currentPage=Math.min(page,pages);
 return {text,setText:(v:string)=>{setText(v);setApplied(null);setPage(1);},search:()=>{if(enabled&&eventId){setApplied({eventId,query:text.trim()});setPage(1);setReload(v=>v+1);}},clear:()=>{setText('');setApplied(null);setPage(1);},refresh:()=>{setReload(v=>v+1);},active:!!active,loading:!!key&&!current,error:current?.error||'',rows,visible:rows.slice((currentPage-1)*15,currentPage*15),page:currentPage,pages,setPage};
}
export function RegistrationEntrySearch({search,busy=false}:{search:ReturnType<typeof useRegistrationEntrySearch>;busy?:boolean}){
 return <div className="my-3 space-y-2 rounded-xl border border-blue-200 bg-blue-50/40 p-3 text-sm">
  <h3 className="font-bold">ค้นหาใบสมัครที่บันทึกแล้ว · รายการแข่งขันที่เลือก</h3><p className="text-xs text-slate-600">เลือกประเภท/รุ่นการแข่งขันด้านบน แล้วพิมพ์ชื่อโรงเรียน (เว้นว่างได้เพื่อค้นหาทุกโรงเรียนในรุ่นนี้)</p>
  <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();search.search();}}><label className="min-w-48 flex-1 text-xs font-bold">ชื่อโรงเรียน<input type="search" className="mt-1 block w-full rounded-lg border border-blue-200 bg-white p-2 text-sm" placeholder="พิมพ์ชื่อโรงเรียนบางส่วน" value={search.text} disabled={busy} onChange={e=>search.setText(e.target.value)}/></label><button type="submit" disabled={busy||search.loading} className="rounded-lg bg-[#0755ce] px-4 py-2 font-bold text-white disabled:opacity-50">ค้นหาใบสมัคร</button><button type="button" disabled={busy} onClick={search.clear} className="rounded-lg border border-blue-200 bg-white px-3 py-2 font-bold text-blue-900">ล้างตัวกรอง / ซ่อนรายการ</button></form>
  {!search.active?<p className="text-slate-600">ยังไม่ได้ค้นหา · ใบสมัครเดิมยังอยู่ครบ</p>:search.loading?<p role="status">กำลังค้นหาใบสมัคร…</p>:search.error?<p role="alert" className="text-red-800">ค้นหาไม่สำเร็จ: {search.error} <button type="button" onClick={search.refresh} className="underline">ลองอีกครั้ง</button></p>:<><p>พบ {search.rows.length} ใบสมัคร{!search.rows.length?' · ไม่พบข้อมูลตามเงื่อนไข':''}</p>{search.pages>1&&<div className="flex flex-wrap items-center gap-2"><button type="button" disabled={busy||search.page<=1} onClick={()=>search.setPage(search.page-1)} className="rounded border px-2 py-1 disabled:opacity-40">ก่อนหน้า</button><span>หน้า {search.page} / {search.pages}</span><button type="button" disabled={busy||search.page>=search.pages} onClick={()=>search.setPage(search.page+1)} className="rounded border px-2 py-1 disabled:opacity-40">ถัดไป</button></div>}</>}
 </div>;
}
// Check only the selected school, independently of the hidden/filtered list.
export function useSelectedSchoolEntries(eventId:string,schools:School[],schoolId:string,enabled:boolean,revision:number){
 const allowed=enabled&&schools.some(s=>s.id===schoolId);const key=allowed?`${eventId}:${schoolId}:${revision}`:'';
 const [result,setResult]=useState<{key:string;rows:SearchEntry[];error:string}|null>(null);
 useEffect(()=>{if(!key)return;const controller=new AbortController();let cancelled=false;
  void readRegistrationEntries(eventId,[{id:schoolId,name:''}],[schoolId],{signal:controller.signal}).then(rows=>{if(!cancelled)setResult({key,rows,error:''});}).catch(e=>{if(!cancelled)setResult({key,rows:[],error:errorMessage(e)});});return()=>{cancelled=true;controller.abort();};
 },[key,eventId,schoolId]);
 const current=key&&result?.key===key?result:null;return {rows:current?.rows||[],ready:!!current&&!current.error,error:current?.error||'',loading:!!key&&!current};
}
