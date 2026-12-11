import {certificateAward,type CertificateDocument} from './certificates';
import {defaultFields,type Fields} from './official-certificates';
export const FIXED_LAYOUT='phulangka-2569-fixed-v1';
export const FIXED_IMAGE='/images/group-sports/certificate-official-2569.webp';
export const FIXED_FONT='Tahoma, "Noto Sans Thai", "Sarabun", "TH Sarabun New", sans-serif';
export const PAGE_W=1122.52, PAGE_H=793.7;
export function fixedFields():Fields{
 const f=defaultFields();
 return {...f,layout_version:FIXED_LAYOUT,name:{...f.name,x:18,y:28,width:64,size:30,color:'#111111'},school:{...f.school,x:18,y:33,width:64,size:18,enabled:true,color:'#111111'},award:{...f.award,x:18,y:36,width:64,size:20,color:'#111111'},event:{...f.event,x:18,y:40,width:64,size:16.5,color:'#111111'},number:{...f.number,x:72,y:79.5,width:19,size:12,color:'#111111'},role:{...f.role,enabled:false}};
}
export function isFixedFields(f:Fields|undefined):boolean{return f?.layout_version===FIXED_LAYOUT;}
export type FixedLine={key:string;text:string;x:number;y:number;size:number;weight:number;width:number;height:number;anchor:'middle'|'end'};
export function fixedLines(d:CertificateDocument):FixedLine[]{
 const award=d.kind==='participation'?'ได้เข้าร่วมการแข่งขัน':`ได้รับรางวัล${certificateAward(d.rank,d.kind)}`;
 const coachAward=d.kind==='participation'?'เป็นผู้ควบคุมทีมเข้าร่วมการแข่งขัน':`เป็นผู้ควบคุมทีมที่ได้รับรางวัล${certificateAward(d.rank,d.kind)}`;
 const line=(key:string,text:string,y:number,size:number,weight:number,height:number):FixedLine=>({key,text,x:PAGE_W/2,y,size,weight,width:730,height,anchor:'middle'});
 return [{...line('name',d.recipient_name,256,40,700,42),width:600},line('school',d.school_name,283,24,400,24),line('award',d.recipient_type==='coach'?coachAward:award,310,27,700,27),line('event',d.event_name,336,22,400,24),{key:'number',text:d.official_number?`เลขที่ ${d.official_number}`:'',x:1020,y:642,size:16,weight:400,width:220,height:20,anchor:'end'}];
}
// Canvas measurement works even when the print tree is display:none on screen.
// Measure at the fixed A4 coordinate system; no dependency on viewport size.
export function fitFixedLine(ctx:CanvasRenderingContext2D,line:FixedLine):number{
 let size=line.size;
 for(let i=0;i<8;i++){
  ctx.font=`${line.weight} ${size}px ${FIXED_FONT}`;
  const m=ctx.measureText(line.text);
  const width=Math.max(m.width,(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||0));
  const height=(m.actualBoundingBoxAscent||0)+(m.actualBoundingBoxDescent||0);
  const ratio=Math.min(1,line.width/(width||1),line.height/(height||1));
  if(ratio>=1)break;
  size*=ratio*.98;
 }
 return size;
}
