const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function source(name){return fs.readFileSync(path.join(root,name),'utf8');}
function compile(name){const r=ts.transpileModule(source(name),{fileName:name,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);return r.outputText;}
const mod={exports:{}};new Function('require','module','exports',compile('src/lib/sa-club-evaluation-bulk.ts'))(require,mod,mod.exports);
const {buildPassAllDraft}=mod.exports;
const rows=[{student_id:'1'},{student_id:'2'},{student_id:'3'},{student_id:'4'}];
const current=Object.freeze({'1':'PASS','2':'FAIL','3':'PENDING','outside':'FAIL'});
assert.equal(buildPassAllDraft(rows,current,false,false),null);
assert.equal(buildPassAllDraft(rows,current,true,true),null);
assert.equal(buildPassAllDraft([],current,true,false),null);
const draft=buildPassAllDraft(rows,current,true,false);
assert.deepEqual(draft,{results:{'1':'PASS','2':'PASS','3':'PASS','4':'PASS',outside:'FAIL'},total:4,changed:3,failed:1});
assert.equal(current['2'],'FAIL');
assert.equal(buildPassAllDraft(rows,draft.results,true,false),null);
assert.equal(buildPassAllDraft([...rows,rows[1]],current,true,false).total,4);
const page='src/app/teacher/club/evaluation/page.tsx';compile(page);
const ui=source(page);const fn=ui.slice(ui.indexOf('  function passAll(){'),ui.indexOf('  const visible='));
assert.ok(fn.includes('buildPassAllDraft(report.rows,results,report.canEdit,saving)'));
assert.ok(fn.indexOf('window.confirm')<fn.indexOf('setResults(draft.results)'));
assert.ok(!fn.includes('request(')&&!fn.includes('save()')&&!fn.includes('fetch('));
assert.ok(ui.includes('{report.canEdit&&<div className="flex flex-wrap items-center gap-2"><button type="button" disabled={!passAllAvailable} onClick={passAll}'));
assert.ok(ui.includes('disabled={!report.canEdit||saving}'));
assert.ok(ui.includes('revision:report.revision,confirmed:true,results:report.rows.map'));
console.log('PASS_SA39D1_BULK_PASS_MOCK');
