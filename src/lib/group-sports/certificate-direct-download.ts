// Browser-only export. No writes, new numbers, or external services.
import {PAGE_W,PAGE_H} from './fixed-certificate-2569';
export type JpegPage={bytes:Uint8Array;width:number;height:number};
const encoder=new TextEncoder();
const ascii=(s:string)=>encoder.encode(s);
// Each array owns its buffer; avoids BlobPart issues with newer TypeScript.
function buffer(b:Uint8Array):ArrayBuffer{const a=new Uint8Array(b.byteLength);a.set(b);return a.buffer;}
export function certificatePdf(pages:JpegPage[]):Blob{
 if(!pages.length)throw new Error('ไม่มีหน้าสำหรับดาวน์โหลด');
 const parts:ArrayBuffer[]=[];let offset=0;const offsets=[0];
 const add=(b:Uint8Array)=>{parts.push(buffer(b));offset+=b.length;};
 const str=(s:string)=>add(ascii(s));
 const obj=(id:number)=>{offsets[id]=offset;str(`${id} 0 obj\n`);};
 const end=()=>str('\nendobj\n');
 const W=841.89,H=595.28;
 str('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));
 obj(1);str('<< /Type /Catalog /Pages 2 0 R >>');end();
 obj(2);str(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);end();
 pages.forEach((p,i)=>{const n=3+i*3;
  obj(n);str(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);end();
  obj(n+1);str(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);add(p.bytes);str('\nendstream');end();
  const cmd=ascii(`q\n${W} 0 0 ${H} 0 0 cm\n/Im0 Do\nQ\n`);
  obj(n+2);str(`<< /Length ${cmd.length} >>\nstream\n`);add(cmd);str('endstream');end();
 });
 const xref=offset;str(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);for(let i=1;i<offsets.length;i++)str(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);
 str(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
 return new Blob(parts,{type:'application/pdf'});
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(b:Uint8Array){let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export function certificateZip(files:{name:string;bytes:Uint8Array}[]):Blob{
 if(!files.length||files.length>65535)throw new Error('จำนวนไฟล์ไม่ถูกต้อง');
 const chunks:ArrayBuffer[]=[],directory:ArrayBuffer[]=[];let pos=0,dirSize=0;const names=new Set<string>();
 for(const f of files){if(names.has(f.name))throw new Error('ชื่อไฟล์ซ้ำ');names.add(f.name);const name=ascii(f.name),size=f.bytes.length,crc=crc32(f.bytes);if(name.length>65535||pos+size+name.length+30>0xffffffff)throw new Error('ไฟล์ใหญ่เกินขนาด ZIP');
  const l=new ArrayBuffer(30),a=new DataView(l);a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,0x800,true);a.setUint16(12,33,true);a.setUint32(14,crc,true);a.setUint32(18,size,true);a.setUint32(22,size,true);a.setUint16(26,name.length,true);
  const c=new ArrayBuffer(46),d=new DataView(c);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(42,pos,true);
  chunks.push(l,buffer(name),buffer(f.bytes));directory.push(c,buffer(name));pos+=30+name.length+size;dirSize+=46+name.length;
 }
 if(pos+dirSize+22>0xffffffff)throw new Error('ไฟล์ใหญ่เกินขนาด ZIP');
 const e=new ArrayBuffer(22),d=new DataView(e);d.setUint32(0,0x06054b50,true);d.setUint16(8,files.length,true);d.setUint16(10,files.length,true);d.setUint32(12,dirSize,true);d.setUint32(16,pos,true);
 return new Blob([...chunks,...directory,e],{type:'application/zip'});
}
export function certificateFilename(name:string,event:string,no:string){
 const clean=(s:string)=>s.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/\s+/g,' ').trim().replace(/[. ]+$/g,'');
 let stem='';for(const ch of clean(`${name}_${event}`)){if(ascii(stem+ch).length>210)break;stem+=ch;}return `${stem||'เกียรติบัตร'}_${clean(no)}.pdf`;
}
// Render the same measured SVG text already displayed by the print components.
// Legacy templates use CSS fields and deliberately retain browser printing only.
export async function rasterCertificate(sheet:Element):Promise<JpegPage>{
 const root=sheet.querySelector('.official-cert-canvas');const svg=root?.querySelector('svg.official-cert-fixed-overlay');const img=root?.querySelector<HTMLImageElement>('img.official-cert-bg');
 if(!root||!svg||!img||root.getAttribute('data-fixed-ready')!=='true')throw new Error('แม่แบบนี้ยังไม่รองรับดาวน์โหลดโดยตรง กรุณาใช้ปุ่มพิมพ์');
 await img.decode();await document.fonts.ready;
 const c=document.createElement('canvas');c.width=Math.round(PAGE_W*2);c.height=Math.round(PAGE_H*2);
 try{const ctx=c.getContext('2d',{alpha:false});if(!ctx)throw new Error('ไม่สามารถสร้าง PDF');ctx.scale(c.width/PAGE_W,c.height/PAGE_H);ctx.fillStyle='#fff';ctx.fillRect(0,0,PAGE_W,PAGE_H);ctx.drawImage(img,0,0,PAGE_W,PAGE_H);
 const texts=Array.from(svg.querySelectorAll('text'));if(!texts.length)throw new Error('ข้อความเกียรติบัตรไม่ครบ');
 for(const t of texts){const text=t.textContent||'';const size=Number(t.getAttribute('font-size')),x=Number(t.getAttribute('x')),y=Number(t.getAttribute('y'));const family=t.getAttribute('font-family'),weight=t.getAttribute('font-weight')||'400',style=t.getAttribute('font-style')||'normal';
  if(!family||!Number.isFinite(size)||size<=0||!Number.isFinite(x)||!Number.isFinite(y))throw new Error('ข้อมูลตัวอักษรไม่ครบ');
  ctx.font=`${style} ${weight} ${size}px ${family}`;ctx.textAlign=t.getAttribute('text-anchor')==='end'?'right':'center';ctx.textBaseline='alphabetic';ctx.fillStyle=t.getAttribute('fill')||'#111111';ctx.fillText(text,x,y);
 }
 const blob=await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('สร้างภาพ PDF ไม่สำเร็จ')),'image/jpeg',0.95));return {bytes:new Uint8Array(await blob.arrayBuffer()),width:c.width,height:c.height};
 }finally{c.width=1;c.height=1;}
}
export function saveCertificateFile(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);}

// Streaming whole-selection export: retain offsets/ZIP directory only, not all images.
export type CertificateSink={write:(data:Blob|ArrayBuffer)=>Promise<void>;close:()=>Promise<void>;abort:()=>Promise<void>};
type SavePicker=(options:{suggestedName:string;types:{description:string;accept:Record<string,string[]>}[]})=>Promise<{createWritable:()=>Promise<CertificateSink>}>;
export function supportsCertificateStreaming(){return typeof window!=='undefined'&&typeof (window as unknown as {showSaveFilePicker?:SavePicker}).showSaveFilePicker==='function';}
export async function openCertificateSink(name:string,mode:'pdf'|'zip'):Promise<CertificateSink>{
 const picker=(window as unknown as {showSaveFilePicker?:SavePicker}).showSaveFilePicker;
 if(!picker)throw new Error('เบราว์เซอร์นี้ไม่รองรับการบันทึกไฟล์ขนาดใหญ่ กรุณาใช้ Chrome/Edge หรือดาวน์โหลดทีละชุด');
 const handle=await picker.call(window,{suggestedName:name,types:[{description:mode==='pdf'?'PDF':'ZIP',accept:mode==='pdf'?{'application/pdf':['.pdf']}:{'application/zip':['.zip']}}]});
 return handle.createWritable();
}
export function streamCertificatePdf(sink:CertificateSink,count:number){
 if(!Number.isSafeInteger(count)||count<1)throw new Error('จำนวนหน้าไม่ถูกต้อง');
 const W=841.89,H=595.28,offsets=[0];let offset=0,index=0,started=false,finished=false;
 async function write(b:Uint8Array){await sink.write(buffer(b));offset+=b.length;}
 const str=(s:string)=>write(ascii(s));
 async function obj(id:number){offsets[id]=offset;await str(`${id} 0 obj\n`);}
 const end=()=>str('\nendobj\n');
 return {
  async start(){if(started)throw new Error('เริ่มสร้าง PDF แล้ว');started=true;await str('%PDF-1.4\n');await write(new Uint8Array([37,226,227,207,211,10]));await obj(1);await str('<< /Type /Catalog /Pages 2 0 R >>');await end();await obj(2);await str(`<< /Type /Pages /Count ${count} /Kids [${Array.from({length:count},(_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);await end();},
  async append(p:JpegPage){if(!started||finished||index>=count)throw new Error('จำนวนหน้า PDF ไม่ตรง');const n=3+index*3;
   await obj(n);await str(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);await end();
   await obj(n+1);await str(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);await write(p.bytes);await str('\nendstream');await end();
   const cmd=ascii(`q\n${W} 0 0 ${H} 0 0 cm\n/Im0 Do\nQ\n`);await obj(n+2);await str(`<< /Length ${cmd.length} >>\nstream\n`);await write(cmd);await str('endstream');await end();index++;
  },
  async finish(){if(!started||finished||index!==count||offset>=9999999999)throw new Error('PDF ไม่ครบหรือมีขนาดใหญ่เกินกำหนด');const xref=offset;await str(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(o=>`${String(o).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);finished=true;}
 };
}
export function streamCertificateZip(sink:CertificateSink,count:number){
 if(!Number.isInteger(count)||count<1||count>65535)throw new Error('จำนวนไฟล์ ZIP ไม่ถูกต้อง');
 const directory:ArrayBuffer[]=[],names=new Set<string>();let pos=0,dirSize=0,finished=false;
 return {
  async append(f:{name:string;bytes:Uint8Array}){if(finished||names.size>=count||names.has(f.name))throw new Error('ชื่อไฟล์ซ้ำหรือจำนวนไฟล์ไม่ตรง');const name=ascii(f.name),size=f.bytes.length,crc=crc32(f.bytes);
   if(name.length>65535||pos+size+name.length+30+dirSize+46+name.length+22>=0xffffffff)throw new Error('ไฟล์ ZIP เกิน 4 GB กรุณาแบ่งดาวน์โหลดตามกีฬา');
   const l=new ArrayBuffer(30),a=new DataView(l);a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,0x800,true);a.setUint16(12,33,true);a.setUint32(14,crc,true);a.setUint32(18,size,true);a.setUint32(22,size,true);a.setUint16(26,name.length,true);
   const c=new ArrayBuffer(46),d=new DataView(c);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(42,pos,true);
   await sink.write(l);await sink.write(buffer(name));await sink.write(buffer(f.bytes));directory.push(c,buffer(name));pos+=30+name.length+size;dirSize+=46+name.length;names.add(f.name);
  },
  async finish(){if(finished||names.size!==count)throw new Error('ZIP ไม่ครบ');for(const part of directory)await sink.write(part);const e=new ArrayBuffer(22),d=new DataView(e);d.setUint32(0,0x06054b50,true);d.setUint16(8,count,true);d.setUint16(10,count,true);d.setUint32(12,dirSize,true);d.setUint32(16,pos,true);await sink.write(e);finished=true;}
 };
}
