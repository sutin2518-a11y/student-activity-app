// SA55.10.13: Tests the actual bulk-selection logic and checks that the UI
// does not cut off the teacher-scoped student list at 100 rows.
// node tests\sa55.10.13-recipient-select.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const ui=fs.readFileSync(path.join(root,'src/app/rotc/page.tsx'),'utf8');
const api=fs.readFileSync(path.join(root,'src/app/api/rotc/route.ts'),'utf8');
for(const [filename,src,kind] of [['page.tsx',ui,ts.ScriptKind.TSX],['route.ts',api,ts.ScriptKind.TS]]){
  const result=ts.createSourceFile(filename,src,ts.ScriptTarget.Latest,true,kind);
  assert.equal(result.parseDiagnostics.length,0,`${filename} has syntax errors`);
}
assert.match(ui,/visibleAudienceStudents\.map\(st=>/,'Must render all matching students');
assert.doesNotMatch(ui,/audienceStudents\.filter\([\s\S]{0,160}?\.slice\(0,100\)/);
assert.match(ui,/เลือกทุกคน \(\{audienceStudents\.length\} คน\)/);
assert.match(ui,/ยกเลิกเลือกทั้งหมด/);
assert.match(api,/for\(let offset=0;offset<10000;offset\+=500\)/,'Server must page through all scoped roster rows');
assert.match(api,/requestedCodes\.length>1000/,'Server has defined capacity for up to 1000 individual recipients');
const match=ui.match(/^  const bulkSelectAudience=\(scope:"all"\|"visible",checked:boolean\)=>\{[\s\S]*?^  \};/m);
assert(match,'Bulk selection implementation missing');
const roster=Array.from({length:255},(_,i)=>({student_code:String(32000+i)}));
const visibleAudienceStudents=roster.slice(0,24);
let current={audience_student_codes:[]};
const sandbox={audienceStudents:roster,visibleAudienceStudents,
  setEditingActivity(updater){current=updater(current)}};
const compiled=ts.transpileModule(match[0],{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText;
const bulkSelectAudience=vm.runInNewContext(`(function(){ ${compiled}\n return bulkSelectAudience; })()`,sandbox);
const run=(scope,checked)=>bulkSelectAudience(scope,checked);
run('all',true);
assert.equal(current.audience_student_codes.length,255,'Select all must select more than 100');
run('visible',false);
assert.equal(current.audience_student_codes.length,231,'Filtered deselection must preserve other selections');
run('visible',true);
assert.equal(current.audience_student_codes.length,255,'Filtered reselect must restore selected students without duplicates');
run('all',false);
assert.equal(current.audience_student_codes.length,0,'Clear all must remove all selections');
console.log('SA55.10.13: TSX/API syntax + 255 roster bulk select/search checks passed');
