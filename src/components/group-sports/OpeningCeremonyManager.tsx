'use client';
import Link from 'next/link';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from '@/lib/supabase';
import {sportsConfirm} from '@/lib/group-sports/sports-dialog';
import {openingAlert,saveOpeningBlob} from '@/lib/group-sports/opening-feedback';
import {openingStatusLabel} from '@/lib/group-sports/opening-status';

type Status='not_submitted'|'submitted'|'accepted'|'returned';
type School={school_id:string;school_name:string;status:Status;submitted_at:string|null;word_name:string|null;revision:number|null;review_note:string|null;has_word:boolean};
type Manager={email:string;is_active:boolean};
type ResponseData={principal:boolean;rows:School[];managers:Manager[];zip_batches:number};
const INPUT='rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100';
const BTN='cursor-pointer disabled:cursor-not-allowed rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50';
const BLUE='cursor-pointer disabled:cursor-not-allowed rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50';
function stat(s:Status,revision:number|null) {
 const x={not_submitted:['ยังไม่ส่ง','bg-slate-100 text-slate-600'],submitted:['ส่งแล้ว','bg-emerald-100 text-emerald-700'],accepted:['ส่งแล้ว','bg-emerald-100 text-emerald-700'],returned:['รอส่งใหม่','bg-amber-100 text-amber-800']}[s];
 return <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${(s==='submitted'||s==='accepted')&&(revision??0)>1?'bg-blue-100 text-blue-800':x[1]}`}>{openingStatusLabel(s,revision)}</span>;
}
function datetime(s:string|null){return s?new Date(s).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'}):'—';}
function message(e:unknown){return e instanceof Error?e.message:'ไม่สามารถดำเนินการได้';}
export default function OpeningCeremonyManager(){
 const [data,setData]=useState<ResponseData|null>(null);
 const [busy,setBusy]=useState(false);
 const [downloading,setDownloading]=useState<string|null>(null);
 const downloadLock=useRef(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const [search,setSearch]=useState('');const [filter,setFilter]=useState<'all'|'sent'|'returned'|'not_submitted'>('all');
 const [email,setEmail]=useState('');const [note,setNote]=useState<Record<string,string>>({});
 const authFetch=useCallback(async (url:string,options:RequestInit={})=>{
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลก่อน');
  const r=await fetch(url,{...options,headers:{Authorization:`Bearer ${session.access_token}`,...options.headers},cache:'no-store'});
  if(!r.ok){const body=await r.json().catch(()=>({}));throw new Error(body.error||`HTTP ${r.status}`);}
  return r;
 },[]);
 const requestSeq=useRef(0);
 const pollPending=useRef(false);
 const load=useCallback(async(silent=false)=>{
  const seq=++requestSeq.current;
  if(!silent){setLoading(true);setError('');}
  try{const r=await authFetch('/api/group-sports/opening-management');const next=await r.json();if(seq===requestSeq.current){setData(next);return true;}return false;}
  catch(e){if(seq===requestSeq.current&&!silent){setError(message(e));setData(null);}return false;}
  finally{if(seq===requestSeq.current)setLoading(false);}
 },[authFetch]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  if(busy||loading||downloading)return;
  const tick=()=>{if(document.visibilityState!== 'visible'||pollPending.current)return;pollPending.current=true;void load(true).finally(()=>{pollPending.current=false;});};
  const timer=window.setInterval(tick,60_000);window.addEventListener('focus',tick);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',tick);};
 },[busy,loading,downloading,load]);
 const shown=useMemo(()=>data?.rows.filter(r=>(filter==='all'||(filter==='sent'?(r.status==='submitted'||r.status==='accepted'):r.status===filter))&&r.school_name.toLowerCase().includes(search.trim().toLowerCase()))||[],[data,filter,search]);
 const count=(s:Status)=>data?.rows.filter(r=>r.status===s).length||0;
 async function refreshNow(){
  if(busy||downloading)return;
  if(await load())await openingAlert('success','โหลดข้อมูลล่าสุดเรียบร้อยแล้ว');
 }
 async function saveDelegate(target:string,active:boolean){
  if(busy||downloadLock.current)return;
  if(!active&&!(await sportsConfirm(`ยืนยันยกเลิกสิทธิ์ของ ${target}?`)))return;
  setBusy(true);setError('');setNotice('');
  try{await authFetch('/api/group-sports/opening-management',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:target,active})});
   setEmail('');const msg=active?'มอบหมายผู้ดูแลเรียบร้อยแล้ว':'ยกเลิกสิทธิ์เรียบร้อยแล้ว';setNotice(msg);await Promise.all([load(),openingAlert('success',msg)]);}
  catch(e){setError(message(e));await openingAlert('error',message(e));}finally{setBusy(false);}
 }
 async function returnDocument(r:School){
  if(busy||downloadLock.current)return;
  if((r.status!=='submitted'&&r.status!=='accepted')||!r.has_word||r.revision===null)return;
  const reason=note[r.school_id]?.trim()||'';
  if(!reason){setError('กรุณาระบุเหตุผลก่อนส่งคืนแก้ไข');await openingAlert('error','กรุณาระบุเหตุผลก่อนส่งคืนแก้ไข');return;}
  if(!(await sportsConfirm(`ยืนยันส่งคืนเอกสารของ ${r.school_name} เพื่อให้โรงเรียนส่งฉบับแก้ไข?`)))return;
  setBusy(true);setError('');setNotice('');
  try{await authFetch('/api/group-sports/opening-management',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({school_id:r.school_id,revision:r.revision,status:'returned',note:reason})});
   setNote(v=>({...v,[r.school_id]:''}));const msg='ส่งคืนเอกสารให้โรงเรียนแก้ไขแล้ว';setNotice(msg);await Promise.all([load(),openingAlert('success',msg)]);}
  catch(e){setError(message(e));await openingAlert('error',message(e));}finally{setBusy(false);}
 }
 async function reopenSubmission(r:School){
  if(!data?.principal||busy||downloadLock.current||(r.status!=='submitted'&&r.status!=='accepted')||!r.has_word||r.revision===null)return;
  const reason=note[r.school_id]?.trim()||'โรงเรียนขอส่งเอกสารฉบับใหม่';
  if(!(await sportsConfirm(`ยืนยันยกเลิกการส่งของ ${r.school_name} และเปิดให้ส่งใหม่? ไฟล์เดิมจะยังเก็บไว้ แต่จะไม่นับเป็นเอกสารพร้อมใช้งานจนกว่าโรงเรียนจะส่งฉบับใหม่`)))return;
  setBusy(true);setError('');setNotice('');
  try{await authFetch('/api/group-sports/opening-management',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({school_id:r.school_id,revision:r.revision,status:'returned',action:'reopen',note:reason})});
   setNote(v=>({...v,[r.school_id]:''}));const msg=`ยกเลิกการส่งของ ${r.school_name} แล้ว โรงเรียนสามารถส่งใหม่ได้`;setNotice(msg);await Promise.all([load(),openingAlert('success',msg)]);}
  catch(e){setError(message(e));await openingAlert('error',message(e));}finally{setBusy(false);}
 }
 async function download(format:'xlsx'|'word'|'zip'|'template',school?:School,batch?:number){
  if(downloadLock.current||busy||loading)return;
  downloadLock.current=true;
  const key=format==='word'?`word:${school?.school_id}`:format==='zip'?`zip:${batch}`:format;
  setDownloading(key);setError('');setNotice('');
  try{
   const url=new URL('/api/group-sports/opening-management',window.location.origin);
   url.searchParams.set('format',format);if(school)url.searchParams.set('school',school.school_id);
   if(batch!==undefined)url.searchParams.set('batch',String(batch));
   const res=format==='template'?await fetch('/templates/school-information-phulangka-games-2569.docx'):await authFetch(url.toString());
   if(!res.ok)throw new Error(`ดาวน์โหลดไม่สำเร็จ (HTTP ${res.status})`);
   const name=format==='template'?'แบบฟอร์มข้อมูลโรงเรียน-ภูลังกาเกมส์-2569.docx':format==='xlsx'?'รายงานข้อมูลพิธีเปิด-2569.xlsx':format==='zip'?`เอกสารพิธีเปิด-ชุดที่-${(batch||0)+1}.zip`:(school?.word_name||'ข้อมูลโรงเรียน.docx');
   saveOpeningBlob(await res.blob(),name);
   await openingAlert('success','ได้รับไฟล์และเริ่มดาวน์โหลดแล้ว กรุณาตรวจสอบรายการดาวน์โหลดของเบราว์เซอร์');
  }catch(e){setError(message(e));await openingAlert('error',message(e));}finally{downloadLock.current=false;setDownloading(null);}
 }
 return <main className="mx-auto max-w-7xl space-y-5 p-4 text-slate-900 md:p-6">
  <header className="rounded-2xl bg-gradient-to-r from-red-950 via-red-800 to-red-600 p-5 text-white shadow-sm">
   <Link href="/group-sports" className="text-xs font-medium text-red-100 hover:underline">← กลับหน้ากีฬากลุ่ม</Link>
   <div className="mt-2 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-black md:text-2xl">จัดการข้อมูลพิธีเปิด</h1><p className="text-sm text-red-100">รับเอกสาร Word · ดาวน์โหลดรวม · ส่งคืนเมื่อจำเป็น</p></div>
    <div className="flex flex-wrap gap-2"><button type="button" disabled={busy||loading||!!downloading} onClick={()=>void download('template')} className="cursor-pointer disabled:cursor-not-allowed rounded-xl border border-white/60 px-3 py-2 text-sm font-bold hover:bg-white/10">{downloading==='template'?'กำลังดาวน์โหลด…':'↓ เทมเพลต Word'}</button><Link href="/group-sports/school-submissions" className="rounded-xl border border-white/60 px-3 py-2 text-sm font-bold hover:bg-white/10">สำหรับโรงเรียน</Link></div>
   </div>
  </header>
  {downloading&&<div role="status" aria-live="polite" className="rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-800">กำลังเตรียมไฟล์ดาวน์โหลด…</div>}
  {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</div>}
  {notice&&<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{notice}</div>}
  {loading?<div className="rounded-xl bg-white p-6">กำลังโหลดข้อมูล...</div>:data&&<>
   <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-black text-slate-900">เอกสารโรงเรียน</h2>
     <div className="flex flex-wrap gap-2"><button className={BTN} type="button" onClick={()=>void refreshNow()} disabled={busy||!!downloading}>↻ รีเฟรช</button><button className={BLUE} type="button" onClick={()=>void download('xlsx')} disabled={busy||!!downloading}>{downloading==='xlsx'?'กำลังดาวน์โหลด…':'↓ รายงาน Excel'}</button></div>
    </div>
    <div className="mt-4 flex flex-wrap gap-2">
     {([['all','ทั้งหมด',data.rows.length],['sent','ส่งแล้ว',count('submitted')+count('accepted')],['returned','รอส่งใหม่',count('returned')],['not_submitted','ยังไม่ส่ง',count('not_submitted')]] as const).map(([s,label,c])=><button type="button" key={s} onClick={()=>setFilter(s)} className={`cursor-pointer rounded-xl border px-3 py-2 text-sm font-semibold ${filter===s?'border-blue-600 bg-blue-700 text-white':'border-slate-200 bg-slate-50 text-slate-800'}`}>{label} <strong>{c}</strong></button>)}
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><input aria-label="ค้นหาชื่อโรงเรียน" className={`${INPUT} w-full max-w-sm`} placeholder="ค้นหาชื่อโรงเรียน" value={search} onChange={e=>setSearch(e.target.value)}/>
     <div className="flex flex-wrap gap-2">{Array.from({length:data.zip_batches},(_,i)=><button key={i} type="button" className={BTN} disabled={busy||!!downloading} onClick={()=>void download('zip',undefined,i)}>{downloading===`zip:${i}`?'กำลังดาวน์โหลด…':`↓ ZIP Word ชุด ${i+1}/${data.zip_batches}`}</button>)}</div>
    </div>
    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-100 text-slate-700"><tr><th className="p-3">โรงเรียน</th><th className="p-3">สถานะ</th><th className="p-3">ส่งล่าสุด</th><th className="p-3">ไฟล์ Word</th><th className="p-3">ดำเนินการ</th></tr></thead><tbody>
     {shown.map(r=><tr key={r.school_id} className="border-t border-slate-100 align-top"><td className="p-3 font-semibold">{r.school_name}</td><td className="p-3">{stat(r.status,r.revision)}</td><td className="whitespace-nowrap p-3 text-slate-600">{datetime(r.submitted_at)}{r.revision!==null&&<div className="text-xs text-slate-500">ครั้งที่ {r.revision}</div>}</td>
      <td className="p-3">{r.has_word?<button type="button" className="cursor-pointer disabled:cursor-not-allowed text-left font-bold text-blue-700 underline underline-offset-2 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600" disabled={busy||!!downloading} onClick={()=>void download('word',r)}>{downloading===`word:${r.school_id}`?'กำลังดาวน์โหลด…':`↓ ${r.word_name||'ดาวน์โหลด .docx'}`}</button>:<span className="text-slate-400">—</span>}</td>
      <td className="p-3">{(r.status==='submitted'||r.status==='accepted')&&r.has_word?<div className="min-w-[190px] space-y-2"><textarea className={`${INPUT} w-full`} rows={2} maxLength={2000} placeholder="เหตุผล (ส่งคืนแก้ไข / เปิดให้ส่งใหม่)" value={note[r.school_id]||''} onChange={e=>setNote(v=>({...v,[r.school_id]:e.target.value}))}/><div className="flex flex-wrap gap-2"><button type="button" disabled={busy||!!downloading} className={BTN} onClick={()=>void returnDocument(r)}>ส่งคืนแก้ไข</button>{data.principal&&<button type="button" disabled={busy||!!downloading||r.revision===null} className="cursor-pointer disabled:cursor-not-allowed rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-bold text-red-800 hover:bg-red-100 disabled:opacity-50" onClick={()=>void reopenSubmission(r)}>ยกเลิกการส่ง / เปิดให้ส่งใหม่</button>}</div></div>:<span className="text-xs text-slate-500">{r.status==='returned'?(r.review_note||'—'):'—'}</span>}</td>
     </tr>)}
    </tbody></table>{shown.length===0&&<div className="p-5 text-center text-sm text-slate-500">ไม่พบรายการ</div>}</div>
    <p className="mt-3 text-xs text-slate-500">ZIP รวมเฉพาะเอกสารที่ส่งแล้ว ชุดละไม่เกิน 6 โรงเรียน · เอกสารที่ส่งคืนยังดาวน์โหลดแยกได้</p>
   </section>
   {data.principal&&<section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5"><h2 className="text-lg font-black">มอบหมายผู้ดูแลพิธีเปิด</h2>
     <p className="mt-1 text-sm text-slate-600">ใช้อีเมล Google ที่ยืนยันตัวตนแล้ว สิทธิ์เฉพาะเอกสารพิธีเปิด ไม่ใช่สิทธิ์จัดการผลการแข่งขัน</p>
     <form className="mt-3 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void saveDelegate(email.trim().toLowerCase(),true)}}><input required type="email" className={`${INPUT} min-w-[230px] flex-1`} value={email} onChange={e=>setEmail(e.target.value)} placeholder="ชื่อผู้ดูแล@example.com"/><button type="submit" disabled={busy||!!downloading} className={BLUE}>+ มอบหมาย</button></form>
     <div className="mt-4 space-y-2">{data.managers.map(m=><div key={m.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm"><div><span className="font-semibold">{m.email}</span><span className={`ml-2 text-xs ${m.is_active?'text-emerald-700':'text-slate-500'}`}>{m.is_active?'เปิดสิทธิ์':'ระงับสิทธิ์'}</span></div><button type="button" className={BTN} disabled={busy||!!downloading} onClick={()=>void saveDelegate(m.email,!m.is_active)}>{m.is_active?'ยกเลิกสิทธิ์':'เปิดสิทธิ์อีกครั้ง'}</button></div>)}{!data.managers.length&&<p className="text-sm text-slate-500">ยังไม่ได้มอบหมายผู้ดูแลเพิ่มเติม</p>}</div>
   </section>}
  </>}
 </main>;
}
