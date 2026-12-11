import type { CertificateDocument } from './certificates';
export const fieldKeys = ['name','school','event','award','number','role'] as const;
export type FieldKey = typeof fieldKeys[number];
export type Field = { x:number; y:number; width:number; size:number; color:string; align:'left'|'center'|'right'; enabled:boolean };
export type Fields = Record<FieldKey,Field> & {layout_version?:string};
export type CertificateTemplate = {id:number; image_data:string; fields:Fields};
export type PrintPayload = {documents:CertificateDocument[]; templates:CertificateTemplate[]};
export const fieldLabels:Record<FieldKey,string>={name:'ชื่อ–นามสกุล',school:'โรงเรียน',event:'กีฬา / รุ่น / ประเภท',award:'รางวัล',number:'เลขที่เกียรติบัตร',role:'นักกีฬา / ครูผู้ควบคุม'};
export function defaultFields():Fields {
 const base:Field={x:10,y:50,width:80,size:18,color:'#172554',align:'center',enabled:true};
 return {name:{...base,y:43,size:28},school:{...base,y:53,enabled:false},award:{...base,y:59,size:22},event:{...base,y:66,size:18},number:{...base,x:72,y:6,width:24,size:12,align:'right'},role:{...base,y:73,enabled:false}};
}
export function validateFields(fields:Fields):boolean {
 return fieldKeys.every(k=>{const f=fields[k];return f && [f.x,f.y,f.width,f.size].every(Number.isFinite) && f.x>=0&&f.y>=0&&f.y<=100&&f.width>=5&&f.x+f.width<=100&&f.size>=8&&f.size<=60&&/^#[0-9a-f]{6}$/i.test(f.color)&&['left','center','right'].includes(f.align)&&typeof f.enabled==='boolean'&&(!['name','award','event','number'].includes(k)||f.enabled);});
}
export function validPayload(payload:PrintPayload,ids:number[]):boolean {
 return Array.isArray(payload?.documents)&&Array.isArray(payload?.templates)&&payload.documents.length===ids.length&&new Set(ids).size===ids.length&&payload.documents.every(d=>ids.includes(d.id)&&/^\d+\/2569$/.test(d.official_number||'')&&payload.templates.some(t=>t.id===d.template_id&&!!t.image_data&&validateFields(t.fields)));
}
export function rangeCount(first:number,last:number):number {
 return Number.isSafeInteger(first)&&Number.isSafeInteger(last)&&first>=1&&last>=first&&last<=999999999&&last-first<100000?last-first+1:0;
}
export async function readTemplateImage(file:File):Promise<string> {
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2*1024*1024||!file.size)throw new Error('ใช้ PNG, JPG หรือ WebP ขนาดไม่เกิน 2 MB');
 const src=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(new Error('อ่านไฟล์ไม่สำเร็จ'));r.onload=()=>resolve(String(r.result));r.readAsDataURL(file);});
 const img=new Image();img.src=src;await img.decode();
 if(Math.abs(img.naturalWidth/img.naturalHeight-297/210)>0.025)throw new Error('แม่แบบต้องเป็น A4 แนวนอน สัดส่วน 297:210');
 return src;
}
export async function waitForPrintAssets(payload:PrintPayload):Promise<void> {
 await Promise.all(payload.templates.map(async t=>{const img=new Image();img.src=t.image_data;await img.decode();}));
 await document.fonts.ready;
}
// Wait for React commit and the browser's actual image decode, not a fixed timeout.
export async function printRenderedCertificates(expected:number):Promise<void> {
 for(let i=0;i<90;i++) {
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  const sheets=Array.from(document.querySelectorAll('.cert-v33-print-pages .official-cert-sheet'));
  if(sheets.length!==expected||sheets.some(s=>s.querySelector('[data-fixed-ready="false"]')))continue;
  const imgs=sheets.flatMap(s=>Array.from(s.querySelectorAll('img')));
  if(imgs.length!==expected)throw new Error('แม่แบบไม่ครบ');
  await Promise.all(imgs.map(img=>img.decode()));
  await document.fonts.ready;
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  window.print();return;
 }
 throw new Error('ยังเตรียมหน้าพิมพ์ไม่สำเร็จ กรุณาลองใหม่');
}
