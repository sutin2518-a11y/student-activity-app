'use client';
import {saConfirm} from "@/lib/sa-dialog";

import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {supabase} from '@/lib/supabase';
import {GALLERY_API,GALLERY_SPORTS,bangkokDay,galleryLabel,type GalleryPhoto} from '@/lib/group-sports/gallery-shared';
const btn='rounded-xl bg-[#0755ce] px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50';
const alt='rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-bold text-[#0755ce] hover:bg-blue-50 disabled:opacity-50';
const field='w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900';
const panel='rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6';
class GalleryHttpError extends Error {
 constructor(message:string,readonly status:number){super(message);}
}
async function request(url:string,init:RequestInit={}){
 const r=await fetch(url,init);let j;
 try{j=await r.json();}catch{throw new GalleryHttpError(`เซิร์ฟเวอร์ตอบกลับผิดรูปแบบ (HTTP ${r.status})`,r.status);}
 if(!r.ok)throw new GalleryHttpError(`${j.error||'ไม่สามารถโหลดข้อมูล'} (HTTP ${r.status})`,r.status);
 return j;
}
async function compress(file:File){
 let bitmap:ImageBitmap|null=null;let img:HTMLImageElement|null=null;let objectUrl='';
 try{
  if(typeof createImageBitmap==='function'){
   try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{/* fallback for mobile browsers */}
  }
  if(!bitmap){
   objectUrl=URL.createObjectURL(file);const source=new Image();
   await new Promise<void>((resolve,reject)=>{source.onload=()=>resolve();source.onerror=()=>reject(new Error('เปิดไฟล์ภาพไม่ได้ กรุณาลอง JPEG หรือ PNG'));source.src=objectUrl;});img=source;
  }
  const source=bitmap||img;if(!source)throw new Error('เปิดไฟล์ภาพไม่ได้');
  const w=bitmap?bitmap.width:img!.naturalWidth,h=bitmap?bitmap.height:img!.naturalHeight;
  if(!w||!h)throw new Error('ขนาดภาพไม่ถูกต้อง');
  const c=document.createElement('canvas'),ctx=c.getContext('2d');if(!ctx)throw new Error('ไม่สามารถประมวลผลภาพ');
  // Some iPad/iPhone browsers can decode WebP but cannot encode it with canvas.toBlob.
  // Try WebP first, then JPEG; the server always normalizes to WebP before Drive.
  for(const mime of ['image/webp','image/jpeg'] as const){
   let supported=true;
   for(const max of [1280,1024,800]){
    const scale=Math.min(1,max/Math.max(w,h));c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
    if(mime==='image/jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);}
    ctx.drawImage(source,0,0,c.width,c.height);
    for(const quality of [.8,.68,.56,.44]){
     let b:Blob|null=null;
     try{b=await new Promise<Blob|null>(r=>c.toBlob(r,mime,quality));}catch{/* unsupported encoder */}
     if(!b||b.type!==mime){supported=false;break;}
     if(b.size>0&&(b.size<=150000||(max===800&&quality===.44&&b.size<=500000)))return b;
    }
    if(!supported)break;
   }
  }
  throw new Error('ไม่สามารถบีบอัดภาพเป็น WebP หรือ JPEG ภายในขนาดที่กำหนด');
 }finally{bitmap?.close();if(objectUrl)URL.revokeObjectURL(objectUrl);}
}
export default function GalleryPage(){
 const [sport,setSport]=useState(''),[date,setDate]=useState(''),[photos,setPhotos]=useState<GalleryPhoto[]>([]),[more,setMore]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [token,setToken]=useState(''),[allowed,setAllowed]=useState(false),[admin,setAdmin]=useState(false),[mode,setMode]=useState<'public'|'manage'>('public');
 const [uploadSport,setUploadSport]=useState('general'),[uploadDate,setUploadDate]=useState(''),[caption,setCaption]=useState(''),[consent,setConsent]=useState(false),[files,setFiles]=useState<File[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 // คำนวณวันที่ปัจจุบันหลัง mount บน browser เท่านั้น
 // ป้องกัน Next.js 16 แจ้ง unstable value `new Date()` ระหว่าง Static Pre-render
 useEffect(()=>{setUploadDate(bangkokDay());},[]);
 const [uploadMessage,setUploadMessage]=useState(''),[uploadErrors,setUploadErrors]=useState<string[]>([]),[uploadProgress,setUploadProgress]=useState(0);
 const [managed,setManaged]=useState<GalleryPhoto[]>([]),[managedMore,setManagedMore]=useState(false),[emails,setEmails]=useState<string[]>([]),[email,setEmail]=useState(''),[preview,setPreview]=useState<{url:string;caption:string;download?:boolean}|null>(null),[slide,setSlide]=useState(false);
 const uploadKeys=useRef(new WeakMap<File,string>());
 const [settings,setSettings]=useState<{school_upload:boolean;home_visible:boolean}|null>(null);
 const camera=useRef<HTMLInputElement>(null),library=useRef<HTMLInputElement>(null),generation=useRef(0),previewObject=useRef(''),uploadLock=useRef(false);
 const headers=useCallback(()=>({Authorization:`Bearer ${token}`}),[token]);
 const loadPublic=useCallback(async(offset=0)=>{const g=++generation.current;setLoading(true);setError('');try{const p=new URLSearchParams({limit:'24',offset:String(offset)});if(sport)p.set('sport',sport);if(date)p.set('date',date);const j=await request(`${GALLERY_API}?${p}`);if(g!==generation.current)return;setPhotos(old=>offset?[...old,...(j.photos as GalleryPhoto[]).filter(p=>!old.some(x=>x.id===p.id))]:j.photos);setMore(j.more);}catch(e){if(g===generation.current)setError(e instanceof Error?e.message:'โหลดภาพไม่สำเร็จ');}finally{if(g===generation.current)setLoading(false);}},[sport,date]);
 useEffect(()=>{setPhotos([]);setMore(false);void loadPublic();return()=>{generation.current++;};},[loadPublic]);
 const [canUpload,setCanUpload]=useState(false);
 const [accessMessage,setAccessMessage]=useState('');
 useEffect(()=>{
   let version=0;
   const apply=async(t:string)=>{
     const current=++version;
     setToken(t);setCanUpload(false);setAllowed(false);setAdmin(false);setAccessMessage('');
     if(!t){setMode('public');return;}
     try{
       const result=await request(`${GALLERY_API}?mode=access`,{headers:{Authorization:`Bearer ${t}`}});
       if(version===current){setAllowed(true);setCanUpload(result.canUpload===true);setAdmin(!!result.admin);}
     }catch(e){
       if(version===current){setMode('public');setAccessMessage(e instanceof GalleryHttpError && e.status===403?'บัญชีนี้มีสิทธิ์ดูภาพเท่านั้น สำหรับบัญชี @chiangkham.ac.th ชื่อก่อน @ ต้องเป็นตัวอักษรอังกฤษล้วนจึงจะส่งภาพได้':'ตรวจสอบสิทธิ์ส่งภาพไม่สำเร็จ กรุณาโหลดหน้าใหม่');}
     }
   };
   const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{void apply(session?.access_token||'');});
   return ()=>{version++;subscription.unsubscribe();};
 },[]);
 const loadManage=useCallback(async(offset=0)=>{try{const j=await request(`${GALLERY_API}?mode=manage&offset=${offset}`,{headers:headers()});setManaged(old=>offset?[...old,...j.photos]:j.photos);setManagedMore(j.more);if(admin){const r=await request(`${GALLERY_API}?mode=photographers`,{headers:headers()});setEmails(r.emails);setSettings(r.settings);}}catch(e){setNotice(e instanceof Error?e.message:'โหลดข้อมูลไม่สำเร็จ');}},[headers,admin]);
 useEffect(()=>{if(mode==='manage'&&allowed)void loadManage();},[mode,allowed,loadManage]);
 useEffect(()=>()=>{if(previewObject.current)URL.revokeObjectURL(previewObject.current);},[]);
 const closePreview=useCallback(()=>{setPreview(null);setSlide(false);if(previewObject.current){URL.revokeObjectURL(previewObject.current);previewObject.current='';}},[]);
 useEffect(()=>{if(!preview)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape')closePreview();};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[preview,closePreview]);
 useEffect(()=>{if(!slide||!preview||!photos.length)return;const t=setInterval(()=>{if(document.hidden)return;setPreview(p=>{const i=photos.findIndex(x=>`${GALLERY_API}/${x.id}`===p?.url);const next=photos[(i+1)%photos.length];return {url:`${GALLERY_API}/${next.id}`,caption:next.caption||galleryLabel(next.sport),download:true};});},4000);return()=>clearInterval(t);},[slide,preview,photos]);
 const selectFiles=(input:HTMLInputElement)=>{
  // FileList is live: take a snapshot BEFORE clearing the input (React may defer state updates).
  const picked=Array.from(input.files||[]);input.value='';
  if(!picked.length||busy||uploadLock.current)return;
  if(files.length+picked.length>10){setUploadMessage(`เลือกได้สูงสุด 10 ภาพต่อชุด · ยังเลือกเพิ่มได้ ${10-files.length} ภาพ กรุณาเลือกใหม่`);return;}
  const freshSelection=files.length===0;
  const batch=[...files,...picked];
  setFiles(batch);setUploadErrors([]);setUploadProgress(0);
  // Only auto-send a fresh selection with prior explicit consent. Retain failed files for manual retry after the single connection retry.
  if(freshSelection&&consent&&uploadDate){void upload(batch);return;}
  setUploadMessage('เลือกภาพแล้ว กรุณาตรวจข้อมูล ยืนยันสิทธิ์ และกดส่งภาพ');
 };
 async function upload(batch:File[]=files){
  if(busy||uploadLock.current)return;
  if(!batch.length||!consent||!uploadDate){setUploadMessage('กรุณาเลือกภาพ ระบุวันที่ และยืนยันสิทธิ์เผยแพร่');return;}
  uploadLock.current=true;setBusy(true);setUploadMessage('เริ่มส่งภาพ…');setUploadErrors([]);setUploadProgress(0);
  const remaining:File[]=[];const errors:string[]=[];let success=0;let published=0;
  try{
   for(const [i,file] of batch.entries()){
    let stage='บีบอัดภาพ';
    try{
     setUploadMessage(`กำลังบีบอัดภาพ ${i+1}/${batch.length}`);
     if(file.size>30*1024*1024)throw new Error('ไฟล์ต้นฉบับเกิน 30 MB');
     const b=await compress(file);stage='ส่งเข้าระบบ';
     setUploadMessage(`กำลังส่งภาพ ${i+1}/${batch.length} เข้า Google Drive และบันทึกข้อมูล`);
     const f=new FormData();f.append('file',b,b.type==='image/jpeg'?'photo.jpg':'photo.webp');f.append('sport',uploadSport);f.append('date',uploadDate);f.append('caption',caption);f.append('consent','yes');
     const key=uploadKeys.current.get(file) || crypto.randomUUID();
     uploadKeys.current.set(file,key);f.append('uploadKey',key);
     const send=()=>request(GALLERY_API,{method:'POST',headers:headers(),body:f});
     const result=await send().catch(async err=>{
       if(!(err instanceof TypeError || (err instanceof GalleryHttpError && [502,503,504].includes(err.status))))throw err;
       setUploadMessage(`การเชื่อมต่อขัดข้อง กำลังลองส่งภาพ ${i+1} อีกครั้ง`);
       await new Promise(resolve=>setTimeout(resolve,1500));
       return send();
     });
     if(!result.photo?.id)throw new Error('ไม่ได้รับรหัสภาพจากเซิร์ฟเวอร์ กรุณาตรวจรายการภาพก่อนส่งซ้ำ');
     success++;if(result.photo.status==='published')published++;
    }catch(e){remaining.push(file);errors.push(`${file.name} — ${stage}: ${e instanceof Error?e.message:'ไม่ทราบสาเหตุ'}`);setUploadErrors([...errors]);}
    setUploadProgress(Math.round((i+1)*100/batch.length));
   }
   setFiles(remaining);
   setUploadMessage(`ส่งสำเร็จ ${success} ภาพ · เผยแพร่แล้ว ${published} ภาพ${remaining.length?` · ไม่สำเร็จ ${remaining.length} ภาพ (กดส่งซ้ำได้)` : ''}${published<success?' · บางภาพยังไม่เผยแพร่ กรุณาตรวจสอบรายการภาพ':''}${published&& !remaining.length?' · ถ่ายหรือเลือกภาพชุดต่อไปได้เลย':''}`);
   await loadManage();
  }finally{uploadLock.current=false;setBusy(false);}
 }
 async function action(action:string,id?:string,who?:string,setting?:string,value?:boolean){if(busy)return;if(action==='delete'&&!await saConfirm('ย้ายภาพที่ซ่อนไปถังขยะ Google Drive หรือไม่?'))return;setBusy(true);try{await request(GALLERY_API,{method:'PATCH',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify({action,id,email:who,setting,value})});setNotice('บันทึกสำเร็จ');setEmail('');await loadManage();}catch(e){setNotice(e instanceof Error?e.message:'บันทึกไม่สำเร็จ');}finally{setBusy(false);}}
 async function privatePreview(p:GalleryPhoto){try{const r=await fetch(`${GALLERY_API}/${p.id}?preview=1`,{headers:headers()});if(!r.ok)throw new Error();if(previewObject.current)URL.revokeObjectURL(previewObject.current);previewObject.current=URL.createObjectURL(await r.blob());setPreview({url:previewObject.current,caption:p.caption||galleryLabel(p.sport)});}catch{setNotice('ไม่สามารถเปิดภาพได้');}}
 const show=(p:GalleryPhoto)=>setPreview({url:`${GALLERY_API}/${p.id}`,caption:p.caption||galleryLabel(p.sport),download:true});
 return <main className="mx-auto min-h-screen max-w-7xl space-y-4 bg-[#e8f3eb] p-3 sm:p-6 text-slate-900">
 <header className="rounded-2xl border-t-4 border-[#efff18] bg-gradient-to-r from-[#07123d] to-[#0755ce] p-5 text-white sm:p-7"><div className="flex items-center justify-between gap-3"><Link href="/group-sports" className="text-sm font-bold text-white underline">← หน้าหลัก</Link>{!token&&<Link href="/login?gallery=1" className="text-sm font-bold text-white underline">เข้าสู่ระบบ Google เพื่อส่งภาพ</Link>}</div><p className="mt-5 text-xs font-black tracking-widest text-yellow-200">PHULANGKA GAMES 2026</p><h1 className="mt-1 text-2xl font-black sm:text-4xl">📷 ภาพการแข่งขัน</h1><p className="mt-2 text-sm text-blue-100">ภูลังกาเกมส์ ครั้งที่ 30</p></header>
 {accessMessage&&<p role="status" className="text-sm">{accessMessage}</p>}
 {allowed&&<nav className="flex flex-wrap gap-2"><button className={mode==='public'?btn:alt} onClick={()=>{setMode('public');void loadPublic();}}>คลังภาพสาธารณะ</button><button className={mode==='manage'?btn:alt} onClick={()=>setMode('manage')}>{canUpload?'ถ่ายภาพ / จัดการภาพ':'จัดการภาพ'}</button></nav>}
 {mode==='public'||!allowed?<section className={panel}><div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4"><label className="text-sm font-bold">ประเภทกีฬา<select className={field} value={sport} onChange={e=>setSport(e.target.value)}><option value="">ทุกประเภทกีฬา</option>{GALLERY_SPORTS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label className="text-sm font-bold">วันที่<input type="date" className={field} value={date} onChange={e=>setDate(e.target.value)}/></label><button className={alt} onClick={()=>{setDate('');setSport('');}}>ล้างตัวกรอง</button><button className={alt} disabled={!photos.length} onClick={()=>{show(photos[0]);setSlide(true);}}>▶ เล่นสไลด์ภาพ</button></div><div className="flex justify-end"><button className={alt} disabled={loading} onClick={()=>void loadPublic()}>↻ โหลดภาพล่าสุด</button></div>{error&&<p role="alert" className="py-3 text-red-700">{error}</p>}{loading&&!photos.length?<p className="py-5">กำลังโหลดภาพ…</p>:!photos.length&&!error?<p className="py-5 text-slate-500">ยังไม่มีภาพที่เผยแพร่</p>:<div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{photos.map(p=><button key={p.id} onClick={()=>show(p)} className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left"><img src={`${GALLERY_API}/${p.id}?size=thumb`} alt={p.caption||galleryLabel(p.sport)} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover"/><div className="p-2"><strong className="block text-sm text-[#102e70]">{galleryLabel(p.sport)}</strong><span className="block text-xs text-slate-500">{p.photo_date}</span>{p.caption&&<p className="text-xs break-words">{p.caption}</p>}</div></button>)}</div>}{more&&<button className={`${btn} mt-4`} disabled={loading} onClick={()=>void loadPublic(photos.length)}>โหลดภาพเพิ่มเติม</button>}</section>:<>
 {canUpload&&<section className={panel}><h2 className="mb-4 text-xl font-black text-[#102e70]">ส่งภาพการแข่งขัน</h2><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-bold">ประเภทกีฬา<select className={field} disabled={busy} value={uploadSport} onChange={e=>setUploadSport(e.target.value)}>{GALLERY_SPORTS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label className="text-sm font-bold">วันที่ถ่ายภาพ<input className={field} type="date" disabled={busy} value={uploadDate} onChange={e=>setUploadDate(e.target.value)}/></label></div><div className="mt-3"><label className="block text-sm font-bold">คำบรรยายภาพ (ไม่บังคับ)<textarea className={field} maxLength={250} disabled={busy} value={caption} onChange={e=>setCaption(e.target.value)}/></label></div><label className="my-3 flex gap-2 text-sm"><input type="checkbox" disabled={busy} checked={consent} onChange={e=>setConsent(e.target.checked)}/>ยืนยันว่ามีสิทธิ์เผยแพร่ภาพและได้รับอนุญาตตามนโยบายโรงเรียน</label><p className="text-xs font-medium text-blue-900">เมื่อยืนยันสิทธิ์แล้ว ภาพที่ถ่ายหรือเลือกใหม่จะส่งและเผยแพร่โดยอัตโนมัติ กรุณาตรวจสอบประเภทกีฬา วันที่ และคำบรรยายก่อนเลือกภาพ</p><div className="my-4 grid grid-cols-2 gap-3"><button className={`${btn} py-5`} disabled={busy} onClick={()=>camera.current?.click()}>📷 ถ่ายภาพ</button><button className={`${btn} py-5`} disabled={busy} onClick={()=>library.current?.click()}>🖼 เลือกจากคลัง</button><input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e=>selectFiles(e.currentTarget)}/><input ref={library} type="file" accept="image/*" multiple hidden onChange={e=>selectFiles(e.currentTarget)}/></div><p className="text-sm font-bold">เลือกแล้ว {files.length}/10 ภาพ</p><div className="my-2 space-y-1">{files.map((f,i)=><div key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-blue-50 p-2 text-xs"><span className="break-all">{f.name}</span><button disabled={busy} className="font-bold text-red-700" onClick={()=>setFiles(old=>old.filter((_,j)=>i!==j))}>นำออก</button></div>)}</div><button className={btn} disabled={busy||!files.length||!consent||!uploadDate} onClick={()=>void upload()}>{busy?'กำลังดำเนินการ…':'ส่งภาพ / ส่งซ้ำ'}</button><p className="mt-2 text-xs text-slate-600">ส่งได้ครั้งละไม่เกิน 10 ภาพ · หากเลือกก่อนยืนยันสิทธิ์ หรือมีภาพส่งไม่สำเร็จ ให้กดส่งภาพ / ส่งซ้ำ · ภาพที่บันทึกสำเร็จจะแสดงในคลังภาพโดยไม่ต้องรออนุมัติ</p>{uploadMessage&&<div role="status" aria-live="polite" className={`mt-3 rounded-xl border p-3 text-sm font-bold ${uploadErrors.length?'border-red-200 bg-red-50 text-red-800':!busy&&uploadProgress===100?'border-emerald-200 bg-emerald-50 text-emerald-800':'border-blue-200 bg-blue-50 text-blue-900'}`}><p>{uploadMessage}</p>{busy&&<progress className="mt-2 w-full" max={100} value={uploadProgress}/>} {uploadErrors.length>0&&<ul className="mt-2 list-disc space-y-1 pl-5 text-xs font-normal break-all">{uploadErrors.map((msg,i)=><li key={i}>{msg}</li>)}</ul>}</div>}</section>}
 {admin&&<section className={panel}><h2 className="mb-3 text-xl font-black text-[#102e70]">สิทธิ์ช่างภาพและการแสดงผล</h2>{settings&&<div className="mb-4 space-y-3">
 {([['school_upload','อนุญาตให้บัญชี Google @chiangkham.ac.th ที่ชื่อก่อน @ เป็นตัวอักษรอังกฤษล้วนส่งภาพ'],['home_visible','แสดงกล่องภาพการแข่งขันบนหน้าหลัก']] as const).map(([key,label])=><label key={key} className="flex items-center gap-3 text-sm font-bold"><input type="checkbox" checked={settings[key]} disabled={busy} onChange={e=>void action('set-setting',undefined,undefined,key,e.target.checked)}/>{label}</label>)}
 </div>}<h3 className="mb-2 font-bold">ช่างภาพที่ได้รับสิทธิ์รายบุคคล</h3><div className="flex flex-wrap gap-2"><input className={`${field} max-w-sm`} type="email" placeholder="อีเมล Google ของช่างภาพ" value={email} onChange={e=>setEmail(e.target.value)}/><button className={btn} disabled={busy||!email} onClick={()=>void action('add-photographer',undefined,email)}>เพิ่มสิทธิ์</button></div>{emails.map(e=><div key={e} className="mt-2 flex items-center justify-between gap-2 text-sm"><span>{e}</span><button className={alt} disabled={busy} onClick={()=>void action('remove-photographer',undefined,e)}>ถอนสิทธิ์</button></div>)}</section>}
 <section className={panel}><div className="flex items-center justify-between gap-2"><h2 className="text-xl font-black text-[#102e70]">{admin?'จัดการภาพการแข่งขัน':'ภาพที่ฉันส่ง'}</h2><button className={alt} disabled={busy} onClick={()=>void loadManage()}>โหลดใหม่</button></div>{notice&&<p role="status" className="my-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{notice}</p>}<div className="mt-3 space-y-2">{managed.map(p=><article key={p.id} className="rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{galleryLabel(p.sport)} · {p.photo_date}</strong><p className="text-xs text-slate-600">{p.caption||'ไม่มีคำบรรยาย'} · {p.status==='pending'?'รอเผยแพร่':p.status==='published'?'เผยแพร่แล้ว':'ซ่อนแล้ว'}</p></div><div className="flex flex-wrap gap-2"><button className={alt} onClick={()=>void privatePreview(p)}>ดูภาพ</button>{admin&&p.status!=='published'&&<button className={btn} disabled={busy} onClick={()=>void action('publish',p.id)}>เผยแพร่</button>}{admin&&p.status!=='hidden'&&<button className={alt} disabled={busy} onClick={()=>void action('hide',p.id)}>ซ่อน</button>}{admin&&p.status==='hidden'&&<button className="rounded-xl bg-red-700 px-3 py-2 text-sm font-bold text-white" disabled={busy} onClick={()=>void action('delete',p.id)}>ลบภาพ</button>}</div></div></article>)}</div>{managedMore&&<button className={`${alt} mt-3`} onClick={()=>void loadManage(managed.length)}>แสดงเพิ่ม</button>}</section></>}
 {preview&&<div role="dialog" aria-modal="true" aria-label="แสดงภาพ" className="fixed inset-0 z-[999] flex flex-col items-center justify-center gap-3 bg-black/90 p-4 text-white" onClick={closePreview}><div className="flex w-full max-w-5xl items-center justify-end gap-3" onClick={e=>e.stopPropagation()}>{preview.download&&<a className={alt} href={preview.url} download="phulangka-games.webp">ดาวน์โหลด</a>}<button className={alt} onClick={closePreview}>✕ ปิด</button></div><img src={preview.url} alt={preview.caption} className="max-h-[75vh] max-w-full object-contain" onClick={e=>e.stopPropagation()}/><p className="text-center text-sm">{preview.caption}</p>{slide&&<button className={alt} onClick={e=>{e.stopPropagation();setSlide(false);}}>หยุดสไลด์</button>}</div>}
 </main>;
}
