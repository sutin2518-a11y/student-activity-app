// Selection is a draft, not a recorded attendance. Preserve the original version
// so a different official's edits cannot be silently overwritten.
export type QuickPerson = {id:string;current:boolean;attendance:string;heat:number|null;lane:number|null;changed_at:string;roster:{id:string}[];registered_roster?:{id:string}[];can_replace?:boolean};
export type QuickDraft = {ids:string[];expected:string;reason:string};
export type QuickRow = {id:string;expected:string;status:'present'|'absent';verified:string[];reason:string};
export const quickEligible=(p:QuickPerson)=>p.current&&p.attendance==='pending'&&p.heat!=null&&p.lane!=null&&p.heat>0&&p.lane>0&&!!p.changed_at;
export function quickDefault(p:QuickPerson):QuickDraft{return {ids:p.roster.map(a=>a.id),expected:p.changed_at,reason:''};}
export function quickChanged(p:QuickPerson,d:QuickDraft){return d.ids.length!==p.roster.length||d.ids.some(id=>!p.roster.some(a=>a.id===id));}
export function quickToggle(p:QuickPerson,d:QuickDraft|undefined,id:string,on:boolean,relay:boolean):QuickDraft|undefined{
 const old=d??{ids:[],expected:p.changed_at,reason:''};
 const allowed=p.can_replace?(p.registered_roster??p.roster):p.roster;
 if(!quickEligible(p)||old.expected!==p.changed_at||!allowed.some(a=>a.id===id))return d;
 if(on&&relay&&old.ids.length>=4&&!old.ids.includes(id))return d;
 const ids=on?(relay?[...new Set([...old.ids,id])]:[id]):old.ids.filter(x=>x!==id);
 return ids.length?{...old,ids}:undefined;
}
export function quickRows(people:QuickPerson[],drafts:Record<string,QuickDraft>,relay:boolean,close:boolean):QuickRow[]{
 const byId=new Map(people.map(p=>[p.id,p])); const rows:QuickRow[]=[];
 for(const [id,d] of Object.entries(drafts)){
  const p=byId.get(id);
  if(!p||!quickEligible(p)||d.expected!==p.changed_at)throw new Error('รายชื่อหรือแผนเปลี่ยน กรุณาล้างที่เลือกและโหลดข้อมูลใหม่');
  const allowed=p.can_replace?(p.registered_roster??p.roster):p.roster;
  if(d.ids.length!==(relay?4:1)||new Set(d.ids).size!==d.ids.length||d.ids.some(id=>!allowed.some(a=>a.id===id)))throw new Error(relay?'เลือกผู้ลงวิ่งผลัดให้ครบ 4 คนต่อทีม':'เลือกผู้แข่งขันจริง 1 คนต่อใบสมัคร');
  if(quickChanged(p,d)&&(!p.can_replace||!d.reason.trim()||d.reason.trim().length>500))throw new Error('กรุณาระบุเหตุผลที่เปลี่ยนตัวสำรอง (ไม่เกิน 500 ตัวอักษร)');
  rows.push({id,expected:d.expected,status:'present',verified:d.ids,reason:d.reason.trim()});
 }
 if(close)for(const p of people)if(p.attendance==='pending'&&!drafts[p.id]){
  if(!p.current||!p.changed_at)throw new Error('มีใบสมัครเปลี่ยน กรุณาตรวจสอบก่อนปิดรายงานตัว');
  if(!quickEligible(p))throw new Error('ยังมีผู้รอรายงานตัวที่ไม่มีแผนแข่งขัน กรุณานำเข้าแผน หรือยืนยันว่าไม่มาผ่านหน้าตรวจรายงานตัวเป็นรายบุคคลก่อนส่งสนาม');
  rows.push({id:p.id,expected:p.changed_at,status:'absent',verified:[],reason:''});
 }
 if(rows.length>500)throw new Error('บันทึกครั้งละไม่เกิน 500 ใบสมัคร');
 return rows;
}
