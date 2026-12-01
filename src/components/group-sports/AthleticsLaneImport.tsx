'use client';

import {useState, type ChangeEvent} from 'react';
import {supabase} from '@/lib/supabase';
import {sportsConfirm} from '@/lib/group-sports/sports-dialog';

type Athlete={id:string;school:string;roster:{name:string}[];heat:number|null;lane:number|null;attendance:string;checked_at:string|null;received_at:string|null;result_status:string|null;current:boolean};
type Session={id:string;no:string;label:string;round:string;kind:string;state:string;status:string};
type LaneRow={person_id:string;heat:number;lane:number};
type PreviewRow=LaneRow&{name:string;school:string};
const columns=['session_id','person_id','school_name','athlete_name','heat','lane'];
const style='rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-900 disabled:opacity-50';
const readMessage=(e:unknown)=>e&&typeof e==='object'&&'message' in e?String(e.message):String(e);
const positive=(x:unknown)=>{const s=String(x??'').trim();if(!/^\d+$/.test(s))return NaN;const n=Number(s);return Number.isSafeInteger(n)&&n>=1&&n<=99?n:NaN;};

/**
 * Only a competition admin can upload the teacher’s official track or field plan.
 * The teacher works in an XLSX export containing *real person_id* values;
 * server-side RPC independently validates identity, roles, unique slots, and unprocessed attendance.
 */
export default function AthleticsLaneImport({session,people,canManage,onImported}:{session:Session;people:Athlete[];canManage:boolean;onImported:()=>Promise<void>}){
 const [preview,setPreview]=useState<PreviewRow[]>([]);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const isField=session.kind==='field';
 const groupLabel=isField?'กลุ่ม':'ฮีต';
 const orderLabel=isField?'ลำดับแข่งขัน':'ลู่วิ่ง';
 const planLabel=`${groupLabel}/${orderLabel}`;
 const enabled=canManage&&['track','relay','field'].includes(session.kind)&&['waiting','open'].includes(session.state)&&session.status==='published';
 const imported=people.filter(p=>p.heat!=null&&p.lane!=null).length;
 async function download(){
   setError('');
   try{
     const XLSX=await import('xlsx');
     const rows=[columns,...[...people].sort((a,b)=>a.school.localeCompare(b.school,'th')).map(p=>[
       session.id,p.id,p.school,p.roster.map(x=>x.name).join(' / '),p.heat??'',p.lane??''
     ])];
     const ws=XLSX.utils.aoa_to_sheet(rows);
     ws['!cols']=[{wch:39},{wch:39},{wch:34},{wch:42},{wch:12},{wch:12}];
     const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Athletics');
     XLSX.writeFile(wb,`athletics-${session.no}-${isField?'group-order':'heat-lane'}.xlsx`);
   }catch(e){setError('ดาวน์โหลด Excel ไม่สำเร็จ: '+readMessage(e));}
 }
 async function load(e:ChangeEvent<HTMLInputElement>){
   const file=e.currentTarget.files?.[0];e.currentTarget.value='';setPreview([]);setError('');setNotice('');
   if(!file)return;
   if(!/\.xlsx$/i.test(file.name)||file.size>2_000_000){setError('รับเฉพาะไฟล์ .xlsx ขนาดไม่เกิน 2 MB');return;}
   setBusy(true);
   try{
     const XLSX=await import('xlsx');
     const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});
     const ws=wb.Sheets.Athletics;
     if(!ws)throw Error('ไม่พบชีต Athletics; ให้ใช้เทมเพลตที่ดาวน์โหลดจากรายการนี้');
     const rows=XLSX.utils.sheet_to_json<Record<string,unknown>>(ws,{defval:'',raw:false});
     if(rows.length<1||rows.length>400)throw Error('ไฟล์ต้องมีรายชื่อ 1–400 แถว');
     const ids=new Set<string>(),slots=new Set<string>();const next:PreviewRow[]=[];
     const source=new Map(people.map(p=>[p.id,p]));
     for(let i=0;i<rows.length;i++){
       const r=rows[i],row=i+2;
       if(!columns.every(k=>Object.prototype.hasOwnProperty.call(r,k)))throw Error('หัวคอลัมน์ไม่ตรงกับเทมเพลต');
       if(String(r.session_id).trim()!==session.id)throw Error(`แถว ${row}: รหัสรายการ/รอบไม่ตรงกับหน้าที่เปิดอยู่`);
       const id=String(r.person_id).trim(),p=source.get(id);
       if(!p)throw Error(`แถว ${row}: ไม่พบรหัสนักกีฬาของรายการนี้`);
       if(String(r.school_name).trim()!==p.school||String(r.athlete_name).trim()!==p.roster.map(x=>x.name).join(' / '))throw Error(`แถว ${row}: ชื่อนักกีฬาหรือโรงเรียนเปลี่ยน กรุณาดาวน์โหลดเทมเพลตล่าสุด`);
       if(ids.has(id))throw Error(`แถว ${row}: นักกีฬาซ้ำ`);ids.add(id);
       const rawHeat=String(r.heat??'').trim(),rawLane=String(r.lane??'').trim();
       if(!rawHeat&&!rawLane)continue;
       const heat=positive(rawHeat),lane=positive(rawLane);
       if(!Number.isFinite(heat)||!Number.isFinite(lane))throw Error(`แถว ${row}: ${planLabel} ต้องเป็นจำนวนเต็ม 1–99 ทั้งคู่`);
       const slot=`${heat}:${lane}`;
       if(slots.has(slot))throw Error(`แถว ${row}: ${groupLabel} ${heat} ${orderLabel} ${lane} ซ้ำกัน`);slots.add(slot);
       if(p.attendance!=='pending'||p.checked_at||p.received_at||p.result_status)throw Error(`แถว ${row}: นักกีฬาคนนี้เริ่มตรวจรายงานตัวหรือบันทึกผลแล้ว ไม่สามารถนำเข้าทับได้`);
       if((p.heat!=null||p.lane!=null)&&(p.heat!==heat||p.lane!==lane))throw Error(`แถว ${row}: แผนเดิมต่างจากไฟล์ ระบบไม่อนุญาตเขียนทับ`);
       next.push({person_id:id,heat,lane,name:p.roster.map(x=>x.name).join(' / '),school:p.school});
     }
     if(!next.length)throw Error(`ยังไม่มีแถวที่กรอก${planLabel}`);
     setPreview(next);
   }catch(e){setError(readMessage(e));}finally{setBusy(false);}
 }
 async function save(){
   if(!preview.length||busy||!enabled)return;
   const ok=await sportsConfirm(`ยืนยันนำเข้า${planLabel} ${preview.length} คนในรายการ ${session.no}?\nระบบจะไม่แก้ข้อมูลที่ตรวจรับหรือบันทึกผลไปแล้ว`);
   if(!ok)return;
   setBusy(true);setError('');setNotice('');
   try{
     const {data,error}=await supabase.rpc('sports_ath_import_lanes_v1',{
       p_session:session.id,p_rows:preview.map(({person_id,heat,lane})=>({person_id,heat,lane}))
     });
     if(error)throw error;
     setPreview([]);await onImported();
     const changed=(data as {updated?:number}|null)?.updated??0;
     setNotice(`นำเข้า${planLabel}สำเร็จ ${changed} คน (รายการที่ตรงกับข้อมูลเดิมจะไม่เขียนซ้ำ)`);
   }catch(e){setError(readMessage(e)+' · ไม่ได้บันทึกการนำเข้าบางส่วน');}
   finally{setBusy(false);}
 }
 return <div className="my-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm">
   <div className="flex flex-wrap items-center justify-between gap-2"><div><b className="text-indigo-950">นำเข้าแผน{planLabel}ของครูกรีฑา</b><p className="text-xs text-slate-600">จัดแล้ว {imported}/{people.length} คน · ต้องใช้รหัสนักกีฬาจากเทมเพลตที่ส่งออกตามรายการและรอบนี้</p></div><button type="button" className={style} disabled={!enabled||busy||!people.length} onClick={()=>void download()}>↓ ดาวน์โหลด Excel สำหรับครูกรีฑา</button></div>
   <p className="my-2 text-xs text-indigo-900">ดาวน์โหลดเทมเพลตของรอบนี้ แล้วนำ{groupLabel} (heat) และ{orderLabel} (lane) จากแผนฉบับจริงของครูกรีฑามากรอก โดยไม่เปลี่ยนรหัสหรือชื่อ · นำเข้าก่อนบันทึกรายงานตัว · ช่องว่างจะไม่ถูกนำเข้า · ระบบไม่จัดลู่หรือกลุ่ม/ลำดับอัตโนมัติ</p>
   {enabled?<label className="block font-semibold">นำเข้าไฟล์ที่ครูจัดแล้ว (.xlsx)<input className="mt-1 block w-full rounded-lg border border-blue-200 bg-white p-2" type="file" accept=".xlsx" disabled={busy} onChange={e=>void load(e)}/></label>:<p className="font-semibold text-amber-800">การนำเข้าต้องใช้บัญชีแม่แอดมิน และรอบต้องยังเปิดดำเนินการได้</p>}
   {error&&<p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-red-800">{error}</p>}
   {notice&&<p role="status" className="mt-2 rounded-lg bg-emerald-50 p-2 text-emerald-800">{notice}</p>}
   {!!preview.length&&<div className="mt-3 rounded-xl bg-white p-3"><b>ตรวจตัวอย่างก่อนนำเข้า — {preview.length} คน</b><div className="max-h-48 overflow-auto"><table className="mt-2 w-full text-xs"><thead><tr>{['นักกีฬา','โรงเรียน',groupLabel,orderLabel].map(x=><th className="p-2 text-left" key={x}>{x}</th>)}</tr></thead><tbody>{preview.slice(0,40).map(r=><tr className="border-t" key={r.person_id}><td className="p-2">{r.name}</td><td>{r.school}</td><td>{r.heat}</td><td>{r.lane}</td></tr>)}</tbody></table></div>{preview.length>40&&<p className="text-xs">แสดง 40 คนแรกจาก {preview.length} คน</p>}
     <div className="mt-2 flex gap-2"><button className="rounded-lg bg-blue-700 px-3 py-2 font-bold text-white disabled:opacity-50" disabled={busy} onClick={()=>void save()}>ยืนยันนำเข้า {preview.length} คน</button><button className={style} disabled={busy} onClick={()=>setPreview([])}>ยกเลิก</button></div>
   </div>}
 </div>;
}
