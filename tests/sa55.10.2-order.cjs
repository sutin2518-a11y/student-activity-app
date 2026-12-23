'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const source=file=>fs.readFileSync(path.join(root,file),'utf8');
for(const file of ['src/app/rotc/page.tsx','src/app/api/rotc/route.ts','src/lib/rotc/semester.ts']){
  const transpile=ts.transpileModule(source(file),{fileName:file,reportDiagnostics:true,
    compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
  const errors=(transpile.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error);
  assert.equal(errors.length,0,`${file}: ${errors.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join('; ')}`);
}
const js=ts.transpileModule(source('src/lib/rotc/semester.ts'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const exportsObj={};new Function('exports',js)(exportsObj);
const {termHistory}=exportsObj;
function make(i,date='2026-09-10'){
  return {id:`${String(i).padStart(4,'0')}`,activity_date:date,
    activity_name:`บริการชุมชน ${i}`,location:'โรงเรียน',created_at:`2026-09-${String(i%28+1).padStart(2,'0')}T01:00:00Z`,
    pre_status:'APPROVED',post_status:'PASSED',minutes_awarded:60};
}
function expect(n,one,two,extra){
  const rows=Array.from({length:n},(_,i)=>make(i+1,`2026-09-${String(i+1).padStart(2,'0')}`));
  const hist=termHistory(rows);
  assert.equal(hist.length,n);
  assert.equal(hist.filter(r=>r.term===1).length,one);
  assert.equal(hist.filter(r=>r.term===2).length,two);
  assert.equal(hist.filter(r=>r.term==='extra').length,extra);
  assert.deepEqual(hist.map(r=>r.ordinal),Array.from({length:n},(_,i)=>i+1));
}
expect(0,0,0,0);
expect(4,4,0,0);
expect(5,5,0,0);
expect(6,5,1,0);
expect(7,5,2,0);
expect(10,5,5,0); // ALL performed in term-1 calendar: 6-10 MUST count as term 2.
expect(12,5,5,2);
expect(24,5,5,14);
// Chronological ordering independent of insertion / approval order.
const mixed=[make(1,'2026-10-10'),make(2,'2026-06-05'),make(3,'2026-09-01')];
assert.deepEqual(termHistory(mixed).map(x=>x.row.id),['0002','0003','0001']);
// Approved + evidence PASSED + nonzero earned minutes only.
const rows=[make(1),{...make(2),post_status:'REVIEW'},{...make(3),pre_status:'PENDING'},
  {...make(4),minutes_awarded:0},make(5)];
assert.equal(termHistory(rows).length,2);
// duplicate activity_id (same announcement) and matching self-activity cannot count twice in one year
const dup=[{...make(1),activity_id:'uuid-a'},{...make(2),activity_id:'uuid-a'},
  {...make(3),activity_name:'กวาดถนน',location:'ที่เดิม'},
  {...make(4),activity_name:'กวาดถนน',location:'ที่เดิม'}];
assert.equal(termHistory(dup).length,2);
const sql=source('sql/SA55/13-evaluation-by-activity-order.sql');
assert.match(sql,/CREATE OR REPLACE FUNCTION public\.sa_rotc_term_progress\(p_year text,p_codes text\[\]\)/);
assert.match(sql,/row_number\(\) OVER \(PARTITION BY a\.student_code/);
assert.match(sql,/activity_no BETWEEN 1 AND 5/);
assert.match(sql,/activity_no BETWEEN 6 AND 10/);
assert.match(sql,/activity_no > 10/);
assert.doesNotMatch(sql,/sa_rotc_semesters/); // No term-date dependency.
assert.match(sql,/REVOKE ALL ON FUNCTION public\.sa_rotc_term_progress\(text,text\[\]\) FROM PUBLIC,anon,authenticated/);
assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.sa_rotc_term_progress\(text,text\[\]\) TO service_role/);
const api=source('src/app/api/rotc/route.ts');
assert.match(api,/sa_rotc_term_progress/);
assert.doesNotMatch(api,/termWindows/);
assert.match(api,/sa_rotc_update_published_activity/); // Preserve SA55.10 changes.
assert.match(api,/type RotcTermProgress=\{student_code:string;year_passed:boolean;/); // Preserve SA55.10.1 fix.
const ui=source('src/app/rotc/page.tsx');
assert.match(ui,/ลำดับ 11 เป็นต้นไป/);
assert.match(ui,/เกณฑ์ตามลำดับกิจกรรม/);
assert.match(ui,/"border-emerald-900 bg-emerald-900 shadow-md"/); // No announcement style regressions.
assert.match(ui,/"border-slate-200 bg-slate-100 opacity-80"/);
console.log('PASS SA55.10.2: TS/TSX syntax + 0,4,5,6,7,10,12,24 activities + ordering, dedup, eligibility + SQL/security/UI regression checks');
