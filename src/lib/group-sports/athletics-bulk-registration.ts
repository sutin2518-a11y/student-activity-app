// v33.57.14: workbook parsing is deliberately independent of React/Supabase.
export type BulkEvent={id:string;code:string;name:string;kind:'track'|'field'|'relay';gender:string|null;max:number|null};
export type BulkSchool={id:string;name:string};
export type BulkPlayer={full_name:string;student_code:string|null};
export type BulkCoach={name:string;phone:string};
export type BulkEntry={event_id:string;players:BulkPlayer[];coaches:BulkCoach[]};
export type BulkWorkbook=Record<string,unknown[][]>;
export const sheets={staff:'01 ผู้ควบคุม',individual:'02 ประเภทบุคคล',relay:'03 วิ่งผลัด',guide:'04 รายการและคำแนะนำ'} as const;
export const prefixes=['เด็กชาย','เด็กหญิง','นาย','นางสาว'];
const text=(v:unknown)=>String(v??'').trim();
const norm=(s:string)=>s.replace(/\s+/g,'');
const any=(r:unknown[])=>r.some(v=>text(v)!=='');
const staffHeader=['รหัสรายการ (ALL = ทุกประเภท)','ชื่อครู 1','โทรศัพท์ 1','ชื่อครู 2','โทรศัพท์ 2','ชื่อครู 3','โทรศัพท์ 3'];
const personHeader=['คำนำหน้า','ชื่อ-นามสกุล','รหัสนักเรียน'];
const relayHeader=['รหัสรายการ','ลำดับสมาชิก',...personHeader];
const relayNameHeader='ชื่อรายการแข่งขัน (อ้างอิง)';
export function buildBulkWorkbook(school:BulkSchool,events:BulkEvent[]):BulkWorkbook{
 const indiv=events.filter(e=>e.kind!=='relay');
 return {
  [sheets.staff]:[['รหัสโรงเรียน',school.id],['โรงเรียน',school.name],staffHeader,['ALL','','','','','','']],
  [sheets.individual]:[[...personHeader,...indiv.map(e=>e.code)],[ 'คำอธิบาย','ชื่อและนามสกุล (ไม่ต้องใส่คำนำหน้า)','ถ้ามี (ข้อความ)',...indiv.map(e=>e.name)]],
  [sheets.relay]:[[...relayHeader,relayNameHeader],...events.filter(e=>e.kind==='relay').flatMap(e=>Array.from({length:4},(_,i)=>[e.code,i+1,'','','',e.name]))],
  [sheets.guide]:[['รหัสรายการ','ชื่อรายการ','ประเภท','เพศ','จำนวนสมาชิกสูงสุดตามระบบ'],...events.map(e=>[e.code,e.name,e.kind==='relay'?'วิ่งผลัด':e.kind==='field'?'ลาน':'ลู่',e.gender||'',e.max??'']),[],['คำแนะนำ'],['ช่องสีเหลืองอ่อน = กรอกได้ / หัวตารางและช่องสีเทา = ล็อกไว้ ห้ามแก้ชื่อชีต'],['ประเภทบุคคล: 1=ตัวจริง 2=ตัวสำรอง ช่องว่าง=ไม่สมัคร'],['ประเภทบุคคล: ตัวจริง 1 คนต่อรายการ สำรองได้ 1 คนเมื่อโควตาฐานข้อมูลรองรับ'],['วิ่งผลัด: กรอกสมาชิก 1–4 ให้ครบในรายการที่สมัคร ไม่สมัครให้เว้นช่องกรอกทั้ง 4 แถว; ระบบปัจจุบันยังไม่รองรับสำรองวิ่งผลัด'],['ชื่อและรหัสนักเรียนของคนเดิมต้องตรงกันทุกชีต รหัสนักเรียนและโทรศัพท์ให้เก็บแบบข้อความ'],['ครู 1–3 คน: กรอกแถว ALL หรือเพิ่มแถวระบุรหัสรายการเพื่อใช้ครูเฉพาะรายการ'],['ตรวจรายการเดิมก่อนบันทึก ไม่เขียนทับใบสมัครที่มีอยู่'],['ตรวจรุ่นอายุและข้อจำกัดจำนวนรายการต่อนักกีฬาตามระเบียบจริงก่อนยืนยัน'],['ไม่นำเข้าภาพถ่ายหรือแผนการจัดลู่/กลุ่มจากไฟล์นี้']]
 };
}
// v33.57.14.3: age/gender dependent selection. The old matrix format remains readable.
export const ageGroups=[{label:'ไม่เกิน 13 ปี',key:'A13'},{label:'ไม่เกิน 15 ปี',key:'A15'},{label:'ไม่จำกัดอายุ',key:'OPEN'}] as const;
export const entrySlots=4;
export const roleLabels=['ตัวจริง','ตัวสำรอง'];
export const dependentHeader=[...personHeader,'รุ่นอายุ','เพศ (อัตโนมัติ)',...Array.from({length:entrySlots},(_,i)=>[`รายการแข่งขันที่ ${i+1}`,`สถานะที่ ${i+1}`]).flat()];
const dependentDescription=['คำอธิบาย','ชื่อและนามสกุล (ไม่ต้องใส่คำนำหน้า)','ถ้ามี (ข้อความ)','เลือกรุ่นที่สมัคร','คำนวณจากคำนำหน้า',...Array.from({length:entrySlots},()=>['เลือกจากรายการตามรุ่นอายุและเพศ','ตัวจริง / ตัวสำรอง']).flat()];
export function eventAge(e:BulkEvent){return ageGroups.find(a=>a.key==='OPEN'?/ไม่จำกัด\s*อายุ/.test(e.name):new RegExp(`ไม่เกิน\\s*${a.key.slice(1)}\\s*ปี`).test(e.name))?.label;}
export function eventGender(e:BulkEvent){return e.gender==='ชาย'||e.gender==='หญิง'?e.gender:e.name.match(/(ชาย|หญิง)\s*$/)?.[1];}
export function prefixGender(prefix:string){return ['นาย','เด็กชาย'].includes(prefix)?'ชาย':['นางสาว','เด็กหญิง'].includes(prefix)?'หญิง':'';}
export const eventLabel=(e:BulkEvent)=>`${e.name.replace(/^กรีฑา\s*/,'')} [${e.code}]`;
export function genderFormula(row:number){return `IF(OR(A${row}="เด็กชาย",A${row}="นาย"),"ชาย",IF(OR(A${row}="เด็กหญิง",A${row}="นางสาว"),"หญิง",""))`;}
// Formula whitelist: never trust cached gender; the parser derives gender from the prefix.
export function isAllowedGenderFormula(sheet:string,header:unknown,address:string,formula:unknown){
 const m=address.match(/^E([0-9]+)$/),row=m?Number(m[1]):0;
 return sheet===sheets.individual&&header===dependentHeader[3]&&row>=3&&row<=502&&formula===genderFormula(row);
}
export function eventListFormula(row:number){return `INDIRECT(IF(OR($D${row}="",$E${row}=""),"AthBlank","AthList_"&IF($D${row}="ไม่เกิน 13 ปี","A13",IF($D${row}="ไม่เกิน 15 ปี","A15",IF($D${row}="ไม่จำกัดอายุ","OPEN","NONE")))&IF($E${row}="ชาย","_M","_F")))`;}
export function roleListFormula(address:string){return `INDIRECT(IFERROR(IF(VLOOKUP(${address},AthEventRoles,2,FALSE)=1,"AthRole1","AthRole2"),"AthBlank"))`;}
export function buildDependentWorkbook(school:BulkSchool,events:BulkEvent[]):BulkWorkbook{
 const invalid=events.filter(e=>e.kind!=='relay'&&(!eventAge(e)||!eventGender(e)));
 if(invalid.length)throw new Error('พบรายการที่ระบุรุ่นอายุหรือเพศไม่ได้: '+invalid.map(e=>e.code).join(', ')+' กรุณาแจ้งผู้ดูแลระบบ');
 const b=buildBulkWorkbook(school,events);
 b[sheets.individual]=[dependentHeader.slice(),dependentDescription.slice()];
 const guide=b[sheets.guide];
 const i=guide.findIndex(r=>text(r[0]).startsWith('ประเภทบุคคล: 1='));
 guide[i]=['ประเภทบุคคล: เลือกคำนำหน้า รุ่นอายุ และรายการแข่งขันที่ตรงกัน แล้วเลือก ตัวจริง / ตัวสำรอง; ไม่สมัครให้เว้นทั้งรายการและสถานะ'];
 guide.splice(i+1,0,['หากสมัครมากกว่า 4 รายการหรือสมัครต่างรุ่นตามระเบียบ ให้เพิ่มแถวใหม่โดยใช้ชื่อและรหัสนักเรียนเดิมทุกประการ ห้ามเลือกรายการซ้ำ'],['เมื่อเปลี่ยนคำนำหน้าหรือรุ่นอายุ ให้ล้างรายการและสถานะเดิมก่อนเลือกใหม่ (Excel ไม่ล้างให้เอง)']);
 return b;
}
function parseDependentWorkbook(book:BulkWorkbook,school:BulkSchool,events:BulkEvent[]):{entries:BulkEntry[];errors:string[]}{
 const errors:string[]=[];const fail=(s:string)=>{if(errors.length<100)errors.push(s);};
 const rows=book[sheets.individual];const matches=(a:unknown[]|undefined,b:string[])=>b.every((v,i)=>text(a?.[i])===v)&&!a?.slice(b.length).some(v=>text(v));
 if(!matches(rows[0],dependentHeader)||!matches(rows[1],dependentDescription)||rows.length>502)return {entries:[],errors:['หัวตารางหรือขนาดชีตประเภทบุคคลไม่ถูกต้อง กรุณาดาวน์โหลดเทมเพลตใหม่']};
 const indiv=events.filter(e=>e.kind!=='relay'),byLabel=new Map(indiv.map((e,i)=>[eventLabel(e),{e,i}]));
 const merged=new Map<string,unknown[]>();
 rows.slice(2).forEach((r,i)=>{
  if(!r.some((v,j)=>j!==4&&text(v)))return; // formula-only blank rows are not athletes
  const where=`ประเภทบุคคล แถว ${i+3}`,prefix=text(r[0]),name=text(r[1]),code=text(r[2]),age=text(r[3]),gender=prefixGender(prefix);
  if(!gender||!name||!ageGroups.some(a=>a.label===age)){fail(`${where}: เลือกคำนำหน้า กรอกชื่อ และเลือกรุ่นอายุให้ครบ`);return;}
  if(r.slice(dependentHeader.length).some(v=>text(v)))fail(`${where}: พบข้อมูลเกินคอลัมน์`);
  const key=norm(prefix+name);let target=merged.get(key);
  if(target&&text(target[2])!==code){fail(`${where}: ชื่อเดียวกันใช้รหัสนักเรียนไม่ตรงกัน`);return;}
  if(!target){target=[prefix,name,code,...indiv.map(()=> '')];merged.set(key,target);}
  let selections=0;
  for(let slot=0;slot<entrySlots;slot++){
   const label=text(r[5+slot*2]),role=text(r[6+slot*2]);if(!label&&!role)continue;selections++;
   const found=byLabel.get(label);
   if(!found||!roleLabels.includes(role)){fail(`${where}: ตรวจรายการที่ ${slot+1} และสถานะตัวจริง/สำรอง`);continue;}
   if(eventAge(found.e)!==age||eventGender(found.e)!==gender){fail(`${where}: ${found.e.name} ไม่ตรงกับรุ่นอายุหรือเพศที่เลือก`);continue;}
   if(role===roleLabels[1]&&found.e.max===1){fail(`${where}: ${found.e.name} ไม่รองรับตัวสำรอง`);continue;}
   if(text(target[found.i+3])){fail(`${where}: นักกีฬาคนเดิมเลือกรายการ ${found.e.name} ซ้ำ`);continue;}
   target[found.i+3]=role===roleLabels[0]?'1':'2';
  }
  if(!selections)fail(`${where}: ยังไม่ได้เลือกรายการแข่งขัน`);
 });
 if(errors.length)return {entries:[],errors};
 const legacy=buildBulkWorkbook(school,events)[sheets.individual];legacy.push(...merged.values());
 return parseBulkWorkbook({...book,[sheets.individual]:legacy},school,events);
}
export function parseBulkWorkbook(book:BulkWorkbook,school:BulkSchool,events:BulkEvent[]):{entries:BulkEntry[];errors:string[]}{
 const errors:string[]=[];const fail=(s:string)=>{if(errors.length<100)errors.push(s);};
 const result:BulkEntry[]=[]; const byCode=new Map(events.map(e=>[e.code,e]));
 const staff=book[sheets.staff],individual=book[sheets.individual],relay=book[sheets.relay];
 if(!staff||!individual||!relay||!book[sheets.guide])return {entries:[],errors:['ไฟล์ไม่ครบ 4 ชีต กรุณาใช้เทมเพลตล่าสุดจากระบบ']};
 if(text(individual[0]?.[3])===dependentHeader[3])return parseDependentWorkbook(book,school,events);
 if(text(staff[0]?.[0])!=='รหัสโรงเรียน'||text(staff[0]?.[1])!==school.id||text(staff[1]?.[1])!==school.name)fail('ไฟล์นี้ไม่ตรงกับโรงเรียนที่เลือก กรุณาดาวน์โหลดเทมเพลตของโรงเรียนนี้');
 const hasHeader=(r:unknown[]|undefined,header:string[])=>header.every((h,i)=>text(r?.[i])===h);
 if(!hasHeader(staff[1],['โรงเรียน'])||!hasHeader(staff[2],staffHeader)||!hasHeader(individual[0],personHeader)||!hasHeader(relay[0],relayHeader))return {entries:[],errors:[...errors,'หัวตารางไม่ตรงกับเทมเพลตล่าสุด']};
 if(staff.length>120||individual.length>502||relay.length>501)return {entries:[],errors:['ไฟล์เกินขนาดที่รองรับ (บุคคล 500 แถว / วิ่งผลัด 500 แถว)']};
 const coachMap=new Map<string,BulkCoach[]>();
 staff.slice(3).forEach((r,i)=>{if(!any(r))return;if(text(r[0])==='ALL'&&!any(r.slice(1)))return;const where=`ผู้ควบคุม แถว ${i+4}`;const code=text(r[0]);if(code!=='ALL'&&!byCode.has(code)){fail(`${where}: รหัสรายการไม่ถูกต้อง`);return;}if(coachMap.has(code)){fail(`${where}: รหัสรายการซ้ำ`);return;}const cs:BulkCoach[]=[];for(let k=1;k<=5;k+=2){const name=text(r[k]),phone=text(r[k+1]);if(!name&&!phone)continue;if(!name||name.length>180||!/^\+?\d{9,15}$/.test(phone.replace(/[ ()-]/g,'')))fail(`${where}: ชื่อและเบอร์โทรครูคนที่ ${(k+1)/2} ไม่ถูกต้อง`);else cs.push({name,phone});}if(cs.length<1)fail(`${where}: ต้องมีครูอย่างน้อย 1 คน`);if(r.slice(7).some(v=>text(v)))fail(`${where}: พบข้อมูลเกินคอลัมน์`);coachMap.set(code,cs);});
 const codes=(individual[0]||[]).slice(3).map(text);const expected=events.filter(e=>e.kind!=='relay').map(e=>e.code);
 if(codes.length!==expected.length||new Set(codes).size!==codes.length||expected.some(c=>!codes.includes(c)))return {entries:[],errors:[...errors,'รหัสคอลัมน์ประเภทบุคคลไม่ตรงกับรายการปัจจุบัน กรุณาดาวน์โหลดเทมเพลตใหม่']};
 if(text(individual[1]?.[0])!=='คำอธิบาย'||codes.some((c,i)=>text(individual[1]?.[i+3])!==byCode.get(c)?.name))return {entries:[],errors:[...errors,'หัวตารางชื่อรายการประเภทบุคคลถูกแก้ไข กรุณาดาวน์โหลดเทมเพลตใหม่']};
 if(text(relay[0]?.[5])&&text(relay[0]?.[5])!==relayNameHeader)return {entries:[],errors:[...errors,'หัวตารางชื่อรายการวิ่งผลัดไม่ถูกต้อง']};
 const identityByName=new Map<string,string>(),identityByCode=new Map<string,string>();
 function player(r:unknown[],start:number,where:string):BulkPlayer|null{
  const prefix=text(r[start]),name=text(r[start+1]),code=text(r[start+2]);
  if(!prefixes.includes(prefix)||name.length<3||name.length>160||/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)/.test(name)||code.length>40){fail(`${where}: ตรวจคำนำหน้า ชื่อ-นามสกุล และรหัสนักเรียน`);return null;}
  const full=prefix+name,key=norm(full);if(identityByName.has(key)&&identityByName.get(key)!==code)fail(`${where}: ชื่อเดียวกันใช้รหัสนักเรียนไม่ตรงกัน`);if(code&&identityByCode.has(code)&&identityByCode.get(code)!==key)fail(`${where}: รหัสนักเรียนเดียวกันใช้ชื่อต่างกัน`);identityByName.set(key,code);if(code)identityByCode.set(code,key);
  return {full_name:full,student_code:code||null};
 }
 const groups=new Map<string,Map<number,BulkPlayer>>();
 function add(code:string,pos:number,p:BulkPlayer,where:string){const e=byCode.get(code)!;const gender=/^(เด็กหญิง|นางสาว)/.test(p.full_name)?'หญิง':'ชาย';const rule=e.gender==='ชาย'||e.gender==='หญิง'?e.gender:e.name.match(/(ชาย|หญิง)\s*$/)?.[1];if(rule&&gender!==rule)fail(`${where}: เพศไม่ตรงกับ ${e.name}`);const g=groups.get(code)||new Map<number,BulkPlayer>();if(g.has(pos))fail(`${where}: ลำดับ ${pos} ซ้ำใน ${e.name}`);else if([...g.values()].some(a=>norm(a.full_name)===norm(p.full_name)||(p.student_code&&a.student_code===p.student_code)))fail(`${where}: นักกีฬาซ้ำใน ${e.name}`);else g.set(pos,p);groups.set(code,g);}
 const seen=new Set<string>();
 individual.slice(2).forEach((r,i)=>{if(!any(r))return;const where=`ประเภทบุคคล แถว ${i+3}`;const p=player(r,0,where);if(!p)return;const key=norm(p.full_name);if(seen.has(key))fail(`${where}: ชื่อนักกีฬาซ้ำ ให้ใช้แถวเดียวต่อคน`);seen.add(key);for(let j=0;j<codes.length;j++){const val=text(r[j+3]);if(!val)continue;if(val!=='1'&&val!=='2'){fail(`${where}: ${codes[j]} ต้องกรอก 1 หรือ 2`);continue;}add(codes[j],Number(val),p,where);}if(r.slice(codes.length+3).some(v=>text(v)))fail(`${where}: พบข้อมูลเกินคอลัมน์`);});
 relay.slice(1).forEach((r,i)=>{if(!any(r.slice(2,5)))return;const where=`วิ่งผลัด แถว ${i+2}`;const code=text(r[0]),pos=Number(text(r[1]));if(byCode.get(code)?.kind!=='relay'||!Number.isInteger(pos)||pos<1||pos>4){fail(`${where}: ตรวจรหัสรายการและลำดับสมาชิก 1–4`);return;}const p=player(r,2,where);if(p)add(code,pos,p,where);if(text(r[5])&&text(r[5])!==byCode.get(code)?.name)fail(`${where}: ชื่อรายการไม่ตรงกับรหัส`);if(r.slice(6).some(v=>text(v)))fail(`${where}: พบข้อมูลเกินคอลัมน์`);});
 for(const [code,group] of groups){const e=byCode.get(code)!;const players=[...group].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);if(e.kind==='relay'?(group.size!==4||[1,2,3,4].some(n=>!group.has(n))):(!group.has(1)||group.size>2)){fail(`${e.name}: ${e.kind==='relay'?'สมาชิกต้องครบลำดับ 1–4':'ต้องมีตัวจริง 1 คน และสำรองได้ 1 คน'}`);continue;}if(e.max!=null&&players.length>e.max){fail(`${e.name}: จำนวนสมาชิกเกินโควตาฐานข้อมูล (${e.max})`);continue;}const coaches=coachMap.get(code)||coachMap.get('ALL');if(!coaches?.length){fail(`${e.name}: ไม่พบครูผู้ควบคุม`);continue;}result.push({event_id:e.id,players,coaches});}
 if(!result.length&&!errors.length)fail('ไม่พบรายการสมัครในไฟล์');
 return {entries:errors.length?[]:result.sort((a,b)=>a.event_id.localeCompare(b.event_id)),errors};
}
