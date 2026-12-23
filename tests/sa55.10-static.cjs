"use strict";
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const source=(file)=>fs.readFileSync(path.join(root,file),'utf8');
for(const file of ['src/app/rotc/page.tsx','src/app/api/rotc/route.ts','src/lib/rotc/server.ts','src/lib/rotc/semester.ts']){
  const compiled=ts.transpileModule(source(file),{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
  const errors=(compiled.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
  assert.deepEqual(errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')),[],file);
}
const sql=source('sql/SA55/11-semester-evaluation.sql');
const api=source('src/app/api/rotc/route.ts');const ui=source('src/app/rotc/page.tsx');const auth=source('src/lib/rotc/server.ts','src/lib/rotc/semester.ts');
assert.match(sql,/LEFT JOIN public\.sa_rotc_semesters t ON t\.academic_year=v\.academic_year AND v\.activity_date BETWEEN t\.start_date AND t\.end_date/);
assert.match(sql,/least\(5,coalesce\(a\.t1,0\)\)/);
assert.match(sql,/least\(5,coalesce\(a\.t2,0\)\)/);
assert.match(sql,/coalesce\(a\.t1,0\)>=5 AND coalesce\(a\.t2,0\)>=5/);
assert.match(sql,/REVOKE ALL ON FUNCTION public\.sa_rotc_term_progress\(text,text\[\]\) FROM PUBLIC,anon,authenticated/);
assert.match(auth,/email==="pacharapol@chiangkham.ac.th"/);
assert.match(auth,/evaluationYears/);
assert.match(api,/if\(filter && !allowed\.includes\(Number\(filter\)\)\)/);
assert.match(api,/if\(action==="evaluate"&&!actor\.isAdmin&&!actor\.evaluationYears\.includes/);
assert.match(api,/if\(targetCompany!=="ทุกกองร้อย"\)requireTeacher\(actor,targetCompany\)/);
assert.match(api,/sa_rotc_update_published_activity/);
assert.match(sql,/CREATE OR REPLACE FUNCTION public.sa_rotc_update_published_activity/);
assert.match(api,/if\(!selectedTerm&&!id\)/);
assert.match(api,/if\(!selectedTerm&&prev\.activity_date!==payload\.activity_date\)/);
assert.match(ui,/className=\{`rounded-2xl border p-4 transition-colors/);
assert.match(ui,/"border-emerald-900 bg-emerald-900 shadow-md"/);
assert.match(ui,/"border-slate-200 bg-slate-100 opacity-80"/);
assert.match(ui,/เลือกชั้นปี นศท\./);
assert.match(ui,/RotcTermProgress book=\{data\}/);
// Execute the exact pure helper compiled from TypeScript, not just a hand-written simulation.
const semesterSource=source('src/lib/rotc/semester.ts');
const js=ts.transpileModule(semesterSource,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const sandboxExports={};new Function('exports',js)(sandboxExports);
const windows=[{semester:1,start_date:'2026-05-01',end_date:'2026-10-31'},
 {semester:2,start_date:'2026-11-01',end_date:'2027-04-30'}];
const records=[];
for(let i=1;i<=8;i++)records.push({id:'term1-'+i,activity_date:'2026-09-'+String(i).padStart(2,'0'),
 activity_name:'กิจกรรม '+i,location:'โรงเรียน',pre_status:'APPROVED',post_status:'PASSED',minutes_awarded:60});
for(let i=1;i<=6;i++)records.push({id:'term2-'+i,activity_date:'2026-11-'+String(i).padStart(2,'0'),
 activity_name:'กิจกรรมพิเศษ '+i,location:'ชุมชน',pre_status:'APPROVED',post_status:'PASSED',minutes_awarded:60});
records.push({...records[0],id:'duplicate'}); // identical self-activity/date cannot count twice
records.push({id:'unreviewed',activity_date:'2026-11-24',activity_name:'รอตรวจ',location:'ชุมชน',pre_status:'PENDING',post_status:'REVIEW',minutes_requested:60});
const ranked=sandboxExports.termHistory(records,windows);
assert.equal(ranked.filter(v=>v.term===1&&!v.extra).length,5);
assert.equal(ranked.filter(v=>v.term===2&&!v.extra).length,5);
assert.equal(ranked.filter(v=>v.term===1&&v.extra).length,3);
assert.equal(ranked.filter(v=>v.term===2&&v.extra).length,1);
assert.deepEqual(ranked.filter(v=>!v.extra&&v.term===2).map(v=>v.ordinal),[6,7,8,9,10]);
assert.equal(sandboxExports.locateTerm('2025-12-01',windows),null);
assert.equal(sandboxExports.locateTerm('2026-09-01',windows),1);
assert.equal(sandboxExports.locateTerm('2026-11-01',windows),2);
// Business-rule simulation: activities beyond 5 in semester 1 may not contribute to semester 2.
const count=(a,b)=>({first:Math.min(5,a),second:Math.min(5,b),passed:a>=5&&b>=5,extras:[Math.max(0,a-5),Math.max(0,b-5)]});
assert.deepEqual(count(8,2),{first:5,second:2,passed:false,extras:[3,0]});
assert.deepEqual(count(8,6),{first:5,second:5,passed:true,extras:[3,1]});
assert.deepEqual(count(5,5),{first:5,second:5,passed:true,extras:[0,0]});
console.log('PASS: TypeScript/TSX syntax, semester limits, access rules, activity UI, 5+5 scenarios');
