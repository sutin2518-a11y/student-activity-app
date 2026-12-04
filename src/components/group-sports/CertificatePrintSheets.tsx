"use client";
import {useRef} from 'react';
import type { CertificateDocument } from '@/lib/group-sports/certificates';
import { certificateAward } from '@/lib/group-sports/certificates';
import { fieldKeys, type FieldKey, type CertificateTemplate } from '@/lib/group-sports/official-certificates';
import './certificate-print.css';

export function OfficialCertificateCanvas({doc,template,onMove}:{doc:CertificateDocument;template:CertificateTemplate;onMove?:(k:FieldKey,x:number,y:number)=>void}) {
 const drag=useRef<{key:FieldKey;dx:number;dy:number}|null>(null);
 const text={name:doc.recipient_name,school:doc.school_name,event:doc.event_name,award:certificateAward(doc.rank,doc.kind),number:doc.official_number||'',role:doc.recipient_type==='coach'?'ครูผู้ควบคุมทีม':'นักกีฬา'};
 return <div className="official-cert-canvas">
  {/* Exact uploaded background, no generated seal/signature. */}
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img className="official-cert-bg" src={template.image_data} alt="แม่แบบเกียรติบัตร"/>
  {fieldKeys.map(k=>{const f=template.fields[k];return f.enabled&&<div key={k} className="official-cert-field" onPointerDown={onMove?e=>{const rect=e.currentTarget.parentElement!.getBoundingClientRect();drag.current={key:k,dx:(e.clientX-rect.left)/rect.width*100-f.x,dy:(e.clientY-rect.top)/rect.height*100-f.y};e.currentTarget.setPointerCapture(e.pointerId);}:undefined} onPointerMove={onMove?e=>{if(drag.current?.key!==k)return;const rect=e.currentTarget.parentElement!.getBoundingClientRect();onMove(k,Math.round(Math.max(0,Math.min(100-f.width,(e.clientX-rect.left)/rect.width*100-drag.current.dx))*10)/10,Math.round(Math.max(0,Math.min(99,(e.clientY-rect.top)/rect.height*100-drag.current.dy))*10)/10);}:undefined} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} style={{left:`${f.x}%`,top:`${f.y}%`,width:`${f.width}%`,fontSize:`${f.size/8.4189}cqw`,color:f.color,textAlign:f.align,cursor:onMove?'move':undefined,touchAction:onMove?'none':undefined,fontWeight:k==='name'||k==='award'?700:400}}>{text[k]}</div>;})}
 </div>;
}
export default function CertificatePrintSheets({documents,templates}:{documents:CertificateDocument[];templates:CertificateTemplate[]}) {
 // Fail closed: there is deliberately no PG69 fallback or generated background.
 if(documents.some(d=>!d.official_number||!templates.some(t=>t.id===d.template_id)))return null;
 return <div className="cert-v33-print-pages" aria-label="ต้นฉบับเกียรติบัตรสำหรับพิมพ์">
  {documents.map(doc=><section key={doc.id} className="cert-v33-sheet official-cert-sheet"><OfficialCertificateCanvas doc={doc} template={templates.find(t=>t.id===doc.template_id)!}/></section>)}
 </div>;
}
