'use client';
import {Sarabun} from 'next/font/google';
import {useEffect,useMemo,useState} from 'react';
import type {CertificateDocument} from '@/lib/group-sports/certificates';
import type {CertificateTemplate} from '@/lib/group-sports/official-certificates';
import {fixedLines,fitFixedLine,FIXED_LAYOUT,PAGE_W,PAGE_H} from '@/lib/group-sports/fixed-certificate-2569';
import './certificate-print.css';

export type PersonnelCategory='organizer'|'judge'|'helper'|'parade';
export type PersonnelCertificate={id:number;personnel_id:number;category:PersonnelCategory;full_name:string;organization:string;sport:string;duty:string;official_number:string;template_id:number;allocated_at:string;revoked_at:string|null;revocation_reason?:string|null};
export type PersonnelPrintPayload={documents:PersonnelCertificate[];templates:CertificateTemplate[]};
const categoryText:Record<PersonnelCategory,string>={organizer:'เป็นกรรมการจัดการแข่งขัน',judge:'เป็นกรรมการตัดสินการแข่งขัน',helper:'เป็นผู้ปฏิบัติหน้าที่ช่วยงาน',parade:'เป็นผู้ปฏิบัติหน้าที่ในขบวนพาเหรด'};
const font=Sarabun({weight:['400','700'],style:'italic',subsets:['thai','latin'],display:'swap',preload:false,adjustFontFallback:false});

export function PersonnelCanvas({doc,template}:{doc:PersonnelCertificate;template:CertificateTemplate}){
 // Render-only adapter for the existing A4 coordinate system. No fake athlete record is persisted.
 const lines=useMemo(()=>{
  const adapter:CertificateDocument={id:doc.id,token:'',recipient_name:doc.full_name,recipient_type:'athlete',school_name:doc.organization,event_name:[doc.sport,doc.duty].filter(Boolean).join(' · '),competition_name:'ภูลังกาเกมส์',certificate_title:'เกียรติบัตร',kind:'participation',rank:null,signer_name:'',signer_position:'',issued_at:doc.allocated_at,official_number:doc.official_number,template_id:doc.template_id};
  return fixedLines(adapter,FIXED_LAYOUT).map(l=>l.key==='award'?{...l,text:categoryText[doc.category]}:l);
 },[doc]);
 const [fitted,setFitted]=useState<{lines:typeof lines;sizes:number[]}|null>(null),[fontError,setFontError]=useState(false);
 useEffect(()=>{let active=true;setFontError(false);void(async()=>{
  const loaded=await Promise.all([400,700].map(w=>document.fonts.load(`italic ${w} 32px ${font.style.fontFamily}`,'ก เกียรติบัตร 8261/2569 ABC')));
  if(loaded.some(faces=>!faces.length||faces.some(face=>face.status!=='loaded')))throw new Error('โหลดฟอนต์ไม่สำเร็จ');
  await document.fonts.ready;
  const ctx=document.createElement('canvas').getContext('2d');if(!ctx)throw new Error('วัดข้อความไม่ได้');
  if(active)setFitted({lines,sizes:lines.map(l=>fitFixedLine(ctx,l,font.style.fontFamily,'italic'))});
 })().catch(()=>{if(active)setFontError(true);});return()=>{active=false;};},[lines]);
 const ready=fitted?.lines===lines&&!fontError;
 return <div className="official-cert-canvas" data-fixed-ready={ready?'true':'false'}>
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img className="official-cert-bg" src={template.image_data} alt="แม่แบบเกียรติบัตรฉบับจริง"/>
  <svg className="official-cert-fixed-overlay" viewBox={`0 0 ${PAGE_W} ${PAGE_H}`} xmlns="http://www.w3.org/2000/svg" aria-label="รายละเอียดเกียรติบัตรผู้ปฏิบัติหน้าที่">
   {ready&&lines.map((l,i)=><text key={l.key} x={l.x} y={l.y} textAnchor={l.anchor} fill="#111111" fontFamily={font.style.fontFamily} fontStyle="italic" fontWeight={l.weight} fontSize={fitted!.sizes[i]} style={{fontFamily:font.style.fontFamily,fontStyle:'italic',fontWeight:l.weight,fontSize:`${fitted!.sizes[i]}px`}}>{l.text}</text>)}
  </svg>
  {fontError&&<p role="alert">โหลดฟอนต์ไม่สำเร็จ กรุณาโหลดหน้าใหม่</p>}
 </div>;
}
export default function PersonnelCertificatePrintSheets({payload}:{payload:PersonnelPrintPayload}){
 const valid=payload.documents.length>0&&payload.documents.every(d=>!d.revoked_at&&/^\d+\/2569$/.test(d.official_number)&&payload.templates.some(t=>t.id===d.template_id&&t.fields.layout_version===FIXED_LAYOUT&&!!t.image_data));
 if(!valid)return null;
 return <div className="cert-v33-print-pages" aria-label="เกียรติบัตรผู้ปฏิบัติหน้าที่">{payload.documents.map(d=><section key={d.id} data-personnel-certificate-id={d.id} className="cert-v33-sheet official-cert-sheet"><PersonnelCanvas doc={d} template={payload.templates.find(t=>t.id===d.template_id)!}/></section>)}</div>;
}
