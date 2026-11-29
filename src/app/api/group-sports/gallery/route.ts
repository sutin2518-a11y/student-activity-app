import {NextRequest,NextResponse} from 'next/server';
import {galleryDb,galleryAccess,normalizeImage,uploadDrive,trashDrive} from '@/lib/group-sports/gallery-server';
import {isGallerySport,validGalleryDay} from '@/lib/group-sports/gallery-shared';
const fields='id,sport,photo_date,caption,status,created_at,published_at';
const reply=(body:object,status=200,publicCache=false)=>NextResponse.json(body,{status,headers:{'Cache-Control':publicCache?'public, max-age=0, s-maxage=30':'no-store'}});
const fail=(e:unknown)=>{console.error('gallery operation:',e instanceof Error?e.message:'database or request failure');return reply({error:'ดำเนินการไม่สำเร็จ กรุณาตรวจสอบการตั้งค่าคลังภาพหรือลองใหม่'},503);};
export async function GET(req:NextRequest){try{
 const p=req.nextUrl.searchParams,mode=p.get('mode')||'public',db=galleryDb();
 if(mode!=='public'){
  const access=await galleryAccess(req,db);if(!access)return reply({error:'ไม่มีสิทธิ์เข้าถึงคลังภาพ'},403);
  if(mode==='access')return reply({admin:access.admin,allowed:true});
  if(mode==='photographers'){if(!access.admin)return reply({error:'ไม่มีสิทธิ์'},403);const r=await db.from('sports_gallery_photographers').select('email').order('email');if(r.error)throw r.error;return reply({emails:(r.data||[]).map(x=>x.email)});}
  if(mode!=='manage')return reply({error:'ไม่พบเมนู'},400);
  const offset=Number(p.get('offset')||0);if(!Number.isInteger(offset)||offset<0||offset>100000)return reply({error:'offset ไม่ถูกต้อง'},400);
  let q=db.from('sports_gallery_photos').select(fields).neq('status','deleted').order('created_at',{ascending:false}).order('id').range(offset,offset+24);
  if(!access.admin)q=q.eq('uploader_id',access.id);const r=await q;if(r.error)throw r.error;return reply({photos:(r.data||[]).slice(0,24),more:(r.data||[]).length>24,admin:access.admin});
 }
 const sport=p.get('sport'),date=p.get('date'),offset=Number(p.get('offset')||0),limit=Number(p.get('limit')||24);
 if((sport&&!isGallerySport(sport))||(date&&!validGalleryDay(date))||!Number.isInteger(offset)||offset<0||offset>100000||![6,24].includes(limit))return reply({error:'ตัวกรองไม่ถูกต้อง'},400);
 let q=db.from('sports_gallery_photos').select('id,sport,photo_date,caption,published_at').eq('status','published').order('published_at',{ascending:false}).order('id').range(offset,offset+limit);
 if(sport)q=q.eq('sport',sport);if(date)q=q.eq('photo_date',date);const r=await q;if(r.error)throw r.error;return reply({photos:(r.data||[]).slice(0,limit),more:(r.data||[]).length>limit},200,true);
}catch(e){return fail(e);}}
export async function POST(req:NextRequest){try{
 const db=galleryDb(),access=await galleryAccess(req,db);if(!access)return reply({error:'ไม่มีสิทธิ์ส่งภาพ'},403);
 const len=Number(req.headers.get('content-length'));if(len>1800000)return reply({error:'ไฟล์ใหญ่เกินกำหนด'},413);
 const form=await req.formData(),file=form.get('file'),sport=form.get('sport'),date=form.get('date'),caption=form.get('caption')||'';
 if(!(file instanceof File)||!isGallerySport(sport)||!validGalleryDay(date)||typeof caption!=='string'||caption.length>250||form.get('consent')!=='yes')return reply({error:'กรุณาตรวจข้อมูลและยืนยันสิทธิ์เผยแพร่ภาพ'},400);
 let bytes:Buffer;try{bytes=await normalizeImage(file);}catch{return reply({error:'ไฟล์ภาพไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด'},400);}
 let id:string;try{id=await uploadDrive(sport,date,bytes);}catch(e){
  const msg=e instanceof Error?e.message:'';const known=/^Gallery Apps Script (UNAUTHORIZED|EXPIRED|REPLAY|INVALID_REQUEST|INVALID_IMAGE|DRIVE_OPERATION_FAILED|UNKNOWN_ACTION|POST_REQUIRED|HTTP [1-5][0-9]{2})$/.test(msg)?msg.replace('Gallery Apps Script ',''):(msg==='Gallery Apps Script not configured'||msg==='Invalid Apps Script URL')?'CONFIG':e instanceof Error&&(e.name==='TimeoutError'||e.name==='AbortError')?'TIMEOUT':'CONNECTION';
  console.error('gallery upload: Drive',known);return reply({error:`ส่งภาพเข้า Google Drive ไม่สำเร็จ [${known}]`},503);
 }
 const r=await db.from('sports_gallery_photos').insert({drive_id:id,sport,photo_date:date,caption:caption.trim(),bytes:bytes.length,uploader_id:access.id,status:'published',published_at:new Date().toISOString()}).select(fields).single();
 if(r.error){const code=typeof r.error.code==='string'&&/^[A-Z0-9]{5,10}$/.test(r.error.code)?r.error.code:'DB_ERROR';console.error('gallery metadata insert:',code);try{await trashDrive(id);}catch{console.error('Gallery orphan file:',id);}return reply({error:`บันทึกข้อมูลภาพลง Supabase ไม่สำเร็จ [${code}]`},503);}
 return reply({photo:r.data},201);
}catch(e){return fail(e);}}
export async function PATCH(req:NextRequest){try{
 const db=galleryDb(),access=await galleryAccess(req,db);if(!access?.admin)return reply({error:'เฉพาะผู้ดูแลระบบ'},403);
 const b=await req.json();if(b.action==='add-photographer'||b.action==='remove-photographer'){
  const email=typeof b.email==='string'?b.email.trim().toLowerCase():'';if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return reply({error:'อีเมลไม่ถูกต้อง'},400);
  const r=b.action==='add-photographer'?await db.from('sports_gallery_photographers').upsert({email}):await db.from('sports_gallery_photographers').delete().eq('email',email);if(r.error)throw r.error;return reply({ok:true});}
 if(typeof b.id!=='string'||!['publish','hide','delete'].includes(b.action))return reply({error:'คำสั่งไม่ถูกต้อง'},400);
 const r=await db.from('sports_gallery_photos').select('id,drive_id,status').eq('id',b.id).maybeSingle();if(r.error)throw r.error;if(!r.data||r.data.status==='deleted')return reply({error:'ไม่พบภาพ'},404);
 if(b.action==='delete'){
  // Only a previously hidden image can be trashed. Mark deleted first so a concurrent publish cannot expose it.
  if(r.data.status!=='hidden')return reply({error:'ต้องซ่อนภาพก่อนลบ'},409);
  const mark=await db.from('sports_gallery_photos').update({status:'deleted'}).eq('id',b.id).eq('status','hidden').select('id').maybeSingle();if(mark.error)throw mark.error;if(!mark.data)return reply({error:'สถานะเปลี่ยน กรุณาโหลดใหม่'},409);
  try{await trashDrive(r.data.drive_id);}catch(e){await db.from('sports_gallery_photos').update({status:'hidden'}).eq('id',b.id).eq('status','deleted');throw e;}
 }else{
  const target=b.action==='publish'?'published':'hidden';const change=await db.from('sports_gallery_photos').update({status:target,...(target==='published'?{published_at:new Date().toISOString()}: {})}).eq('id',b.id).eq('status',r.data.status).select('id').maybeSingle();if(change.error)throw change.error;if(!change.data)return reply({error:'สถานะเปลี่ยน กรุณาโหลดใหม่'},409);
 }
 return reply({ok:true});
}catch(e){return fail(e);}}
