import {NextRequest, NextResponse} from 'next/server';
import * as XLSX from 'xlsx';
import {openingStatusLabel} from '@/lib/group-sports/opening-status';
import {makeWordZip,safeDocName} from '@/lib/group-sports/opening-export';
import {OPENING_BUCKET,openingAccess,openingRoster,userScopedClient,wordDocument} from '@/lib/group-sports/opening-server';
import {messageOf,readBearer,validUUID} from '@/lib/group-sports/school-auth-server';

const MAX_ZIP_FILES=6;
const HEADERS={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};
const json=(data:object,status=200)=>NextResponse.json(data,{status,headers:HEADERS});
function attachment(name:string,mime:string,body:Uint8Array) {
 return new NextResponse(new Uint8Array(body),{headers:{...HEADERS,
  'Content-Type':mime,
  'Content-Disposition':`attachment; filename="opening-files"; filename*=UTF-8''${encodeURIComponent(name)}`,
 }});
}
function readyWord(r:{has_word:boolean;status:string}) {
 return r.has_word&&(r.status==='submitted'||r.status==='accepted');
}
function bangkok(t:string|null) {
 return t?new Date(t).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}):'';
}
export async function GET(request:NextRequest) {
 try {
  const access=await openingAccess(request);
  if(!access)return json({error:'บัญชีนี้ไม่มีสิทธิ์จัดการพิธีเปิด'},403);
  const {admin,competitionId,principal}=access;
  const url=new URL(request.url);
  const format=url.searchParams.get('format');
  // A single Word download needs only the scoped document, not the full roster.
  if(format==='word') {
   const schoolId=url.searchParams.get('school');
   if(!validUUID(schoolId))return json({error:'รหัสโรงเรียนไม่ถูกต้อง'},400);
   const item=await wordDocument(access,schoolId);
   if(!item)return json({error:'ยังไม่มีไฟล์ Word ของโรงเรียนนี้'},404);
   const result=await admin.storage.from(OPENING_BUCKET).download(item.path);
   if(result.error||!result.data)throw result.error||new Error('ไม่พบไฟล์ใน Storage');
   const bytes=new Uint8Array(await result.data.arrayBuffer());
   return attachment(safeDocName(item.name.replace(/\.docx$/i,''))+'.docx',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document',bytes);
  }
  const rows=await openingRoster(admin,competitionId);
  if(!format||format==='status') {
   let managers:{email:string;is_active:boolean}[]=[];
   if(principal) {
    const result=await admin.from('sports_opening_managers').select('email,is_active')
      .eq('competition_id',competitionId).order('email');
    if(result.error)throw result.error;
    managers=result.data||[];
   }
   return json({principal,rows,managers,zip_batches:Math.ceil(rows.filter(readyWord).length/MAX_ZIP_FILES)});
  }
  if(format==='xlsx') {
   const sheet=XLSX.utils.json_to_sheet(rows.map((r,i)=>({
    'ลำดับ':i+1,'โรงเรียน':r.school_name,'สถานะ':openingStatusLabel(r.status,r.revision),
    'ส่งล่าสุด':bangkok(r.submitted_at),'ชื่อไฟล์ Word':r.word_name||'',
    'ครั้งที่ส่ง':r.revision??'', 'หมายเหตุผู้ตรวจ':r.status==='returned'?(r.review_note||''):'',
   })));
   sheet['!cols']=[{wch:7},{wch:45},{wch:19},{wch:23},{wch:46},{wch:13},{wch:45}];
   const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'สถานะพิธีเปิด');
   const bytes=XLSX.write(book,{type:'buffer',bookType:'xlsx'}) as Uint8Array;
   return attachment('รายงานการส่งข้อมูลพิธีเปิด-2569.xlsx',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',bytes);
  }
  if(format==='zip') {
   const b=url.searchParams.get('batch')||'0';
   if(!/^\d{1,3}$/.test(b))return json({error:'เลขชุด ZIP ไม่ถูกต้อง'},400);
   const batch=Number(b);
   const eligible=rows.filter(readyWord);
   if(batch>=Math.ceil(eligible.length/MAX_ZIP_FILES))return json({error:'ไม่พบเอกสารในชุดนี้'},404);
   const selected=eligible.slice(batch*MAX_ZIP_FILES,(batch+1)*MAX_ZIP_FILES);
   const docs:{name:string;bytes:Uint8Array}[]=[];
   for(let i=0;i<selected.length;i++){
    const row=selected[i];
    const item=await wordDocument(access,row.school_id);
    if(!item)throw new Error(`ไฟล์ Word ของ ${row.school_name} ไม่มีข้อมูลที่ถูกต้อง`);
    const dl=await admin.storage.from(OPENING_BUCKET).download(item.path);
    if(dl.error||!dl.data)throw new Error(`ไม่สามารถอ่าน Word ของ ${row.school_name}`);
    docs.push({name:`${String(batch*MAX_ZIP_FILES+i+1).padStart(2,'0')}_${safeDocName(row.school_name)}.docx`,
      bytes:new Uint8Array(await dl.data.arrayBuffer())});
   }
   return attachment(`ไฟล์ Word พิธีเปิด 2569 ชุดที่ ${batch+1}.zip`,'application/zip',makeWordZip(docs));
  }
  return json({error:'คำขอไม่ถูกต้อง'},400);
 } catch(e) {
  console.error('[opening-management] GET failed',messageOf(e));
  return json({error:'ดำเนินการไม่สำเร็จ กรุณาตรวจสอบสิทธิ์และข้อมูลระบบ'},503);
 }
}
export async function POST(request:NextRequest) {
 try {
  const access=await openingAccess(request);
  if(!access||!access.principal)return json({error:'เฉพาะแม่แอดมินเท่านั้นที่มอบหมายผู้ดูแลได้'},403);
  const body:unknown=await request.json();
  if(!body||typeof body!=='object')return json({error:'ข้อมูลไม่ถูกต้อง'},400);
  const data=body as {email?:unknown;active?:unknown};
  const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
  if(!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(email)||email.length>254||typeof data.active!=='boolean'){
    return json({error:'กรุณากรอกอีเมลและสถานะให้ถูกต้อง'},400);
  }
  const jwt=readBearer(request)!;
  const result=await userScopedClient(jwt).rpc('sports_opening_set_manager',{
   p_comp:access.competitionId,p_email:email,p_active:data.active,
  });
  if(result.error)return json({error:result.error.message},400);
  return json({ok:true,manager:result.data});
 }catch(e){return json({error:messageOf(e)},503);}
}
export async function PATCH(request:NextRequest) {
 try {
  const access=await openingAccess(request);
  if(!access)return json({error:'ไม่มีสิทธิ์ตรวจเอกสารพิธีเปิด'},403);
  const body:unknown=await request.json();
  if(!body||typeof body!=='object')return json({error:'ข้อมูลไม่ถูกต้อง'},400);
  const data=body as {school_id?:unknown;revision?:unknown;status?:unknown;note?:unknown;action?:unknown};
  if(!validUUID(data.school_id)||!Number.isSafeInteger(data.revision)||Number(data.revision)<0||
    data.status!=='returned'){return json({error:'ข้อมูลการตรวจรับไม่ถูกต้อง'},400);}
  if(data.action!==undefined&&data.action!=='reopen')return json({error:'คำสั่งไม่ถูกต้อง'},400);
  const reopen=data.action==='reopen';
  if(reopen&&!access.principal)return json({error:'เฉพาะแม่แอดมินเท่านั้นที่ยกเลิกการส่งได้'},403);
  const note=typeof data.note==='string'?data.note.trim():'';
  if(note.length>2000||!note)return json({error:'กรุณาระบุเหตุผลส่งคืน (ไม่เกิน 2000 ตัวอักษร)'},400);
  const result=await userScopedClient(readBearer(request)!).rpc(reopen?'sports_opening_reopen_submission_v1':'sports_opening_return_document_v1',{
    p_comp:access.competitionId,p_school:data.school_id,p_revision:data.revision,
    p_note:note,
  });
  if(result.error)return json({error:result.error.message},409);
  return json({ok:true,result:result.data});
 }catch(e){return json({error:messageOf(e)},503);}
}
