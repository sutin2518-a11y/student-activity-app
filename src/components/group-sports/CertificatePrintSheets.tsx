"use client";
import {Sarabun} from 'next/font/google';
import {useEffect,useMemo,useRef,useState} from 'react';
import type { CertificateDocument } from '@/lib/group-sports/certificates';
import { certificateAward } from '@/lib/group-sports/certificates';
import { fieldKeys, type FieldKey, type CertificateTemplate } from '@/lib/group-sports/official-certificates';
import './certificate-print.css';
import {fixedLines,fitFixedLine,isFixedFields,FIXED_LAYOUT,V3_FIXED_LAYOUT,PREVIOUS_FIXED_LAYOUT,FIXED_FONT,PAGE_W,PAGE_H} from '@/lib/group-sports/fixed-certificate-2569';

// Next self-hosts this Google font at build time; no external font request when printing.
const certificateSarabun=Sarabun({weight:['400','700'],style:'italic',subsets:['thai','latin'],display:'swap',preload:false,adjustFontFallback:false});

function FixedCertificateCanvas({doc,template}:{doc:CertificateDocument;template:CertificateTemplate}) {
 const version=template.fields.layout_version;
 const newFont=version===FIXED_LAYOUT||version===V3_FIXED_LAYOUT;
 const fontFamily=newFont?certificateSarabun.style.fontFamily:FIXED_FONT;
 const fontStyle=newFont?'italic' as const:'normal' as const;
 const [fontError,setFontError]=useState(false);
 const lines=useMemo(()=>fixedLines(doc,version),[doc,version]);
 const [fitted,setFitted]=useState<{lines:typeof lines;sizes:number[]}|null>(null);
 useEffect(()=>{let active=true;setFontError(false);void(async()=>{
  if(newFont){
   const loaded=await Promise.all([400,700].map(weight=>document.fonts.load(`italic ${weight} 32px ${fontFamily}`,'ก เกียรติบัตร 8261/2569 ABC')));
   if(loaded.some(faces=>faces.length===0||faces.some(face=>face.status!=='loaded')))throw new Error('โหลดฟอนต์เกียรติบัตรไม่สำเร็จ');
  }
  await document.fonts.ready;
  const ctx=document.createElement('canvas').getContext('2d');
  if(!ctx)throw new Error('ไม่สามารถวัดขนาดตัวอักษร');
  if(active)setFitted({lines,sizes:lines.map(l=>fitFixedLine(ctx,l,fontFamily,fontStyle))});
 })().catch(()=>{if(active)setFontError(true);});return()=>{active=false;};},[lines,newFont,fontFamily,fontStyle]);
 const ready=fitted?.lines===lines&&!fontError;
 return <div className="official-cert-canvas" data-certificate-layout={version} data-fixed-ready={ready?'true':'false'}>
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img className="official-cert-bg" src={template.image_data} alt="แม่แบบเกียรติบัตร"/>
  <svg className="official-cert-fixed-overlay" viewBox={`0 0 ${PAGE_W} ${PAGE_H}`} xmlns="http://www.w3.org/2000/svg" aria-label="รายละเอียดเกียรติบัตร">
   {ready&&lines.map((l,i)=><text key={l.key} x={l.x} y={l.y} textAnchor={l.anchor} fontFamily={fontFamily} fontStyle={fontStyle} fontWeight={l.weight} fontSize={fitted!.sizes[i]} style={version!==PREVIOUS_FIXED_LAYOUT?{fontSize:`${fitted!.sizes[i]}px`,fontWeight:l.weight,fontFamily,fontStyle}:undefined} fill="#111111">{l.text}</text>)}
  </svg>
  {fontError&&<p role="alert" style={{position:"absolute",top:"30%",left:"20%",right:"20%",textAlign:"center",color:"#b91c1c",zIndex:2}}>โหลดฟอนต์เกียรติบัตรไม่สำเร็จ กรุณาโหลดหน้าใหม่</p>}
 </div>;
}


export function OfficialCertificateCanvas({doc,template,onMove}:{doc:CertificateDocument;template:CertificateTemplate;onMove?:(k:FieldKey,x:number,y:number)=>void}) {
 if(isFixedFields(template.fields))return <FixedCertificateCanvas doc={doc} template={template}/>;
 return <LegacyCertificateCanvas doc={doc} template={template} onMove={onMove}/>;
}
function LegacyCertificateCanvas({doc,template,onMove}:{doc:CertificateDocument;template:CertificateTemplate;onMove?:(k:FieldKey,x:number,y:number)=>void}) {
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
