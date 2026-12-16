export type Row=Record<string,unknown>;
export const activities=["ลูกเสือ","เนตรนารี","ยุวกาชาด","ผู้บำเพ็ญประโยชน์"];
const text=(x:unknown)=>String(x??"").trim();
export const gradeKey=(x:unknown)=>text(x).replace(/^ม\.?\s*/,"");
const nullable=(x:unknown):string|null=>x==null?null:String(x);
export type Unit={activity:string;grade:string;l1:string|null;l2:string|null;l3:string|null};
export type Snapshot={id:string;activity:string;grade:string|null;room:string|null;l1:string|null;l2:string|null;l3:string|null};
export type Student={id:string;card:string;name:string;grade:string;room:string;no:string;status:"READY"|"MISSING"|"MULTIPLE"|"MISMATCH";count:number;current:Snapshot|null;scopes:Snapshot[];legacyResult:boolean};
export const unitKey=(u:Unit)=>JSON.stringify([u.activity,u.grade,u.l1,u.l2,u.l3]);
export const unitLabel=(u:{l1:string|null;l2:string|null;l3:string|null})=>[u.l1,u.l2,u.l3].map(v=>text(v)||"—").join(" / ");
export function reconcileStudents(master:Row[],roster:Row[]){
 const byCard=new Map<string,Row[]>(), byMaster=new Map<string,number>();
 for(const m of master){const k=text(m.student_id_card);byMaster.set(k,(byMaster.get(k)||0)+1);}
 for(const r of roster){const k=text(r.student_id_card);const rs=byCard.get(k)||[];rs.push(r);byCard.set(k,rs);}
 const students:Student[]=[],units=new Map<string,Unit>();
 for(const m of master){const grade=gradeKey(m.grade_level);if(!["1","2","3"].includes(grade))continue;
  const card=text(m.student_id_card), matches=byCard.get(card)||[], r=matches[0];
  let status:Student["status"]="READY";
  if(!card||byMaster.get(card)!==1||!text(m.classroom))status="MISMATCH";
  else if(!matches.length)status="MISSING";
  else if(matches.length!==1)status="MULTIPLE";
  else if(gradeKey(r.grade_level)!==grade||text(r.classroom)!==text(m.classroom)||!activities.includes(String(r.activity_name))||String(r.student_id_card)!==String(m.student_id_card))status="MISMATCH";
  const scopes=matches.map(r=>({id:String(r.id),activity:String(r.activity_name),grade:nullable(r.grade_level),room:nullable(r.classroom),l1:nullable(r.level_1),l2:nullable(r.level_2),l3:nullable(r.level_3)}));
  const current=matches.length===1?scopes[0]:null;
  const legacyResult=matches.some(r=> (r.attendance!=null&&JSON.stringify(r.attendance)!=="{}"&&JSON.stringify(r.attendance)!=="[]"&&JSON.stringify(r.attendance)!=="null")||Number(r.total_present??0)!==0||!!text(r.evaluation_result));
  students.push({id:String(m.id),card,name:text(m.full_name),grade,room:text(m.classroom),no:text(m.no),status,count:matches.length,current,scopes,legacyResult});
  if(status==="READY"&&current){const u={activity:current.activity,grade,l1:current.l1,l2:current.l2,l3:current.l3};units.set(unitKey(u),u);}
 }
 students.sort((a,b)=>Number(a.grade)-Number(b.grade)||Number(a.room)-Number(b.room)||Number(a.no)-Number(b.no)||a.id.localeCompare(b.id));
 return {students,units:[...units.values()].sort((a,b)=>unitKey(a).localeCompare(unitKey(b),"th",{numeric:true})),orphanRows:roster.filter(r=>!byMaster.has(text(r.student_id_card))).length};
}
export function filterStudents(students:Student[],query:string){const terms=query.normalize("NFC").trim().toLowerCase().split(/\s+/).filter(Boolean);return students.filter(s=>{const k=`${s.name} ${s.card} #${s.id} ม.${s.grade}/${s.room}`.normalize("NFC").toLowerCase();return terms.every(t=>k.includes(t));});}
export function targetChoices(students:Student[],units:Unit[]){if(!students.length||students.some(s=>s.status!=="READY"||!s.current))return [];const first=students[0];return units.filter(u=>students.every(s=>s.grade===first.grade&&s.current!.activity===first.current!.activity&&s.grade===u.grade&&s.current!.activity===u.activity&&unitKey({...s.current!,grade:s.grade})!==unitKey(u)));}

export type Operation="move"|"assign"|"change";
export function operationChoices(operation:Operation,students:Student[],units:Unit[]){
 if(operation==="move")return targetChoices(students,units);
 if(!students.length||students.some(s=>s.grade!==students[0].grade))return [];
 if(operation==="assign")return students.every(s=>s.status==="MISSING"&&s.count===0)?units.filter(u=>u.grade===students[0].grade):[];
 if(operation==="change"&&students.every(s=>s.status==="READY"&&s.current&&!s.legacyResult))return units.filter(u=>students.every(s=>u.grade===s.grade&&u.activity!==s.current!.activity));
 return [];
}
