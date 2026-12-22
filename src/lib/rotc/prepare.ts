import {headers,names} from './sheets';
type Row=string[];
export function prepare(tables:Row[][],year:string,threshold:number,excluded:number[]){
 const errors:string[]=[],issues:{row:number,text:string,info:string}[]=[];
 if(!Array.isArray(tables)||tables.length!==6)throw Error("ต้องมีครบ 6 ชีต");
 const [S,T,A,H,V,E]=tables.map((rows,i)=>{
  if(!Array.isArray(rows)||rows.length>20001||!headers[i].every((h,j)=>rows[0]?.[j]===h))throw Error("ตรวจหัวตาราง "+names[i]);
  return rows.slice(1).map(row=>headers[i].map((_,j)=>String(row[j]??"").trim())).map((r,j)=>({r,n:j+2})).filter(x=>x.r.some(Boolean))
 });
 const code=(x:string)=>/^\d{1,5}$/.test(x)?x.padStart(5,"0"):"";
 const unit=(x:string)=>x.replace(/^(กองร้อย|หมวด|หมู่)(ที่)?\s*/,"");
 const valid=(x:string)=>/^\d{1,3}$/.test(x)&&+x>0;
 const day=(s:string)=>{
  const d=s.slice(0,10).replace(/^25(\d\d)-/,v=>String(+v.slice(0,4)-543)+"-");
  return /^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d)?d:""
 };
 const kind=(s:string)=>s==="จิตอาสาภายนอกสถานศึกษา"?"EXTERNAL":s==="จิตอาสาภายในสถานศึกษา"?"INTERNAL":"";
 const mins=(s:string)=>Math.round(Number(s)*60);
 const roster=new Map<string,Row>(),teachers=new Set<string>(),eventKeys=new Set<string>();
 if(!S.length)errors.push("ทะเบียนว่าง");
 for(const {r,n} of S){
  const id=code(r[0]);
  if(!id||!r[1]||roster.has(id)||!r.slice(5,8).every(x=>valid(unit(x))))errors.push("ทะเบียน แถว "+n);
  roster.set(id,r)
 }
 const staff=T.map(({r,n})=>{
  const email=r[0].toLowerCase(),company=unit(r[3]);
  if(!/^[a-z0-9._+-]+@chiangkham\.ac\.th$/.test(email)||teachers.has(email)||!r[1]||!(valid(company)||company==="ทุกกองร้อย"))errors.push("ข้อมูลครู แถว "+n);
  teachers.add(email);return {email,name:r[1],company}
 });
 const students=Array.from(roster,([id,r])=>({id,name:r[1],grade:r[2].replace(/^ม\.\s*/,""),room:r[3],num:r[4],company:unit(r[5]),pl:unit(r[6]),sq:unit(r[7])}));
 const events=A.map(({r,n})=>{
  const key=JSON.stringify([r[1],day(r[3])]),times=r[4].match(/(?:[01]\d|2[0-3]):[0-5]\d/g);
  if(!r[1]||!day(r[3])||!kind(r[2])||!(mins(r[5])>0&&mins(r[5])<=6000)||!Number.isInteger(+r[7])||+r[7]<1||eventKeys.has(key))errors.push("ประกาศ แถว "+n);
  eventKeys.add(key);return {key,title:r[1],kind:kind(r[2]),day:day(r[3]),start:times?.[0],end:times?.[1],minutes:mins(r[5]),place:r[6],cap:+r[7]}
 });
 const marks=new Map<string,{id:string,day:string,company:string,pl:string,sq:string,status:string}>(),held:string[]=[];
 const status:Record<string,string>={"มาปกติ":"PRESENT","ขาด":"ABSENT","ลา":"LEAVE","ป่วย":"SICK"};
 for(const {r,n} of H){
  const id=code(r[1]),key=id+"-"+day(r[0]),prior=marks.get(key);
  if(!roster.has(id)||prior){
   held.push(n+" · "+(prior?"ซ้ำ":"ไม่มีในทะเบียน"));
   if(prior&&prior.status!==status[r[9]])errors.push("เช็กชื่อซ้ำต่างสถานะ แถว "+n);
   continue
  }
  if(!day(r[0])||!status[r[9]]||!r.slice(6,9).every(x=>valid(unit(x))))errors.push("เช็กชื่อ แถว "+n);
  marks.set(key,{id,day:day(r[0]),company:unit(r[6]),pl:unit(r[7]),sq:unit(r[8]),status:status[r[9]]})
 }
 const counts=new Map<string,number>(),linked=new Set<string>(),passed=new Map<string,number>();
 const keyOf=(r:Row)=>JSON.stringify([code(r[2]),r[4],day(r[6])]);
 for(const {r} of V)counts.set(keyOf(r),(counts.get(keyOf(r))||0)+1);
 const pre:Record<string,string>={"อนุมัติแล้ว":"APPROVED","อนุมัติ":"APPROVED","รออนุมัติ":"PENDING","ไม่อนุมัติ":"REJECTED"};
 const post:Record<string,string>={"ผ่าน":"PASSED","ผ่านกิจกรรม":"PASSED","ไม่ผ่าน":"FAILED","รอตรวจสอบหลักฐาน":"REVIEW","":"NOT_SUBMITTED"};
 const skip=new Set(excluded);
 const volunteers=V.flatMap(({r,n})=>{
  const id=code(r[2]),date=day(r[6]),key=keyOf(r),flags:string[]=[];
  const urls=r[11].split(/[\s,]+/).filter(Boolean);
  if(!roster.has(id)||!r[4]||!date||!kind(r[1])||!pre[r[9]]||!post[r[13]]||!(mins(r[8])>0&&mins(r[8])<=6000)||!(mins(r[12])>=0&&mins(r[12])<=6000)||urls.some(u=>!/^https:\/\/(drive|docs)\.google\.com\//i.test(u)))errors.push("จิตอาสา แถว "+n);
  if(counts.get(key)!>1)flags.push("อาจซ้ำ");
  if(!urls.length&&post[r[13]]==="PASSED")flags.push("ผ่านแต่ไม่มีภาพ");
  if(r[6].startsWith("25"))flags.push("แปลง พ.ศ.");
  if(date< (+year-543)+"-05-01"||date>=(+year-542)+"-05-01")flags.push("ตรวจปี");
  if(flags.length)issues.push({row:n,text:flags.join(" · "),info:[id,r[4],date,r[9],r[13],r[12]||r[8]+" ชม."].join(" · ")});
  if(skip.has(n))return [];
  if(pre[r[9]]==="APPROVED"&&post[r[13]]==="PASSED")passed.set(id,(passed.get(id)||0)+1);
  const event=JSON.stringify([r[4],date]),link=eventKeys.has(event)&&!linked.has(key)?event:null;
  if(link)linked.add(key);
  return [{id,event:link,title:r[4],place:r[5],day:date,kind:kind(r[1]),minutes:mins(r[8]),actual:r[12]?mins(r[12]):null,pre:pre[r[9]],post:post[r[13]],urls}]
 });
 if([...skip].some(n=>!issues.some(x=>x.row===n)))errors.push("รายการยกเว้นไม่ตรงกัน");
 const pass=(id:string)=>(passed.get(id)||0)>=threshold;
 const mismatch=E.filter(({r})=>!roster.has(code(r[0]))||r[9]!== (pass(code(r[0]))?"ผ่าน":"ไม่ผ่าน")).map(x=>x.n);
 const payload={students,staff,events,marks:[...marks.values()],volunteers};
 return {payload,preview:{counts:[S,T,A,H,V,E].map(t=>t.length),samples:[S,T,A,H,V,E].map(t=>t.slice(0,3).map(({r})=>r.slice(0,5).join(" · "))),errors:errors.slice(0,30),issues,held,mismatch,staff,passed:students.filter(s=>pass(s.id)).length,accepted:Object.values(payload).map(x=>x.length)}}
}
