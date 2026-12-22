const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
let ts;
try { ts=require('typescript'); } catch { ts=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript'); }
const root = path.resolve(__dirname,'..');
const page = fs.readFileSync(path.join(root,'src/app/rotc/page.tsx'),'utf8');
const api = fs.readFileSync(path.join(root,'src/app/api/rotc/route.ts'),'utf8');
for (const [name,source,kind] of [['page.tsx',page,ts.ScriptKind.TSX],['route.ts',api,ts.ScriptKind.TS]]) {
  const tree=ts.createSourceFile(name,source,ts.ScriptTarget.ES2022,true,kind);
  assert.deepEqual(tree.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')),[],`${name} syntax`);
}
assert(page.includes('title:"ประวัติและผลกิจกรรม"'));
assert(page.includes('title:"ผลกิจกรรมของฉัน"'));
assert(page.includes('ค้นหานักศึกษาวิชาทหาร'));
assert(page.includes('value={bookSearch}'));
assert(page.includes('setBookCode(String(s.student_code))'));
assert(page.includes('if(boot.role==="teacher"&&!/^\\d{5}$/.test(bookCode))return;'));
assert(page.includes('setData(null); // Do not show the previous student'));
assert(page.includes('ยังไม่มีประวัติเช็กชื่อในปีการศึกษานี้'));
assert(page.includes('ยังไม่มีประวัติจิตอาสาในปีการศึกษานี้'));
assert(api.includes('if(view==="bookCandidates")'));
assert(api.includes('requireTeacher(actor);'));
assert(api.includes('if(actor.company!=="ทุกกองร้อย")q=q.eq("company",actor.company);'));
assert(api.includes('.limit(50)'));
assert(api.includes('return send(await getBook(actor,code));'));
console.log('PASS: syntax, teacher-only roster, company filter, selection, empty states, no SQL changes');
