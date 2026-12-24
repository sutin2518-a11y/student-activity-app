'use strict';
// SA55.10.17: targeted test; no real database/network calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const apiFile = path.join(process.cwd(), 'src/app/api/teacher/uniform-attendance/route.ts');
const pageFile = path.join(process.cwd(), 'src/app/teacher/uniform/page.tsx');
const api = fs.readFileSync(apiFile, 'utf8');
const page = fs.readFileSync(pageFile, 'utf8');
let checks = 0;
function ok(v, msg) { assert.ok(v, msg); checks++; }
function sourceFunction(name) {
  const ast = ts.createSourceFile(apiFile, api, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  assert.ok(node, `Function ${name} not found`);
  const js = ts.transpileModule(node.getText(ast), {fileName:'function.ts',compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
  return js;
}
function compile(name, params, values) {
  return new Function(...params, sourceFunction(name)+`\nreturn ${name};`)(...values);
}
for (const [file, scriptKind] of [[apiFile, ts.ScriptKind.TS],[pageFile,ts.ScriptKind.TSX]]) {
  const source = fs.readFileSync(file, 'utf8');
  const output = ts.transpileModule(source, {fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.Preserve,module:ts.ModuleKind.ESNext}});
  assert.equal(output.diagnostics?.length ?? 0,0, `${file}: bad syntax`); checks++;
}
ok(api.includes('req.nextUrl.searchParams.get("stats") === "1"'), 'explicit statistics endpoint missing');
ok(page.includes('stats ? "&stats=1" : ""'), 'stats must be user requested');
ok(!page.includes('กำลังโหลดรายชื่อนักเรียนและคำนวณสถิติสะสม'), 'old heavy loading message still present');
ok(page.includes('statsLoaded ? (historyPresentMap[s.id] ?? 0) : null'), 'unknown stats must not show zero');
const detailSrc = sourceFunction('detail');
ok(!detailSrc.includes('all(ctx.db, TABLE'), 'daily detail must not scan old sessions');
let loadedSessions = 0;
const roster = async () => ({students:[{id:'A'},{id:'B'}], unmatched:0, duplicateCollapsed:0, issues:[], units:[]});
const marks = x => x;
const currentSession = async () => ({marks:{A:'มา'},revision:3,updated_at:'2026-12-23T00:00:00Z'});
const d = compile('detail',['roster','currentSession','statusMarks'],[roster,currentSession,marks]);
const pastSessions = [
 {attendance_date:'2026-11-01',marks:{A:'มา',B:'ลา'}},
 {attendance_date:'2026-11-08',marks:{A:'มา',B:'มา'}},
 {attendance_date:'2026-12-23',marks:{A:'ขาด',B:'มา'}},
];
const fetchAll = async (_,table) => { loadedSessions++; assert.equal(table,'sa42_uniform_attendance_sessions');return pastSessions; };
const c = compile('cumulativeStats',['roster','all','TABLE','clean','statusMarks'],[roster,fetchAll,'sa42_uniform_attendance_sessions',x=>String(x),marks]);
(async()=>{
 const daily=await d({year:'2569'}, {id:'activity'}, '2026-12-23',true);
 assert.equal(daily.revision,3);assert.deepEqual(daily.marks,{A:'มา'});assert.equal(daily.statsCalculated,false);assert.equal(loadedSessions,0);checks+=4;
 const result=await c({year:'2569',db:{}},{id:'activity'},'2026-12-23');
 assert.deepEqual(result.historyPresentMap,{A:2,B:2});assert.equal(result.sessionCount,3);assert.equal(result.statsCalculated,true);assert.equal(loadedSessions,1);checks+=4;
 console.log(`SA55.10.17 OK (${checks} checks): daily check-in skips history; on-demand totals count only saved marks.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
