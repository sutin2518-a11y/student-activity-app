const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
let ts;try{ts=require('typescript');}catch{ts=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript');}
const root=path.join(__dirname,'..');
const page=fs.readFileSync(path.join(root,'src/app/rotc/page.tsx'),'utf8');
const api=fs.readFileSync(path.join(root,'src/app/api/rotc/route.ts'),'utf8');
const sql=fs.readFileSync(path.join(root,'sql/SA55/09-sa557-review-audit.sql'),'utf8');
for(const [name,source] of [['page.tsx',page],['api/route.ts',api]]){
 const out=ts.transpileModule(source,{fileName:name,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
 const problems=(out.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
 assert.equal(problems.length,0,`${name}: ${problems.map(x=>ts.flattenDiagnosticMessageText(x.messageText,'\n'))}`);
}
assert(page.includes('เลือกทั้งหมดในหน้านี้'), 'select-all current page missing');
assert(page.includes('selectableIds.length'), 'select-all count missing');
assert(page.includes('updateSelectionOnPage(p,selectableIds,e.target.checked)'), 'select all must use scoped helper');
const selectSource=fs.readFileSync(path.join(root,'src/lib/rotc/bulk-select.ts'),'utf8');
assert(selectSource.includes('r.pre_status==="PENDING"'), 'select-all must exclude already-reviewed');
assert(page.includes('setChosen([]); // selections never survive refetch'), 'clear stale selections missing');
assert(page.includes('disabled={!chosen.length||busyAction||loading}'), 'bulk actions must be disabled when empty');
assert(page.includes('useEffect(()=>{if(selectAllRef.current)selectAllRef.current.indeterminate'), 'partial selection marker missing');
for(const a of ['instructors','reviewAudit','correctReview','saveInstructor'])assert(api.includes(a),`missing API ${a}`);
assert(api.includes('if(!actor.isAdmin)throw new RotcError'), 'admin check missing');
assert(api.includes('await volunteer(actor,id)'), 'audit authorization missing');
assert(sql.includes('for update;'), 'correction must lock row');
assert(sql.includes('previous.updated_at is distinct from p_expected_updated_at'), 'optimistic concurrency missing');
assert(sql.includes('insert into public.sa_rotc_review_audit'), 'correction history missing');
assert(sql.includes('revoke all on function'), 'prevent browser direct writes');
assert(page.includes('RotcStudentDashboard'), 'student dashboard missing');
assert(page.includes('📗 ดาวน์โหลด Excel (.xlsx)'), 'xlsx missing');
assert(page.includes('🖨️ พิมพ์ / บันทึก PDF'), 'print missing');
console.log('SA55.7 source syntax, bulk selection safety, dashboard, admin, audit, report checks PASS');

// Execute the actual pure selector compiled to CommonJS; no UI mocks required.
const mod={exports:{}}; const out=ts.transpileModule(selectSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
new Function('module','exports',out.outputText)(mod,mod.exports);
const {pendingIdsOnPage,updateSelectionOnPage}=mod.exports;
const visible=[{id:'a',pre_status:'PENDING'},{id:'b',pre_status:'APPROVED'},{id:'c',pre_status:'PENDING'},{id:'a',pre_status:'PENDING'}];
assert.deepEqual(pendingIdsOnPage(visible),['a','c'],'only current pending, unique');
assert.deepEqual(updateSelectionOnPage(['hidden'],['a','c'],true),['hidden','a','c'],'select all preserves unrelated IDs without duplicates');
assert.deepEqual(updateSelectionOnPage(['hidden','a','c'],['a','c'],false),['hidden'],'unselect only current page');
console.log('Bulk selection behavior tests PASS');
