// v33.57.14: workbook parsing is deliberately independent of React/Supabase.
export type BulkEvent={id:string;code:string;name:string;kind:'track'|'field'|'relay';gender:string|null;max:number|null};
export type BulkSchool={id:string;name:string};
export type BulkPlayer={full_name:string;student_code:string|null};
export type BulkCoach={name:string;phone:string};
export type BulkEntry={event_id:string;players:BulkPlayer[];coaches:BulkCoach[]};
export type BulkWorkbook=Record<string,unknown[][]>;
export const sheets={staff:'01 ผู้ควบคุม',individual:'02 ประเภทบุคคล',relay:'03 วิ่งผลัด',guide:'04 รายการและคำแนะนำ'} as const;
export const unifiedSheets={staff:sheets.staff,athletes:'02 ลงทะเบียนนักกีฬา',guide:'03 รายการและคำแนะนำ'} as const;
export const unifiedSlots=6;
// Accept only the complete, unambiguous layout; never silently ignore a second roster.
export function bulkSheetNames(names:readonly string[]):string[]{
 const expected=names.includes(matrixGuide)||names.some(n=>matrixGroups.some(g=>g.name===n))?[sheets.staff,...matrixGroups.map(g=>g.name),matrixGuide]:names.includes(unifiedSheets.athletes)||names.includes(unifiedSheets.guide)?Object.values(unifiedSheets):Object.values(sheets);
 if(names.length!==expected.length||expected.some(n=>!names.includes(n)))throw new Error('ชื่อหรือจำนวนชีตไม่ตรงกับเทมเพลต (แบบใบแยกประเภท 8 ชีต หรือแบบเดิม 3/4 ชีต)');
 return expected;
}
export const prefixes=['เด็กชาย','เด็กหญิง','นาย','นางสาว'];
const text=(v:unknown)=>String(v??'').trim();
const norm=(s:string)=>s.replace(/\s+/g,'');
const any=(r:unknown[])=>r.some(v=>text(v)!=='');
const staffHeader=['รหัสรายการ (ALL = ทุกประเภท)','ชื่อครู 1','โทรศัพท์ 1','ชื่อครู 2','โทรศัพท์ 2','ชื่อครู 3','โทรศัพท์ 3'];
const personHeader=['คำนำหน้า','ชื่อ-นามสกุล','รหัสนักเรียน'];
const relayHeader=['รหัสรายการ','ลำดับสมาชิก',...personHeader];
const relayRoleHeader='สถานะ (อ้างอิง)';
const relayNameHeader='ชื่อรายการแข่งขัน (อ้างอิง)';
export function buildBulkWorkbook(school:BulkSchool,events:BulkEvent[]):BulkWorkbook{
 const indiv=events.filter(e=>e.kind!=='relay');
 return {
  [sheets.staff]:[['รหัสโรงเรียน',school.id],['โรงเรียน',school.name],staffHeader,['ALL','','','','','','']],
  [sheets.individual]:[[...personHeader,...indiv.map(e=>e.code)],[ 'คำอธิบาย','ชื่อและนามสกุล (ไม่ต้องใส่คำนำหน้า)','ถ้ามี (ข้อความ)',...indiv.map(e=>e.name)]],
  [sheets.relay]:[[...relayHeader,relayNameHeader,relayRoleHeader],...events.filter(e=>e.kind==='relay').flatMap(e=>Array.from({length:e.max===6?6:4},(_,i)=>[e.code,i+1,'','','',e.name,i<4?'ตัวจริง':'ตัวสำรอง (ไม่บังคับ)']))],
  [sheets.guide]:[['รหัสรายการ','ชื่อรายการ','ประเภท','เพศ','จำนวนสมาชิกสูงสุดตามระบบ'],...events.map(e=>[e.code,e.name,e.kind==='relay'?'วิ่งผลัด':e.kind==='field'?'ลาน':'ลู่',e.gender||'',e.max??'']),[],['คำแนะนำ'],['ช่องสีเหลืองอ่อน = กรอกได้ / หัวตารางและช่องสีเทา = ล็อกไว้ ห้ามแก้ชื่อชีต'],['ประเภทบุคคล: 1=ตัวจริง 2=ตัวสำรอง ช่องว่าง=ไม่สมัคร'],['ประเภทบุคคล: ตัวจริง 1 คนต่อรายการ สำรองได้ 1 คนเมื่อโควตาฐานข้อมูลรองรับ'],['วิ่งผลัด: กรอกตัวจริง 1–4 ให้ครบ สำรอง 5–6 ไม่บังคับ (หากโควตา 6) ไม่สมัครให้เว้นช่องกรอกทุกแถว'],['ชื่อและรหัสนักเรียนของคนเดิมต้องตรงกันทุกชีต รหัสนักเรียนและโทรศัพท์ให้เก็บแบบข้อความ'],['ครู 1–3 คน: กรอกแถว ALL หรือเพิ่มแถวระบุรหัสรายการเพื่อใช้ครูเฉพาะรายการ'],['ตรวจรายการเดิมก่อนบันทึก ไม่เขียนทับใบสมัครที่มีอยู่'],['ตรวจรุ่นอายุและข้อจำกัดจำนวนรายการต่อนักกีฬาตามระเบียบจริงก่อนยืนยัน'],['ไม่นำเข้าภาพถ่ายหรือแผนการจัดลู่/กลุ่มจากไฟล์นี้']]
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
 return (sheet===sheets.individual||sheet===unifiedSheets.athletes)&&header===dependentHeader[3]&&row>=3&&row<=502&&formula===genderFormula(row);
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
// v33.57.16.3: one roster for track, field and relay; preserve legacy payload / validation.
export const unifiedHeader=[...personHeader,'รุ่นอายุ','เพศ (อัตโนมัติ)',...Array.from({length:unifiedSlots},(_,i)=>[`รายการแข่งขันที่ ${i+1}`,`สถานะที่ ${i+1}`]).flat()];
const unifiedDescription=['คำอธิบาย','ชื่อและนามสกุล (ไม่ต้องใส่คำนำหน้า)','ถ้ามี (ข้อความ)','เลือกรุ่นที่สมัคร','คำนวณจากคำนำหน้า',...Array.from({length:unifiedSlots},()=>['เลือก ลู่ / ลาน / วิ่งผลัด ตามรุ่นอายุและเพศ','ตัวจริง / ตัวสำรอง']).flat()];
export function buildUnifiedWorkbook(school:BulkSchool,events:BulkEvent[]):BulkWorkbook{
 const invalid=events.filter(e=>!eventAge(e)||!eventGender(e));
 if(invalid.length)throw new Error('พบรายการที่ระบุรุ่นอายุหรือเพศไม่ได้: '+invalid.map(e=>e.code).join(', ')+' กรุณาแจ้งผู้ดูแลระบบ');
 const legacy=buildBulkWorkbook(school,events);
 const guide=legacy[sheets.guide].slice(0,events.length+1);
 guide.push([],['คำแนะนำ'],['กรอกชีต 01 และ 02 เท่านั้น ช่องสีเหลืองอ่อนกรอกได้ ห้ามแก้หัวตารางหรือชื่อชีต'],['หนึ่งนักกีฬาต่อแถว เลือกคำนำหน้า รุ่นอายุ และรายการ ลู่ / ลาน / วิ่งผลัด จาก Dropdown เดียว'],['ประเภทบุคคล: ตัวจริง 1 คน และสำรองได้ 1 คนเมื่อโควตารองรับ'],['วิ่งผลัด: ตัวจริง 4 คนให้ครบ สำรอง 0–2 คนตามโควตา ระบบเรียงตัวจริงก่อนสำรองตามลำดับแถว (ไม่ใช่ลำดับการวิ่ง)'],['ไม่สมัครให้เว้นทั้งรายการและสถานะ หากเปลี่ยนรุ่นอายุหรือคำนำหน้า ให้ล้างรายการและสถานะเดิมก่อน'],['หากสมัครต่างรุ่นตามระเบียบหรือมากกว่า 6 รายการ ให้เพิ่มแถวโดยใช้ชื่อและรหัสเดิม ห้ามเลือกรายการซ้ำ'],['6 ช่องเป็นพื้นที่กรอก ไม่ใช่สิทธิ์ลงแข่ง 6 รายการ ตรวจอายุและจำนวนรายการตามระเบียบก่อนส่ง'],['ครู 1–3 คน: แถว ALL หรือกำหนดครูเฉพาะรายการ รหัสนักเรียนและโทรศัพท์เก็บเป็นข้อความ'],['ตรวจข้อมูลเดิมก่อนบันทึก ไม่เขียนทับใบสมัครเดิม ไม่รับรูปถ่ายหรือแผนจัดลู่/กลุ่ม'],['ตรวจลำดับสมาชิกในหน้าสรุปก่อนส่ง ไฟล์เดิมที่เรียงสมาชิกต่างกันอาจต้องตรวจสอบข้อมูลขัดแย้ง'] );
 return {[unifiedSheets.staff]:legacy[sheets.staff],[unifiedSheets.athletes]:[unifiedHeader.slice(),unifiedDescription.slice()],[unifiedSheets.guide]:guide};
}
function parseUnifiedWorkbook(book:BulkWorkbook,school:BulkSchool,events:BulkEvent[]):{entries:BulkEntry[];errors:string[]}{
 const errors:string[]=[];const fail=(s:string)=>{if(errors.length<100)errors.push(s);};
 const rows=book[unifiedSheets.athletes];
 const matches=(a:unknown[]|undefined,b:string[])=>b.every((v,i)=>text(a?.[i])===v)&&!a?.slice(b.length).some(v=>text(v));
 if(!rows||!matches(rows[0],unifiedHeader)||!matches(rows[1],unifiedDescription)||rows.length>502)return {entries:[],errors:['หัวตารางหรือขนาดชีตลงทะเบียนนักกีฬาไม่ถูกต้อง กรุณาดาวน์โหลดเทมเพลตใหม่']};
 const individual=events.filter(e=>e.kind!=='relay'),byLabel=new Map(events.map(e=>[eventLabel(e),e]));
 const byCodeIndex=new Map(individual.map((e,i)=>[e.code,i]));
 const persons=new Map<string,{row:unknown[];selected:Set<string>}>();
 const byStudent=new Map<string,string>();
 const teams=new Map<string,{event:BulkEvent;main:unknown[][];reserve:unknown[][]}>();
 rows.slice(2).forEach((r,i)=>{
  if(!r.some((v,j)=>j!==4&&text(v)))return;
  const where=`ลงทะเบียนนักกีฬา แถว ${i+3}`,prefix=text(r[0]),name=text(r[1]),code=text(r[2]),age=text(r[3]),gender=prefixGender(prefix);
  if(!gender||name.length<3||name.length>160||/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)/.test(name)||code.length>40||!ageGroups.some(a=>a.label===age)){fail(`${where}: ตรวจคำนำหน้า ชื่อ รหัสนักเรียน และรุ่นอายุ`);return;}
  if(r.slice(unifiedHeader.length).some(v=>text(v)))fail(`${where}: พบข้อมูลเกินคอลัมน์`);
  const key=norm(prefix+name);let person=persons.get(key);
  if(person&&text(person.row[2])!==code){fail(`${where}: ชื่อเดียวกันใช้รหัสนักเรียนไม่ตรงกัน`);return;}
  if(code&&byStudent.has(code)&&byStudent.get(code)!==key){fail(`${where}: รหัสนักเรียนเดียวกันใช้ชื่อต่างกัน`);return;}
  if(code)byStudent.set(code,key);
  if(!person){person={row:[prefix,name,code,...individual.map(()=> '')],selected:new Set()};persons.set(key,person);}
  let selections=0;
  for(let slot=0;slot<unifiedSlots;slot++){
   const label=text(r[5+slot*2]),role=text(r[6+slot*2]);if(!label&&!role)continue;selections++;
   const e=byLabel.get(label);
   if(!e||!roleLabels.includes(role)){fail(`${where}: ตรวจรายการที่ ${slot+1} และสถานะตัวจริง/สำรอง`);continue;}
   if(eventAge(e)!==age||eventGender(e)!==gender){fail(`${where}: ${e.name} ไม่ตรงกับรุ่นอายุหรือเพศที่เลือก`);continue;}
   const reserve=role===roleLabels[1];
   if(reserve&&(e.kind==='relay'?e.max!==6:e.max===1)){fail(`${where}: ${e.name} ไม่รองรับตัวสำรอง`);continue;}
   if(person.selected.has(e.code)){fail(`${where}: นักกีฬาคนเดิมเลือกรายการ ${e.name} ซ้ำ`);continue;}
   person.selected.add(e.code);
   if(e.kind==='relay'){
    const team=teams.get(e.code)||{event:e,main:[],reserve:[]};
    (reserve?team.reserve:team.main).push([prefix,name,code]);teams.set(e.code,team);
   }else{const index=byCodeIndex.get(e.code);if(index!==undefined)person.row[index+3]=reserve?'2':'1';}
  }
  if(!selections)fail(`${where}: ยังไม่ได้เลือกรายการแข่งขัน`);
 });
 const legacy=buildBulkWorkbook(school,events);
 legacy[sheets.staff]=book[unifiedSheets.staff];
 legacy[sheets.individual].push(...[...persons.values()].filter(p=>any(p.row.slice(3))).map(p=>p.row));
 legacy[sheets.relay]=[legacy[sheets.relay][0]];
 for(const {event,main,reserve} of teams.values()){
  if(main.length!==4||reserve.length>(event.max===6?2:0)){fail(`${event.name}: ต้องมีตัวจริง 4 คน และสำรองไม่เกิน ${event.max===6?2:0} คน (พบตัวจริง ${main.length} สำรอง ${reserve.length})`);continue;}
  [...main,...reserve].forEach((p,i)=>legacy[sheets.relay].push([event.code,i+1,...p,event.name,i<4?'ตัวจริง':'ตัวสำรอง (ไม่บังคับ)']));
 }
 if(errors.length)return {entries:[],errors};
 return parseBulkWorkbook(legacy,school,events);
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
// v33.57.16.4: official age/sex matrix. Six rosters, fixed event codes from live catalog.
export const matrixGuide='08 คำแนะนำและระเบียบ';
export const matrixGroups=ageGroups.flatMap((age,i)=>['ชาย','หญิง'].map((gender,j)=>({name:`0${2+i*2+j} ${age.key==='OPEN'?'ไม่จำกัดอายุ':age.key.slice(1)+' ปี'} ${gender}`,age:age.label,gender})));
export const matrixFirst=6,matrixLast=45;
const official13=['วิ่ง 60 เมตร','วิ่ง 100 เมตร','วิ่ง 300 เมตร','วิ่ง 600 เมตร','วิ่งผลัด 4×100 เมตร','วิ่งผลัด 4×300 เมตร','กระโดดไกล'];
const officialOther=['วิ่ง 100 เมตร','วิ่ง 200 เมตร','วิ่ง 400 เมตร','วิ่ง 800 เมตร','วิ่ง 1,500 เมตร','วิ่งผลัด 4×100 เมตร','วิ่งผลัด 4×400 เมตร','ทุ่มน้ำหนัก','กระโดดไกล','เขย่งก้าวกระโดด'];
const eventKey=(s:string)=>s.replace(/^กรีฑา\s*/,'').replace(/\s*(ไม่เกิน\s*(13|15)\s*ปี|ไม่จำกัด\s*อายุ)\s*(ชาย|หญิง)\s*$/,'').replace(/ผลัด/g,'').replace(/[xX×]/g,'x').replace(/[\s,]/g,'');
export function matrixCatalog(events:BulkEvent[]){
 const used=new Set<string>();
 if(new Set(events.map(e=>e.code)).size!==events.length||new Set(events.map(e=>e.id)).size!==events.length)throw new Error('รายการแข่งขันมีรหัสซ้ำ กรุณาแจ้งผู้ดูแลระบบ');
 const groups=matrixGroups.map(g=>({...g,columns:(g.age===ageGroups[0].label?official13:officialOther).map(title=>{
  const found=events.filter(e=>eventAge(e)===g.age&&eventGender(e)===g.gender&&eventKey(e.name)===eventKey(title));
  const kind=title.includes('ผลัด')?'relay':title.startsWith('วิ่ง')?'track':'field';
  if(found.length!==1||found[0].kind!==kind)throw new Error(`${g.name}: ไม่พบรายการที่ตรงกับระเบียบเพียงหนึ่งรายการ (${title}) กรุณาแจ้งผู้ดูแลระบบ`);
  const event=found[0]; if(kind==='relay'&&event.max!==6)throw new Error(`${event.name}: โควตาวิ่งผลัดยังไม่ใช่ 6 คน กรุณาตรวจ SQL 088`);
  if(kind!=='relay'&&event.max!=null&&![1,2].includes(event.max))throw new Error(`${event.name}: โควตาไม่ตรงกับประเภทบุคคล`);
  used.add(event.code);return {title,event};
 })}));
 if(used.size!==events.length)throw new Error('พบรายการนอกระเบียบในฐานข้อมูล กรุณาตรวจสอบรายการแข่งขันก่อนดาวน์โหลด');
 return groups;
}
const matrixTitle=(g:typeof matrixGroups[number])=>`ใบแยกประเภทกรีฑา · ${g.age} ${g.gender}`;
const matrixInstruction='1 = ตัวจริง / 2 = ตัวสำรอง / ว่าง = ไม่สมัคร · กรอกชื่อคนละครั้ง';
export function buildOfficialMatrixWorkbook(school:BulkSchool,events:BulkEvent[]):BulkWorkbook{
 const legacy=buildBulkWorkbook(school,events),out:BulkWorkbook={[sheets.staff]:legacy[sheets.staff]};
 for(const g of matrixCatalog(events)){
  const rows:unknown[][]=[[matrixTitle(g)],['โรงเรียน',school.name],[matrixInstruction],[...personHeader,...g.columns.map(c=>c.title)],['รหัสรายการ','','',...g.columns.map(c=>c.event.code)]];
  for(let r=matrixFirst;r<=matrixLast;r++)rows.push([]);
  rows.push(['จำนวนตัวจริง'],['จำนวนตัวสำรอง'],['ผลตรวจสอบ']);out[g.name]=rows;
 }
 out[matrixGuide]=[...legacy[sheets.guide].slice(0,events.length+1),[],['คำแนะนำและระเบียบ ภูลังกาเกมส์ ครั้งที่ 30'],['กรอกชีต 01 และเฉพาะชีตรุ่นอายุ/เพศที่สมัคร (02–07) ไม่สมัครให้เว้นว่าง'],['1 = ตัวจริง, 2 = ตัวสำรอง, ว่าง = ไม่สมัคร; บุคคลตัวจริง 1 สำรองได้ 1 ตามโควตา'],['วิ่งผลัดตัวจริง 4 คน สำรอง 0–2 คน เรียงตามแถว ไม่ใช่ลำดับการวิ่ง'],['นักกีฬาแข่งขันได้ไม่จำกัดประเภท แต่เลือกแข่งขันเพียงรุ่นเดียว; รุ่นเล็กขึ้นรุ่นสูงได้ตามระเบียบ'],['รุ่น 13 ปี เกิด พ.ศ. 2556–2557; รุ่น 15 ปี เกิด พ.ศ. 2554–2555; ครูตรวจคุณสมบัติก่อนส่ง'],['เมื่อส่งบัญชีแยกประเภทฉบับสุดท้ายแล้ว ห้ามเพิ่มผู้เข้าแข่งขัน ตามข้อ 3.7'],['ไฟล์นี้เพิ่มใบสมัครใหม่เท่านั้น ไม่เขียนทับใบสมัครเดิม; ตรวจข้อมูลเดิมก่อนยืนยัน'],['อ้างอิง: ระเบียบการแข่งขันกรีฑา ครั้งที่ 30 หน้า 1–2 และโปรแกรมแก้ไข 25 พ.ย. 2569']];
 return out;
}
export function matrixSummaryFormula(address:string,relay:boolean,maxReserve:number){
 const m=address.match(/^([D-M])(46|47|48)$/);if(!m)return '';
 const c=m[1],r=Number(m[2]),range=`${c}${matrixFirst}:${c}${matrixLast}`;
 if(r===46||r===47)return `COUNTIF(${range},${r===46?1:2})`;
 return `IF(AND(${c}46=0,${c}47=0),"ไม่ส่ง",IF(AND(${c}46=${relay?4:1},${c}47<=${maxReserve}),"ครบ","ตรวจสอบ"))`;
}
export function isAllowedMatrixFormula(sheet:string,address:string,formula:unknown,events:BulkEvent[]){
 if(!matrixGroups.some(g=>g.name===sheet))return false;
 const m=address.match(/^([D-M])(46|47|48)$/);if(!m)return false;
 const g=matrixCatalog(events).find(g=>g.name===sheet),e=g?.columns[m[1].charCodeAt(0)-68]?.event;
 return !!e&&formula===matrixSummaryFormula(address,e.kind==='relay',e.kind==='relay'?2:e.max===1?0:1);
}
// Check one competition age group per athlete in the uploaded file (also for older layouts).
export function validateBulkAgeGroups(entries:BulkEntry[],events:BulkEvent[]):string[]{
 const ages=new Map<string,string>(),byId=new Map(events.map(e=>[e.id,e]));const errors=new Set<string>();
 for(const entry of entries){const e=byId.get(entry.event_id),age=e&&eventAge(e);if(!age)continue;for(const p of entry.players){for(const key of ['name:'+norm(p.full_name.replace(/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)/,'')),...(p.student_code?['code:'+p.student_code]:[])]){const before=ages.get(key);if(before&&before!==age)errors.add(`${p.full_name}: พบหลายรุ่นอายุ (${before} / ${age}) กรุณาเลือกเพียงรุ่นเดียว`);else ages.set(key,age);}}}
 return [...errors].slice(0,100);
}
function parseOfficialMatrixWorkbook(book:BulkWorkbook,school:BulkSchool,events:BulkEvent[]):{entries:BulkEntry[];errors:string[]}{
 const errors:string[]=[];const fail=(s:string)=>{if(errors.length<100)errors.push(s);};
 let expected:BulkWorkbook,groups:ReturnType<typeof matrixCatalog>;
 try{bulkSheetNames(Object.keys(book));expected=buildOfficialMatrixWorkbook(school,events);groups=matrixCatalog(events);}catch(e){return {entries:[],errors:[e instanceof Error?e.message:String(e)]};}
 const legacy=buildBulkWorkbook(school,events);legacy[sheets.staff]=book[sheets.staff];legacy[sheets.relay]=[legacy[sheets.relay][0]];
 const indiv=events.filter(e=>e.kind!=='relay'),indices=new Map(indiv.map((e,i)=>[e.code,i]));
 const teams=new Map<string,{event:BulkEvent;main:unknown[][];reserve:unknown[][]}>();
 const names=new Set<string>(),codes=new Set<string>();
 const equal=(a:unknown[]|undefined,b:unknown[])=>b.every((v,i)=>text(a?.[i])===text(v))&&!a?.slice(b.length).some(v=>text(v));
 for(const g of groups){const rows=book[g.name],ref=expected[g.name],width=3+g.columns.length;
  if(!rows||rows.length>48||ref.slice(0,5).some((r,i)=>!equal(rows[i],r))){fail(`${g.name}: หัวตาราง รหัสรายการ หรือโรงเรียนไม่ตรงกับเทมเพลต`);continue;}
  for(let i=45;i<48;i++){if(text(rows[i]?.[0])!==text(ref[i][0])||rows[i]?.slice(1,3).some(v=>text(v))||rows[i]?.slice(width).some(v=>text(v)))fail(`${g.name}: แถวสรุปถูกแก้ไข`);}
  for(let r=matrixFirst;r<=matrixLast;r++){const row=rows[r-1]||[];if(!any(row))continue;
   const where=`${g.name} แถว ${r}`,prefix=text(row[0]),name=text(row[1]),code=text(row[2]),key=norm(prefix+name);
   if(prefixGender(prefix)!==g.gender||name.length<3||name.length>160||/^(เด็กชาย|เด็กหญิง|นาย|นางสาว)/.test(name)||code.length>40){fail(`${where}: ตรวจคำนำหน้า ชื่อ และรหัสนักเรียนให้ตรงกับชีต`);continue;}
   if(names.has(key)||(code&&codes.has(code))){fail(`${where}: นักกีฬาซ้ำหรืออยู่หลายชีต ให้กรอกคนละครั้งในรุ่นที่เลือกแข่งขัน`);continue;}names.add(key);if(code)codes.add(code);
   if(row.slice(width).some(v=>text(v)))fail(`${where}: พบข้อมูลเกินคอลัมน์`);
   const p=[prefix,name,code],target=[...p,...indiv.map(()=> '')];let selections=0;
   g.columns.forEach(({event:e},i)=>{const v=text(row[i+3]);if(!v)return;selections++;if(v!=='1'&&v!=='2'){fail(`${where}: ${e.name} ต้องกรอก 1 หรือ 2`);return;}
    if(v==='2'&&e.max===1){fail(`${where}: ${e.name} ไม่รองรับสำรองตามโควตาระบบ`);return;}
    if(e.kind==='relay'){let team=teams.get(e.code);if(!team){team={event:e,main:[],reserve:[]};teams.set(e.code,team);} (v==='1'?team.main:team.reserve).push(p);}
    else {const j=indices.get(e.code);if(j!==undefined)target[j+3]=v;}
   });
   if(!selections)fail(`${where}: ยังไม่ได้เลือกรายการแข่งขัน`);
   if(any(target.slice(3)))legacy[sheets.individual].push(target);
  }
 }
 for(const {event,main,reserve} of teams.values()){if(main.length!==4||reserve.length>2){fail(`${event.name}: ต้องมีตัวจริง 4 คน สำรองไม่เกิน 2 คน (พบ ${main.length}/${reserve.length})`);continue;}[...main,...reserve].forEach((p,i)=>legacy[sheets.relay].push([event.code,i+1,...p,event.name,i<4?'ตัวจริง':'ตัวสำรอง (ไม่บังคับ)']));}
 if(errors.length)return {entries:[],errors};
 const parsed=parseBulkWorkbook(legacy,school,events);const ages=validateBulkAgeGroups(parsed.entries,events);
 return ages.length?{entries:[],errors:ages}:parsed;
}

export function parseBulkWorkbook(book:BulkWorkbook,school:BulkSchool,events:BulkEvent[]):{entries:BulkEntry[];errors:string[]}{
 if(Object.keys(book).some(n=>n===matrixGuide||matrixGroups.some(g=>g.name===n)))return parseOfficialMatrixWorkbook(book,school,events);
 const errors:string[]=[];const fail=(s:string)=>{if(errors.length<100)errors.push(s);};
 if(Object.keys(book).some(n=>n===unifiedSheets.athletes||n===unifiedSheets.guide)){
  try{bulkSheetNames(Object.keys(book));}catch(e){return {entries:[],errors:[e instanceof Error?e.message:String(e)]};}
  return parseUnifiedWorkbook(book,school,events);
 }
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
 if((text(relay[0]?.[5])&&text(relay[0]?.[5])!==relayNameHeader)||(text(relay[0]?.[6])&&text(relay[0]?.[6])!==relayRoleHeader))return {entries:[],errors:[...errors,'หัวตารางชื่อรายการวิ่งผลัดไม่ถูกต้อง']};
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
 relay.slice(1).forEach((r,i)=>{if(!any(r.slice(2,5)))return;const where=`วิ่งผลัด แถว ${i+2}`;const code=text(r[0]),pos=Number(text(r[1]));if(byCode.get(code)?.kind!=='relay'||!Number.isInteger(pos)||pos<1||pos>(byCode.get(code)?.max===6?6:4)){fail(`${where}: ตรวจรหัสรายการและลำดับสมาชิก 1–6 ตามโควตา`);return;}const p=player(r,2,where);if(p)add(code,pos,p,where);if(text(r[5])&&text(r[5])!==byCode.get(code)?.name)fail(`${where}: ชื่อรายการไม่ตรงกับรหัส`);if(text(r[6])&&text(r[6])!==(pos<=4?'ตัวจริง':'ตัวสำรอง (ไม่บังคับ)'))fail(`${where}: สถานะไม่ตรงกับลำดับสมาชิก`);if(r.slice(7).some(v=>text(v)))fail(`${where}: พบข้อมูลเกินคอลัมน์`);});
 for(const [code,group] of groups){const e=byCode.get(code)!;const players=[...group].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);if(e.kind==='relay'?(group.size<4||group.size>6||Array.from({length:group.size},(_,i)=>i+1).some(n=>!group.has(n))):(!group.has(1)||group.size>2)){fail(`${e.name}: ${e.kind==='relay'?'ตัวจริงต้องครบ 1–4 และสำรอง 5–6 ต้องเรียงต่อกัน':'ต้องมีตัวจริง 1 คน และสำรองได้ 1 คน'}`);continue;}if(e.max!=null&&players.length>e.max){fail(`${e.name}: จำนวนสมาชิกเกินโควตาฐานข้อมูล (${e.max})`);continue;}const coaches=coachMap.get(code)||coachMap.get('ALL');if(!coaches?.length){fail(`${e.name}: ไม่พบครูผู้ควบคุม`);continue;}result.push({event_id:e.id,players,coaches});}
 if(!result.length&&!errors.length)fail('ไม่พบรายการสมัครในไฟล์');
 return {entries:errors.length?[]:result.sort((a,b)=>a.event_id.localeCompare(b.event_id)),errors};
}
