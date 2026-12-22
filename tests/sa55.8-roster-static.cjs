const fs=require('fs');
const path=require('path');
const assert=require('node:assert/strict');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const files=[
  'src/app/rotc/page.tsx',
  'src/app/api/rotc/route.ts',
];
for(const f of files){
  const source=fs.readFileSync(path.join(root,f),'utf8');
  const result=ts.transpileModule(source,{fileName:f,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.equal(result.diagnostics?.length,0,`${f} has a syntax error`);
}
const page=fs.readFileSync(path.join(root,files[0]),'utf8');
const route=fs.readFileSync(path.join(root,files[1]),'utf8');
for(const text of ['rosterFilters','กรองระดับชั้น','กรองกองร้อย','กรองหมวด','กรองหมู่','ดาวน์โหลด Excel ทั้งหมด','ดาวน์โหลด Excel ตามตัวกรอง','s.class_no','studentRosterExport','studentFilterOptions','ws.autoFilter']){
  assert.ok(page.includes(text),`missing page feature: ${text}`);
}
for(const text of ['view==="studentRosterExport"','view==="studentFilterOptions"','requireTeacher(actor)','actor.company!=="ทุกกองร้อย"','if(filters.grade)','if(filters.platoon)','if(filters.squad)','return send({rows,total:rows.length,year})']){
  assert.ok(route.includes(text),`missing API feature: ${text}`);
}
// Purely illustrative filter/counter expectations. Real Supabase results are not mocked.
const roster=[
  {grade:'4',company:'1',platoon:'1',squad:'1'},
  {grade:'4',company:'1',platoon:'2',squad:'1'},
  {grade:'5',company:'4',platoon:'1',squad:'2'},
];
const filter=(f)=>roster.filter(r=>Object.entries(f).every(([k,v])=>!v||r[k]===v));
assert.equal(filter({}).length,3);
assert.equal(filter({grade:'4'}).length,2);
assert.equal(filter({company:'4',platoon:'1',squad:'2'}).length,1);
assert.equal(filter({grade:'6'}).length,0);
console.log('SA55.8 syntax and static checks passed (no real Supabase connection).');
