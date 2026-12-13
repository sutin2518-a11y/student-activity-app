import {certificateAward,type CertificateDocument} from './certificates';
import {defaultFields,type Fields} from './official-certificates';
export const PREVIOUS_FIXED_LAYOUT='phulangka-2569-fixed-v1';
export const V2_FIXED_LAYOUT='phulangka-2569-fixed-v2';
export const V3_FIXED_LAYOUT='phulangka-2569-fixed-v3';
export const FIXED_LAYOUT='phulangka-2569-fixed-v4';
export const FIXED_IMAGE='/images/group-sports/certificate-official-2569.webp';
export const FIXED_FONT='Tahoma, "Noto Sans Thai", "Sarabun", "TH Sarabun New", sans-serif';
export const PAGE_W=1122.52, PAGE_H=793.7;
export function fixedFields():Fields{
 const f=defaultFields();
 return {...f,layout_version:FIXED_LAYOUT,name:{...f.name,x:18,y:27.5,width:64,size:34.5,color:'#111111'},school:{...f.school,x:18,y:32.5,width:64,size:20.25,enabled:true,color:'#111111'},award:{...f.award,x:18,y:35.5,width:64,size:23.25,color:'#111111'},event:{...f.event,x:18,y:39.5,width:64,size:18.75,color:'#111111'},number:{...f.number,x:84,y:5,width:13,size:13.5,color:'#111111'},role:{...f.role,enabled:false}};
}
export function isFixedFields(f:Fields|undefined):boolean{return f?.layout_version===FIXED_LAYOUT||f?.layout_version===V3_FIXED_LAYOUT||f?.layout_version===V2_FIXED_LAYOUT||f?.layout_version===PREVIOUS_FIXED_LAYOUT;}
export function isCurrentFixedFields(f:Fields|undefined):boolean{return f?.layout_version===FIXED_LAYOUT;}
export type FixedLine={key:string;text:string;x:number;y:number;size:number;weight:number;width:number;height:number;anchor:'middle'|'end';postFitScale?:number;stableName?:boolean};
export function fixedLines(d:CertificateDocument,layoutVersion=FIXED_LAYOUT):FixedLine[]{
 const award=d.kind==='participation'?'ได้เข้าร่วมการแข่งขัน':`ได้รับรางวัล ${certificateAward(d.rank,d.kind)}`;
 const coachAward=d.kind==='participation'?'เป็นผู้ควบคุมทีมเข้าร่วมการแข่งขัน':`เป็นผู้ควบคุมทีมที่ได้รับรางวัล ${certificateAward(d.rank,d.kind)}`;
 const line=(key:string,text:string,y:number,size:number,weight:number,height:number):FixedLine=>({key,text,x:PAGE_W/2,y,size,weight,width:730,height,anchor:'middle'});
 if(layoutVersion===PREVIOUS_FIXED_LAYOUT)return [{...line('name',d.recipient_name,256,40,700,42),width:600},line('school',d.school_name,283,24,400,24),line('award',d.recipient_type==='coach'?coachAward:award,310,27,700,27),line('event',d.event_name,336,22,400,24),{key:'number',text:d.official_number?`เลขที่ ${d.official_number}`:'',x:1020,y:642,size:16,weight:400,width:220,height:20,anchor:'end'}];
 if(layoutVersion===V2_FIXED_LAYOUT)return [{...line('name',d.recipient_name,254,42,700,39),width:720},line('school',d.school_name,283,27,400,25),line('award',d.recipient_type==='coach'?coachAward:award,312,31,700,28),line('event',d.event_name,341,25,400,25),{key:'number',text:d.official_number?`เลขที่ ${d.official_number}`:'',x:1020,y:642,size:18,weight:400,width:220,height:20,anchor:'end'}];
 return [{...line('name',d.recipient_name,layoutVersion===FIXED_LAYOUT?250:254,layoutVersion===FIXED_LAYOUT?36:42,700,39),width:720,stableName:layoutVersion===FIXED_LAYOUT},line('school',d.school_name,283,34,400,25),line('award',d.recipient_type==='coach'?coachAward:award,312,40,700,28),line('event',d.event_name,341,34,400,25),{key:'number',text:d.official_number?`เลขที่ ${d.official_number}`:'',x:layoutVersion===V3_FIXED_LAYOUT?1020:1088,y:layoutVersion===V3_FIXED_LAYOUT?642:58,size:20,weight:400,width:layoutVersion===V3_FIXED_LAYOUT?220:138,height:20,anchor:'end'}];
}
// Canvas measurement works even when the print tree is display:none on screen.
// Measure at the fixed A4 coordinate system; no dependency on viewport size.
export function fitFixedLine(ctx:CanvasRenderingContext2D,line:FixedLine,fontFamily=FIXED_FONT,fontStyle:'normal'|'italic'='normal'):number{
 let size=line.size;
 // v4: use one common name size per font, not each name's ink height.
 // Thai marks above/below the baseline must not change the nominal size.
 if(line.stableName){
  const probe='กัญญ์ กฤตณัฐ ผู้รู้ ปู่ กุ้ง ฐาน ญี่ปุ่น เกื้อหนุน น้ำใส';
  ctx.font=`${fontStyle} ${line.weight} ${size}px ${fontFamily}`;
  const ref=ctx.measureText(probe);
  const ascent=ref.actualBoundingBoxAscent||1;
  const descent=ref.actualBoundingBoxDescent||1;
  // A single vertical safety limit, identical for every name in this layout.
  const commonRatio=Math.min(1,(line.y-217)/ascent,(260-line.y)/descent);
  size*=commonRatio;
  // Reduce individual names ONLY if their horizontal width exceeds the slot.
  for(let i=0;i<8;i++){
   ctx.font=`${fontStyle} ${line.weight} ${size}px ${fontFamily}`;
   const m=ctx.measureText(line.text);
   const width=Math.max(m.width,(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||0));
   if(width<=line.width)break;
   size*=line.width/width*.98;
  }
  return size;
 }
 for(let i=0;i<8;i++){
  ctx.font=`${fontStyle} ${line.weight} ${size}px ${fontFamily}`;
  const m=ctx.measureText(line.text);
  const width=Math.max(m.width,(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||0));
  const height=(m.actualBoundingBoxAscent||0)+(m.actualBoundingBoxDescent||0);
  const bounds:Record<string,[number,number]>={name:[216,261],school:[262,290],award:[291,319],event:[320,351],number:line.y<100?[34,70]:[620,655]};
  const b=fontStyle==='italic'?bounds[line.key]:undefined;
  const ratio=Math.min(1,line.width/(width||1),line.height/(height||1),b?(line.y-b[0])/(m.actualBoundingBoxAscent||1):1,b?(b[1]-line.y)/(m.actualBoundingBoxDescent||1):1);
  if(ratio>=1)break;
  size*=ratio*.98;
 }
 // Apply the visual adjustment AFTER fitting, so the height limit cannot cancel it.
 return size*(line.postFitScale??1);
}
