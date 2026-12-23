/* SA55.9 pure read-model contract tests; no Supabase requests or writes. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
let ts;try{ts=require('typescript')}catch{ts=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript');}
const project=path.resolve(__dirname,'..');
const root=path.join(project,'src');
const names=[
 'lib/student-dashboard/types.ts','lib/student-dashboard/normalize.ts',
 'app/api/student/dashboard/route.ts','components/student-dashboard/SummaryCard.tsx',
 'components/student-dashboard/StudentDashboard.tsx','components/student-dashboard/CkwStudentDashboard.tsx','app/student/dashboard/page.tsx',
 'app/ckw-activity/page.tsx','app/ckw-activity/work/[task]/page.tsx','app/student/page.tsx'
];
for(const file of names){const full=path.join(root,file);assert.ok(fs.existsSync(full),`missing ${file}`);
 const text=fs.readFileSync(full,'utf8');const source=ts.createSourceFile(full,text,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 assert.equal(source.parseDiagnostics.length,0,`invalid TypeScript syntax ${file}`);
}
const read=(file)=>fs.readFileSync(path.join(root,file),'utf8');
const js=ts.transpileModule(read('lib/student-dashboard/normalize.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const moduleObj={exports:{}};new Function('module','exports','require',js)(moduleObj,moduleObj.exports,require);
const {uniformApplies,gradeNumber,verdict,overallVerdict,approvedMinutes}=moduleObj.exports;
for(const g of ['1','2','3','ม.1','ม.2','ม.3'])assert.equal(uniformApplies(g),true);
for(const g of ['4','5','6','ม.4','ม.5','ม.6','unknown',''])assert.equal(uniformApplies(g),false);
assert.equal(gradeNumber('ม.2'),2);assert.equal(gradeNumber('5'),5);
assert.equal(verdict('APPROVED'),'NOT_EVALUATED');assert.equal(verdict('PASS'),'PASS');
assert.equal(overallVerdict(['PASS','PENDING']),'UNDETERMINED');
assert.equal(overallVerdict(['PASS','PASS']),'PASS');
assert.equal(overallVerdict(['PASS','FAIL']),'FAIL');
assert.equal(approvedMinutes({status:'PENDING',participated:true,approved_minutes:120}),0);
assert.equal(approvedMinutes({status:'APPROVED',participated:false,approved_minutes:120}),0);
assert.equal(approvedMinutes({status:'APPROVED',participated:true,approved_minutes:90}),90);
assert.equal(approvedMinutes({status:'APPROVED',participated:true,minutes_total:120}),120);
const route=read('app/api/student/dashboard/route.ts');
assert.match(route,/auth\.getUser\(token\)/);assert.match(route,/role\)!=="student"/);
assert.match(route,/\.eq\("student_id_card",card\)/);assert.match(route,/\.eq\("student_card",card\)/);
assert.match(route,/Cache-Control"\:"private, no-store"/);
assert.doesNotMatch(route,/req\.nextUrl\.searchParams\.get\("student/i);
const ui=read('components/student-dashboard/StudentDashboard.tsx');
assert.match(ui,/Memory only/);assert.match(ui,/data\.uniform &&/);
console.log('SA55.9: 10 files parsed, grade 1-3 uniform only, privacy, statuses, minutes and navigation PASS');
