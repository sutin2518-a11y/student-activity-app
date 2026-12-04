import { BOX_WEIGHTS, weightFits } from './boxing-config';

export const ROSTER_SHEET = 'ทะเบียนนักกีฬา';
export const BOUT_SHEET = 'ผลการแข่งขัน';
export const ROSTER_HEADERS = ['ลำดับ','ชื่อ–นามสกุล','เพศ','น้ำหนักจริง (กก.)','รุ่นการแข่งขัน','โรงเรียน / ทีม','สถานะชั่งน้ำหนัก'];
export const BOUT_HEADERS = ['ลำดับ','คู่ที่','เพศ','รุ่นการแข่งขัน','รอบการแข่งขัน','มุมแดง ชื่อ–นามสกุล','โรงเรียนมุมแดง','มุมน้ำเงิน ชื่อ–นามสกุล','โรงเรียนมุมน้ำเงิน','สถานะ','ผู้ชนะ','โรงเรียนผู้ชนะ','มุมที่ชนะ','เวลาบันทึกผล (เวลาไทย)'];
export type Fighter = { row:number; name:string; sex:string; weight:number; division:string; code:string; school:string; passed:boolean };
export type Fight = { row:number; no:number; code:string; division:string; sex:string; round:string; roundNo:number; red:number|null; blue:number|null; winner:number|null; status:string; recorded:string };
export type Report = { fighters:Fighter[]; fights:Fight[] };
export type Corner = { row:number|null; source:number|null };
export type FightPlan = { no:number; red:Corner; blue:Corner; day:string; start:string; end:string; decision:string; roundEnded:string };
const txt=(v:unknown)=>String(v??'').trim();
export const schoolKey=(s:string)=>s.normalize('NFC').replace(/^โรงเรียน\s*/,'').replace(/\s+/g,'');
export const nameKey=(s:string)=>s.normalize('NFC').trim().replace(/^(เด็กชาย|เด็กหญิง|นางสาว|นาย|ด\.?\s*[ชญ]\.|น\.?\s*ส\.)\s*/,'').replace(/\s+/g,'');
const fail=(msg:string):never=>{throw new Error(msg)};
function divCode(label:string,sex:string){
 if(!['ชาย','หญิง'].includes(sex)||!label.includes(`(${sex})`))fail('เพศหรือรุ่นน้ำหนักไม่ตรงกัน: '+label);
 const m=label.match(/เกิน\s*(\d+)\s*(?:–|-|—)\s*ไม่เกิน\s*(\d+)\s*กก\./);
 const single=label.match(/^เกิน\s*75\s*กก\./);
 const lo=m?Number(m[1]):single?75:NaN;
 const i=BOX_WEIGHTS.findIndex(w=>w===lo);
 if(i<0||(m&&BOX_WEIGHTS[i+1]!==Number(m[2]))||(!m&&lo!==75))fail('ช่วงน้ำหนักไม่ตรงระเบียบ: '+label);
 return `GS3-BX-${lo}${sex==='ชาย'?'M':'F'}`;
}
function checkHeaders(rows:unknown[][],headers:string[],sheet:string){
 if(!rows.length||headers.some((h,i)=>txt(rows[0][i])!==h))fail('หัวตารางไม่ตรงฟอร์ม: '+sheet);
 return rows.slice(1).map((a,i)=>({a,row:i+2})).filter(({a})=>a.some(v=>txt(v)!==''));
}
const rounds:Record<string,number>={'รอบ 8 คน':1,'รอบรองชนะเลิศ':2,'รอบชิงชนะเลิศ':3};
export function parseBoxingSheets(roster:unknown[][],bouts:unknown[][]):Report{
 const rr=checkHeaders(roster,ROSTER_HEADERS,ROSTER_SHEET),br=checkHeaders(bouts,BOUT_HEADERS,BOUT_SHEET);
 if(rr.length<1||rr.length>300||br.length>300)fail('จำนวนแถวเกินขอบเขต (300) หรือทะเบียนว่าง');
 const fighters=rr.map(({a,row}):Fighter=>{
  const name=txt(a[1]),sex=txt(a[2]),weight=Number(a[3]),division=txt(a[4]),school=txt(a[5]),code=divCode(division,sex),state=txt(a[6]);
  if(!name||!school||name.length>160||school.length>200||!Number.isFinite(weight)||weight<=0||weight>300||Math.abs(weight*1000-Math.round(weight*1000))>1e-6)fail(`ทะเบียนแถว ${row}: ชื่อ โรงเรียน หรือน้ำหนักไม่ถูกต้อง`);
  if(state==='ผ่านพิกัด'&&!weightFits(code,weight))fail(`ทะเบียนแถว ${row}: น้ำหนักไม่ตรงพิกัด`);
  return {row,name,sex,weight,division,code,school,passed:state==='ผ่านพิกัด'};
 });
 const key=(school:string,name:string)=>schoolKey(school)+'|'+nameKey(name);
 const identities=fighters.map(f=>key(f.school,f.name));
 if(new Set(identities).size!==identities.length)fail('พบรายชื่อนักกีฬาซ้ำในไฟล์ กรุณาตรวจสอบ');
 const find=(code:string,n:unknown,s:unknown,row:number)=>{
  const name=txt(n),school=txt(s);if(!name&&!school)return null;if(!name||!school)fail(`คู่ชกแถว ${row}: ชื่อหรือโรงเรียนไม่ครบ`);
  const matches=fighters.filter(f=>f.code===code&&key(f.school,f.name)===key(school,name));
  if(matches.length!==1)fail(`คู่ชกแถว ${row}: ไม่พบผู้แข่งขันในทะเบียนของรุ่นนี้`);return matches[0].row;
 };
 const fights=br.map(({a,row}):Fight=>{
  const no=Number(a[1]),sex=txt(a[2]),division=txt(a[3]),code=divCode(division,sex),round=txt(a[4]),roundNo=rounds[round],status=txt(a[9]);
  if(!Number.isSafeInteger(no)||no<1||no>10000||!roundNo||!['จบการแข่งขัน','รอแข่งขัน','รอผู้ชนะจากรอบก่อน'].includes(status))fail(`คู่ชกแถว ${row}: เลขคู่ รอบ หรือสถานะไม่รองรับ`);
  const red=find(code,a[5],a[6],row),blue=find(code,a[7],a[8],row),winner=find(code,a[10],a[11],row);
  if(red!==null&&red===blue)fail(`คู่ ${no}: ผู้แข่งขันซ้ำ`);
  if(status==='จบการแข่งขัน'&&(!red||!blue||!winner||(winner!==red&&winner!==blue)||txt(a[12])!==(winner===red?'แดง':'น้ำเงิน')))fail(`คู่ ${no}: ผู้ชนะหรือมุมไม่ถูกต้อง`);
  if(status!=='จบการแข่งขัน'&&winner!==null)fail(`คู่ ${no}: ผลขัดกับสถานะ`);
  return {row,no,code,division,sex,round,roundNo,red,blue,winner,status,recorded:txt(a[13])};
 });
 if(new Set(fights.map(b=>b.code+'|'+b.no)).size!==fights.length)fail('เลขคู่ซ้ำภายในรุ่น');
 return {fighters,fights};
}
// Suggest only explicit winner links; unresolved corners require the organizer to pick a source.
export function initialPlans(fights:Fight[]):FightPlan[]{
 return fights.map(b=>{
  const corner=(row:number|null):Corner=>{const prev=fights.filter(x=>x.code===b.code&&x.roundNo===b.roundNo-1&&x.winner===row&&row!==null);return prev.length===1?{row:null,source:prev[0].no}:{row,source:null};};
  return {no:b.no,red:corner(b.red),blue:corner(b.blue),day:'',start:'',end:'',decision:'',roundEnded:''};
 });
}
export function validateGraph(fighters:Fighter[],fights:Fight[],plans:FightPlan[]){
 if(fighters.length<2||fights.length!==fighters.length-1||plans.length!==fights.length)fail('จำนวนคู่ไม่ตรงผังแพ้คัดออก');
 const final=fights.filter(b=>b.roundNo===3);if(final.length!==1)fail('ต้องมีรอบชิงหนึ่งคู่');
 const leaves:number[]=[],sources:number[]=[];
 for(const b of fights){const p=plans.find(x=>x.no===b.no);if(!p)fail(`ไม่พบแผนคู่ ${b.no}`); const q=p!;
  for(const [c,expected] of [[q.red,b.red],[q.blue,b.blue]] as const){
   if((c.row===null)===(c.source===null))fail(`คู่ ${b.no}: เลือกผู้แข่งขันหรือแหล่งผู้ชนะอย่างใดอย่างหนึ่ง`);
   if(c.row!==null){if(c.row!==expected||!fighters.some(f=>f.row===c.row))fail(`คู่ ${b.no}: ผู้แข่งขันไม่ตรงเอกสาร`);leaves.push(c.row);}
   else {const src=fights.find(x=>x.no===c.source);if(!src||src.roundNo!==b.roundNo-1||src.no>=b.no||(expected!==null&&src.winner!==expected)||(expected===null&&src.winner!==null))fail(`คู่ ${b.no}: แหล่งผู้ชนะไม่ตรงเอกสาร`);sources.push(c.source!);}
  }
 }
 if(leaves.length!==fighters.length||new Set(leaves).size!==leaves.length||fighters.some(f=>!leaves.includes(f.row)))fail('มีผู้แข่งขันซ้ำหรือไม่ครบในต้นสาย');
 if(sources.length!==fights.length-1||new Set(sources).size!==sources.length||fights.some(b=>b.roundNo!==3&&!sources.includes(b.no)))fail('แหล่งผู้ชนะซ้ำหรือสายไม่ครบ');
}
