'use client';
import Link from 'next/link';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from '@/lib/supabase';
import {certificateAward,type CertificateDocument} from '@/lib/group-sports/certificates';
import {validPayload,type PrintPayload} from '@/lib/group-sports/official-certificates';
import {OfficialCertificateCanvas} from './CertificatePrintSheets';
import {PersonnelCanvas,type PersonnelCertificate,type PersonnelPrintPayload} from './PersonnelCertificatePrintSheets';
import {certificatePdf,certificateZip,certificateFilename,rasterCertificate,saveCertificateFile,supportsCertificateStreaming,openCertificateSink,streamCertificatePdf,streamCertificateZip,type CertificateSink,type JpegPage} from '@/lib/group-sports/certificate-direct-download';
import {FIXED_LAYOUT} from '@/lib/group-sports/fixed-certificate-2569';
type SportRow=CertificateDocument & {event_id:string;event_code:string|null};
type Row={key:string;id:number;source:'sport'|'personnel';recipient_name:string;school_name:string;event_name:string;event_id:string;event_code:string|null;sport:string;kind:string;recipient_type:string;official_number:string;label:string};
const personnelLabels:Record<string,string>={organizer:'กรรมการจัดการแข่งขัน',judge:'กรรมการตัดสิน',helper:'นักเรียนช่วยงาน',parade:'นักเรียนขบวนพาเหรด'};
type CombinedPrint={items:Row[];sport:PrintPayload;personnel:PersonnelPrintPayload};
const emptySport=():PrintPayload=>({documents:[],templates:[]});
const emptyPersonnel=():PersonnelPrintPayload=>({documents:[],templates:[]});
type Result={admin:boolean;enabled:boolean;include_participation:boolean;allocation_status:string;documents:SportRow[]};
const SPORTS:Record<string,string>={FB:'ฟุตบอล',FS:'ฟุตซอล',BB:'บาสเกตบอล',VB:'วอลเลย์บอล',ST:'เซปักตะกร้อ',PT:'เปตอง',TT:'เทเบิลเทนนิส',BX:'มวยสากล',AT:'กรีฑา',ES:'อีสปอร์ต'};
const sportCode=(d:Row)=>d.sport;
const toSport=(d:SportRow):Row=>({key:`sport:${d.id}`,id:d.id,source:'sport',recipient_name:d.recipient_name,school_name:d.school_name,event_name:d.event_name,event_id:d.event_id,event_code:d.event_code,sport:d.event_code?.split('-')[1]||'',kind:d.kind,recipient_type:d.recipient_type,official_number:d.official_number||'',label:certificateAward(d.rank,d.kind)});
const toPersonnel=(d:PersonnelCertificate):Row=>{const sp=Object.keys(SPORTS).find(k=>SPORTS[k]===d.sport)||d.sport;return {key:`personnel:${d.id}`,id:d.id,source:'personnel',recipient_name:d.full_name,school_name:d.organization,event_name:[d.sport,d.duty].filter(Boolean).join(' · '),event_id:`personnel:${JSON.stringify([d.category,d.sport,d.duty])}`,event_code:null,sport:sp,kind:'personnel',recipient_type:d.category,official_number:d.official_number,label:personnelLabels[d.category]||d.category};};
const field='w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm';
const btn='rounded-xl border border-slate-300 bg-white px-4 py-2 font-bold text-sm disabled:opacity-40';
const primary='rounded-xl bg-emerald-700 text-white px-4 py-2 font-bold text-sm disabled:opacity-40';
const BATCH=50;
function message(e:unknown){return e&&typeof e==='object'&&'message'in e?String(e.message):'ดำเนินการไม่สำเร็จ';}
export default function EasyCertificateDownload({central=false}:{central?:boolean}){
 const [data,setData]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [sport,setSport]=useState(''),[event,setEvent]=useState(''),[school,setSchool]=useState(''),[kind,setKind]=useState(''),[role,setRole]=useState(''),[query,setQuery]=useState('');
 const [selected,setSelected]=useState<string[]>([]),[page,setPage]=useState(0),[payload,setPayload]=useState<CombinedPrint|null>(null);
 const [progress,setProgress]=useState('');
 const [personnel,setPersonnel]=useState<PersonnelCertificate[]>([]);
 const running=useRef(false),cancelled=useRef(false);
 const [streaming,setStreaming]=useState(false),[bulk,setBulk]=useState(false),[completed,setCompleted]=useState(0),[total,setTotal]=useState(0),[notice,setNotice]=useState(''),[closing,setClosing]=useState(false);
 useEffect(()=>{setStreaming(supportsCertificateStreaming());return ()=>{cancelled.current=true;};},[]);
 const load=useCallback(async()=>{if(running.current)return;running.current=true;setBusy(true);setError('');try{const r=await supabase.rpc('sports_cert_easy_list_594l2',{p_central:central});if(r.error)throw r.error;const d=r.data as Result;setData(d);setSelected([]);setPage(0);const p=await supabase.rpc('sports_cert_personnel_list_scoped_594l8c',{p_central:central});if(p.error){setPersonnel([]);setError('โหลดเกียรติบัตรผู้ปฏิบัติหน้าที่ไม่สำเร็จ: '+message(p.error));}else{setPersonnel((p.data||[]) as PersonnelCertificate[]);}}catch(e){setData(null);setPersonnel([]);setError(message(e));}finally{running.current=false;setBusy(false);}},[central]);
 useEffect(()=>{void load();},[load]);
 const rows=useMemo(()=>[...(data?.documents||[]).map(toSport),...personnel.map(toPersonnel)],[data,personnel]);
 const sports=useMemo(()=>Array.from(new Set(rows.map(sportCode))).filter(Boolean).sort((a,b)=>(SPORTS[a]||a).localeCompare(SPORTS[b]||b,'th')),[rows]);
 const events=useMemo(()=>Array.from(new Map(rows.filter(d=>!sport||sportCode(d)===sport).map(d=>[d.event_id,d.event_name])).entries()).sort((a,b)=>a[1].localeCompare(b[1],'th')),[rows,sport]);
 const schools=useMemo(()=>Array.from(new Set(rows.map(d=>d.school_name))).sort((a,b)=>a.localeCompare(b,'th')),[rows]);
 const filtered=useMemo(()=>rows.filter(d=>(!sport||sportCode(d)===sport)&&(!event||d.event_id===event)&&(!school||d.school_name===school)&&(!kind||d.kind===kind)&&(!role||d.recipient_type===role)&&(!query.trim()||`${d.recipient_name} ${d.official_number}`.toLowerCase().includes(query.trim().toLowerCase()))),[rows,sport,event,school,kind,role,query]);
 const chosen=useMemo(()=>{const ids=new Set(selected);return filtered.filter(d=>ids.has(d.key));},[filtered,selected]);
 const target=chosen.length?chosen:filtered;
 const pages=Math.max(1,Math.ceil(target.length/BATCH)),current=Math.min(page,pages-1),batch=target.slice(current*BATCH,(current+1)*BATCH);
 const selectedSet=new Set(selected);
 function reset(){setSelected([]);setPage(0);}
 function change(set:(v:string)=>void,v:string){set(v);reset();}
 function checkCancel(){if(cancelled.current)throw new DOMException('ยกเลิกการดาวน์โหลด','AbortError');}
 const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
 async function prepare(items:Row[]):Promise<Element[]>{
   checkCancel();
   const sportIds=items.filter(d=>d.source==='sport').map(d=>d.id),personnelIds=items.filter(d=>d.source==='personnel').map(d=>d.id);
   const [s,p]=await Promise.all([
    sportIds.length?supabase.rpc('sports_cert_easy_print_594l2',{p_central:central,p_ids:sportIds}):Promise.resolve(null),
    personnelIds.length?supabase.rpc('sports_cert_personnel_print_scoped_594l8c',{p_central:central,p_ids:personnelIds}):Promise.resolve(null)
   ]);
   if(s?.error)throw s.error;if(p?.error)throw p.error;
   const sp=s?s.data as PrintPayload:emptySport(),pp=p?p.data as PersonnelPrintPayload:emptyPersonnel();
   if(!validPayload(sp,sportIds)||new Set(sp.documents.map(d=>d.id)).size!==sportIds.length||pp.documents.length!==personnelIds.length||new Set(pp.documents.map(d=>d.id)).size!==personnelIds.length||!pp.documents.every(d=>personnelIds.includes(d.id)&&!d.revoked_at&&/^\d+\/2569$/.test(d.official_number)&&pp.templates.some(t=>t.id===d.template_id&&t.fields.layout_version===FIXED_LAYOUT&&!!t.image_data)))throw new Error('แม่แบบหรือเลขเกียรติบัตรไม่ครบ กรุณาโหลดข้อมูลใหม่');
   if(items.some(item=>{const d=item.source==='sport'?sp.documents.find(d=>d.id===item.id):pp.documents.find(d=>d.id===item.id);return !d||d.official_number!==item.official_number||('recipient_name'in d?d.recipient_name:d.full_name)!==item.recipient_name;}))throw new Error('ข้อมูลเกียรติบัตรเปลี่ยนแปลง กรุณาโหลดข้อมูลล่าสุด');
   await Promise.all([...sp.templates,...pp.templates].map(async t=>{const img=new Image();img.src=t.image_data;await img.decode();}));
   checkCancel();setPayload({items,sport:sp,personnel:pp});
   for(let i=0;i<300;i++){
    await frame();checkCancel();
    const sheets=Array.from(document.querySelectorAll('.cert-v33-print-pages .official-cert-sheet'));
    if(sheets.length!==items.length||sheets.some((el,j)=>el.getAttribute('data-combined-id')!==items[j].key||el.querySelector('[data-fixed-ready="false"]')))continue;
    const imgs=sheets.flatMap(el=>Array.from(el.querySelectorAll('img')));if(imgs.length!==items.length)throw new Error('แม่แบบไม่ครบ');
    await Promise.all(imgs.map(img=>img.decode()));await document.fonts.ready;
    await frame();checkCancel();
    return sheets;
   }
   throw new Error('ยังเตรียมหน้าพิมพ์หรือฟอนต์ไม่สำเร็จ กรุณาลองใหม่');
 }
 async function print(items:Row[],mode:'print'|'pdf'|'zip'='print'){
  if(running.current||!items.length||items.length>BATCH)return;
  running.current=true;cancelled.current=false;setBusy(true);setError('');setNotice('');setProgress('กำลังเตรียมข้อมูลเกียรติบัตร…');
  try{
   const sheets=await prepare(items);
   if(mode==='print'){window.print();return;}
   const images:JpegPage[]=[];const files:{name:string;bytes:Uint8Array}[]=[];
   for(let j=0;j<sheets.length;j++){
    checkCancel();setProgress(`กำลังสร้าง ${j+1}/${sheets.length} ฉบับ`);
    const image=await rasterCertificate(sheets[j]);
    if(mode==='zip'){const item=items[j];files.push({name:certificateFilename(item.recipient_name,item.event_name,item.official_number),bytes:new Uint8Array(await certificatePdf([image]).arrayBuffer())});}else images.push(image);
    await frame();
   }
   checkCancel();const stamp=`${items[0].official_number.replace('/','-')}_${items[items.length-1].official_number.replace('/','-')}`;
   if(mode==='zip')saveCertificateFile(certificateZip(files),`เกียรติบัตร_${stamp}.zip`);
   else saveCertificateFile(certificatePdf(images),items.length===1?certificateFilename(items[0].recipient_name,items[0].event_name,items[0].official_number):`เกียรติบัตร_${stamp}.pdf`);
  }catch(e){setError(message(e));}finally{setPayload(null);setProgress('');setBusy(false);running.current=false;}
 }
 async function downloadAll(items:Row[],mode:'pdf'|'zip'){
  if(running.current||!items.length)return;
  if(!supportsCertificateStreaming()){setError('กรุณาใช้ Chrome/Edge ที่รองรับการบันทึกไฟล์ หรือดาวน์โหลดชุดละ 50 ใบ');return;}
  running.current=true;cancelled.current=false;setBusy(true);setBulk(true);setClosing(false);setError('');setNotice('');setCompleted(0);setTotal(items.length);setProgress('เลือกตำแหน่งบันทึกไฟล์…');
  let sink:CertificateSink|undefined;
  try{
   const unique=new Set(items.map(d=>d.official_number));if(unique.size!==items.length||items.some(d=>!/^\d+\/2569$/.test(d.official_number)))throw new Error('หมายเลขเกียรติบัตรซ้ำหรือไม่ครบ กรุณาโหลดข้อมูลล่าสุด');
   const stamp=`${items[0].official_number.replace('/','-')}_${items[items.length-1].official_number.replace('/','-')}`;
   // The picker is invoked before any awaited network operation to retain user activation.
   sink=await openCertificateSink(`เกียรติบัตร_${items.length}ฉบับ_${stamp}.${mode}`,mode);checkCancel();
   const pdf=mode==='pdf'?streamCertificatePdf(sink,items.length):null,zip=mode==='zip'?streamCertificateZip(sink,items.length):null;
   if(pdf)await pdf.start();
   for(let start=0;start<items.length;start+=BATCH){
    checkCancel();const chunk=items.slice(start,start+BATCH);setProgress(`กำลังโหลดข้อมูลชุด ${Math.floor(start/BATCH)+1}/${Math.ceil(items.length/BATCH)}…`);
    const sheets=await prepare(chunk);
    for(let j=0;j<sheets.length;j++){
     checkCancel();setProgress(`กำลังสร้าง ${start+j+1}/${items.length} ฉบับ`);
     const image=await rasterCertificate(sheets[j]);checkCancel();
     if(pdf)await pdf.append(image);
     else if(zip){const item=chunk[j];await zip.append({name:certificateFilename(item.recipient_name,item.event_name,item.official_number),bytes:new Uint8Array(await certificatePdf([image]).arrayBuffer())});}
     setCompleted(start+j+1);await frame();
    }
    setPayload(null);await frame();
   }
   checkCancel();setProgress('กำลังปิดไฟล์…');if(pdf)await pdf.finish();else if(zip)await zip.finish();checkCancel();setClosing(true);await sink.close();sink=undefined;setNotice(`บันทึก ${mode.toUpperCase()} สำเร็จ ${items.length} ฉบับ`);
  }catch(e){if(sink){try{await sink.abort();}catch{setError('ไม่สามารถยกเลิกไฟล์ชั่วคราวได้ กรุณาตรวจไฟล์ปลายทางก่อนใช้งาน');}}
   if(cancelled.current||(e instanceof DOMException&&e.name==='AbortError'))setNotice('ยกเลิกการดาวน์โหลดแล้ว ไม่ได้ยืนยันบันทึกไฟล์');else setError(message(e));
  }finally{setPayload(null);setProgress('');setBulk(false);setClosing(false);setBusy(false);running.current=false;}
 }

 return <main className="min-h-screen bg-slate-100 text-slate-900"><div className="print:hidden mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
 <header className="rounded-2xl bg-gradient-to-r from-blue-950 to-blue-700 p-5 text-white"><div className="flex flex-wrap gap-3 text-sm"><Link className="underline" href="/group-sports">← กลับหน้ากีฬากลุ่ม</Link>{!data&&<Link className="underline" href={central?'/login':'/group-sports/login'}>เข้าสู่ระบบ</Link>}{central&&data?.admin&&<Link className="underline" href="/group-sports/certificates/numbering">จัดการแม่แบบและทะเบียนเลขกลาง</Link>}</div><h1 className="mt-3 text-2xl font-black">ดาวน์โหลดเกียรติบัตร</h1><p className="text-sm">ภูลังกาเกมส์ ครั้งที่ 30 · ประจำปี 2569 · v33.59.4L.9.1</p>{data?.admin&&!central&&<p className="mt-1 text-xs">กำลังใช้งานด้วยสิทธิ์ผู้ดูแลการแข่งขัน (ดูได้ทุกโรงเรียน)</p>}</header>
 {progress&&<div role="status" className="sticky top-0 z-20 rounded-xl bg-blue-50 p-3 text-blue-900"><div className="flex flex-wrap items-center justify-between gap-2"><span>{progress}</span>{bulk&&<button type="button" className={btn} disabled={closing||cancelled.current} onClick={()=>{cancelled.current=true;setProgress('กำลังยกเลิก…');}}>ยกเลิกการดาวน์โหลด</button>}</div>{bulk&&<div className="mt-2"><progress className="w-full accent-emerald-700" max={Math.max(1,total)} value={completed}/><p className="text-xs">{completed}/{total} ฉบับ</p></div>}</div>}
 {notice&&<p role="status" className="rounded-xl bg-slate-50 p-3 text-slate-900">{notice}</p>}
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
 <section className="rounded-2xl bg-white p-4 shadow-sm space-y-3"><div className="flex flex-wrap justify-between items-center gap-2"><h2 className="font-bold text-lg">ค้นหาเกียรติบัตร {data?`(${rows.length.toLocaleString()} ฉบับ)`:' '}</h2><button className={btn} disabled={busy} onClick={()=>void load()}>{busy?'กำลังดำเนินการ…':'โหลดข้อมูลล่าสุด'}</button></div>
 {data&&!data.enabled&&<p className="rounded-lg bg-amber-50 p-3 text-sm">{central&&data.admin?<>ระบบจัดสรรเลขกลางยังไม่เปิด <Link className="underline" href="/group-sports/certificates/numbering">ตั้งค่าระบบกลาง</Link></>:rows.length?"สามารถดาวน์โหลดฉบับที่พร้อมแล้วได้ ส่วนฉบับใหม่รอระบบกลาง":"ยังไม่มีเกียรติบัตรพร้อมดาวน์โหลด กรุณาติดต่อผู้ดูแลการแข่งขัน"}</p>}
 {central&&data?.admin&&data.enabled&&!data.include_participation&&<p className="text-sm text-amber-800">ยังไม่ได้เปิดออกเกียรติบัตรเข้าร่วมอัตโนมัติ</p>}
 {data?.enabled&&data.allocation_status!=='ready'&&<p className="text-sm text-amber-800">{central&&data.admin?`จัดสรรเลขยังไม่ครบ (${data.allocation_status}) กรุณาโหลดใหม่หรือติดต่อผู้ดูแล` : "เกียรติบัตรบางฉบับกำลังเตรียมข้อมูล กรุณาโหลดข้อมูลล่าสุดอีกครั้ง"}</p>}
 {data&&<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
 <label className="text-sm font-bold">ค้นหาชื่อ / เลขที่<input className={field} value={query} disabled={busy} onChange={e=>change(setQuery,e.target.value)} placeholder="ชื่อ–นามสกุล หรือเลขเกียรติบัตร"/></label>
 <label className="text-sm font-bold">ประเภทกีฬา<select className={field} value={sport} disabled={busy} onChange={e=>{change(setSport,e.target.value);setEvent('');}}><option value="">ทุกกีฬา</option>{sports.map(s=><option key={s} value={s}>{SPORTS[s]||s}</option>)}</select></label>
 <label className="text-sm font-bold">รายการแข่งขัน / หน้าที่<select className={field} value={event} disabled={busy} onChange={e=>change(setEvent,e.target.value)}><option value="">ทุกรายการ</option>{events.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <label className="text-sm font-bold">โรงเรียน / หน่วยงาน<select className={field} value={school} disabled={busy} onChange={e=>change(setSchool,e.target.value)}><option value="">{schools.length===1?schools[0]:'ทุกโรงเรียนที่มีสิทธิ์'}</option>{schools.length>1&&schools.map(s=><option key={s}>{s}</option>)}</select></label>
 <label className="text-sm font-bold">ประเภทเกียรติบัตร<select className={field} value={kind} disabled={busy} onChange={e=>change(setKind,e.target.value)}><option value="">ทั้งหมด</option><option value="award">รางวัล</option><option value="participation">เข้าร่วมการแข่งขัน</option><option value="personnel">ผู้ปฏิบัติหน้าที่</option></select></label>
 <label className="text-sm font-bold">ผู้รับ<select className={field} value={role} disabled={busy} onChange={e=>change(setRole,e.target.value)}><option value="">ทั้งหมด</option><option value="athlete">นักกีฬา</option><option value="coach">ครูผู้ควบคุมทีม</option>{Object.entries(personnelLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 </div>}
 </section>
 {data&&<section className="rounded-2xl bg-white p-4 shadow-sm space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold text-lg">พบ {filtered.length.toLocaleString()} ฉบับ</h2><p className="text-xs text-slate-600">{chosen.length?`เลือก ${chosen.length} ฉบับ`:'ไม่เลือกเป็นรายคน = ดาวน์โหลดตามตัวกรอง แบ่งชุดละ 50 ใบ'}</p></div><div className="flex flex-wrap gap-2"><button className={btn} disabled={busy||!filtered.length} onClick={()=>{setSelected(filtered.map(d=>d.key));setPage(0);}}>เลือกทั้งหมด</button><button className={btn} disabled={busy||!selected.length} onClick={reset}>ล้างที่เลือก</button><button className={primary} disabled={busy||!batch.length} onClick={()=>void print(batch,'pdf')}>ดาวน์โหลด PDF ({batch.length})</button><button className={primary} disabled={busy||!batch.length} onClick={()=>void print(batch,'zip')}>ดาวน์โหลด ZIP ({batch.length})</button><button className={btn} disabled={busy||!batch.length} onClick={()=>void print(batch)}>พิมพ์</button></div></div>
 {target.length>BATCH&&<div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3"><button className={primary} disabled={busy||!streaming} onClick={()=>void downloadAll(target,'pdf')}>ดาวน์โหลด PDF ทั้งหมด ({target.length})</button><button className={primary} disabled={busy||!streaming} onClick={()=>void downloadAll(target,'zip')}>ดาวน์โหลด ZIP ทั้งหมด ({target.length})</button><p className="text-xs text-slate-600">{streaming?'บันทึกเป็นไฟล์เดียวตามรายชื่อที่เลือกหรือตัวกรอง · แบ่งประมวลผลภายในชุดละ 50 ใบ':'เบราว์เซอร์นี้ไม่รองรับบันทึกไฟล์ขนาดใหญ่ กรุณาใช้ Chrome/Edge หรือดาวน์โหลดทีละชุด'}</p></div>}
 {pages>1&&<div className="flex flex-wrap items-center gap-2 rounded-lg bg-blue-50 p-2 text-sm"><span>ชุด {current+1}/{pages} · {current*BATCH+1}–{current*BATCH+batch.length} จาก {target.length} ใบ</span><button className={btn} disabled={busy||current===0} onClick={()=>setPage(current-1)}>ชุดก่อนหน้า</button><button className={btn} disabled={busy||current===pages-1} onClick={()=>setPage(current+1)}>ชุดถัดไป</button></div>}
 <div className="max-h-[65vh] overflow-auto divide-y">{filtered.map(d=><div key={d.key} className="flex items-center gap-3 py-3 text-sm"><input type="checkbox" aria-label={`เลือก ${d.recipient_name}`} checked={selectedSet.has(d.key)} disabled={busy} onChange={e=>{setSelected(old=>e.target.checked?[...old,d.key]:old.filter(x=>x!==d.key));setPage(0);}}/><div className="min-w-0 flex-1"><p className="font-bold">{d.recipient_name}</p><p className="text-xs text-slate-600">{d.school_name} · {d.event_name} · {personnelLabels[d.recipient_type]||(d.recipient_type==='coach'?'ผู้ควบคุมทีม':'นักกีฬา')}</p><p className="text-xs">{d.label} · {d.official_number}</p></div><button className={btn} disabled={busy} onClick={()=>void print([d],'pdf')}>PDF</button></div>)}</div>
 {!filtered.length&&<p className="text-sm text-slate-500">{!rows.length?"ยังไม่มีเกียรติบัตรพร้อมดาวน์โหลด":"ไม่พบเกียรติบัตรตามตัวกรอง"}</p>}
 <p className="text-xs text-slate-600">PDF รวม หรือ ZIP แยก PDF รายใบ · A4 แนวนอน · ชุดละ 50 ใบ · ยังใช้ปุ่มพิมพ์แบบเดิมได้</p></section>}
 </div>{payload&&<div className="cert-v33-print-pages" aria-label="เกียรติบัตรสำหรับพิมพ์">{payload.items.map(item=>{
 if(item.source==='sport'){const doc=payload.sport.documents.find(d=>d.id===item.id)!;return <section key={item.key} data-combined-id={item.key} className="cert-v33-sheet official-cert-sheet"><OfficialCertificateCanvas doc={doc} template={payload.sport.templates.find(t=>t.id===doc.template_id)!}/></section>;}
 const doc=payload.personnel.documents.find(d=>d.id===item.id)!;return <section key={item.key} data-combined-id={item.key} className="cert-v33-sheet official-cert-sheet"><PersonnelCanvas doc={doc} template={payload.personnel.templates.find(t=>t.id===doc.template_id)!}/></section>;
 })}</div>}</main>;
}
