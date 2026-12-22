const fs=require('fs');
const path=require('path');
const assert=require('node:assert/strict');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const file=fs.readFileSync(path.join(root,'src/app/rotc/page.tsx'),'utf8');
const api=fs.readFileSync(path.join(root,'src/app/api/rotc/route.ts'),'utf8');
for(const [source,name] of [[file,'page.tsx'],[api,'route.ts']]){
  const parsed=ts.createSourceFile(name,source,ts.ScriptTarget.ES2022,true,name.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  assert.deepEqual(parsed.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')),[],`${name}: TypeScript syntax errors`);
}
for(const key of ['students','passed','notPassed','hours','activities','volunteers','pending','evidence']){
  assert.match(file,new RegExp(`onOpenDetail\\("${key}"\\)`),`Dashboard tile ${key} must open details`);
}
assert.match(file,/markAllPresent=async\(\)=>/);
assert.match(file,/cancelMarkAll=\(\)=>/);
assert.match(file,/bulkOriginalRef\.current=new Map\(attendance\.map/);
assert.match(file,/attendanceOriginalRef\.current=new Map/);
assert.match(file,/attendance\.some\(r=>!r\.status\)/);
assert.match(file,/onClick=\{\(\)=>void markAllPresent\(\)\}/);
assert.match(file,/onClick=\{cancelMarkAll\}/);
assert.match(file,/onClick=\{\(\)=>void saveAttendance\(\)\}/);
assert.match(file,/if\(attendance\.some\(row=>row\.status&&row\.status!=="PRESENT"\)/);
assert.match(file,/setVolunteerFilter\(next==="volunteers"\?nextVolunteerFilter/);
assert.match(api,/q=q\.eq\("pre_status","APPROVED"\)\.in\("post_status",\["NOT_SUBMITTED","REVIEW"\]\)/);
assert.match(api,/q=q\.eq\("pre_status","APPROVED"\)\.eq\("post_status",status\)/);
assert.match(api,/q=q\.eq\("pre_status",status\)/);
assert.match(file,/role="dialog" aria-modal="true" aria-labelledby="rotc-detail-title"/);
console.log('PASS SA55.4: 8 clickable cards, bulk check-in/undo, status filters, accessible dialog, TS syntax');
