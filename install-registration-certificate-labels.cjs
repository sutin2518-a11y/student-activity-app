// Only update explanatory text in the current central numbering component.
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(process.cwd(), 'src/components/group-sports/OfficialCertificateNumbering.tsx');
const original = fs.readFileSync(file, 'utf8');
let updated = original;
const replacements = [
 ['ระบบจะออกเกียรติบัตรรางวัลและเข้าร่วมตามทะเบียนในรายการที่ประกาศผลแล้ว โดยไม่เปลี่ยนเลขเดิม','ระบบจะออกเกียรติบัตรตามทะเบียนนักกีฬาและผู้ควบคุมทุกประเภทกีฬา รวมผู้ไม่มีผลรางวัล โดยไม่เปลี่ยนเลขเดิม'],
 ['เมื่อเปิด ระบบจัดสรรเลขให้รางวัลและผู้เข้าร่วมในรายการที่ประกาศผลแล้วอัตโนมัติ','เมื่อเปิด ระบบจัดสรรเลขให้รางวัลและผู้เข้าร่วมตามทะเบียนที่ยังใช้งานอยู่ทุกประเภทกีฬาอัตโนมัติ'],
 ['เกียรติบัตรเข้าร่วม: ใช้ทะเบียนนักกีฬาและผู้ควบคุม ไม่ต้องรับรองทีละคน ไม่ออกซ้ำกับรางวัล','เกียรติบัตรเข้าร่วม: ใช้ทะเบียนนักกีฬา (รวมตัวสำรอง) และผู้ควบคุม ไม่ต้องรับรองทีละคน ไม่ออกซ้ำกับรางวัล'],
 ["การเปิดปัจจุบัน: {auto.include_participation?'รวมเข้าร่วมที่เผยแพร่':'เฉพาะรางวัล'} · รายการที่ประกาศผลแล้ว", "การเปิดปัจจุบัน: {auto.include_participation?'รวมเข้าร่วมตามทะเบียน':'เฉพาะรางวัล'}"],
 ['ทะเบียนเลขอัตโนมัติ v33.59.4L.4','ทะเบียนเลขอัตโนมัติ v33.59.4L.6'],
];
for(const [before,after] of replacements){
 if(updated.includes(after)) continue;
 if(!updated.includes(before)) throw new Error('STOP: current file differs; no file modified: '+before);
 updated=updated.replace(before,after);
}
if(updated!==original) fs.writeFileSync(file,updated,'utf8');
console.log('READY_REGISTERED_CERT_UI_594L6');
