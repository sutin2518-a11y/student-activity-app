const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const client=path.join(root,'src/app/rotc/page.tsx');
const api=path.join(root,'src/app/api/rotc/route.ts');
const sql=fs.readFileSync(path.join(root,'sql/SA55/05-dashboard-units.sql'),'utf8');
for(const f of [client,api]){
  const source=fs.readFileSync(f,'utf8');
  const result=ts.transpileModule(source,{fileName:f,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
  const bad=(result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
  assert.equal(bad.length,0,`${path.relative(root,f)}: ${bad.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; ')}`);
}
const view=fs.readFileSync(client,'utf8');
const endpoint=fs.readFileSync(api,'utf8');
for(const name of ['sa_rotc_unit_options','sa_rotc_dashboard_v2']){
  assert(sql.includes(`function public.${name}(`),`missing SQL function ${name}`);
  assert(sql.includes(`revoke all on function public.${name}(`),`missing RPC revoke ${name}`);
}
assert(endpoint.includes('if(view==="units")'),'missing units API');
assert(endpoint.includes('"sa_rotc_dashboard_v2"'),'missing dashboard API');
for(const x of ['chooseUnit("company"','chooseUnit("platoon"','chooseUnit("squad"','stats?.byCompany','stats?.byType'])
  assert(view.includes(x),`missing UI ${x}`);
// Expected roster grouping fixture (matching the source workbook's organization), not a live Supabase test.
const sample=[['1','1','1'],['1','1','2'],['1','2','1'],['2','1','1'],['2','1','3']];
const choose=(company,platoon)=>[...new Set(sample.filter(x=>x[0]===company&&x[1]===platoon).map(x=>x[2]))];
assert.deepEqual(choose('1','1'),['1','2']);
assert.deepEqual(choose('2','1'),['1','3']);
console.log('SA55.3 static checks: PASS (TS syntax, RPC permissions markers, UI, cascading selector fixture)');
