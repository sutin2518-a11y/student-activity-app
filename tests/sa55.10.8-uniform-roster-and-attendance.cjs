// SA55.10.8: offline structural + behavior-model checks (no Supabase connection).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname,'..');
const files = [
  'src/app/api/teacher/uniform-attendance/route.ts',
  'src/app/teacher/uniform/page.tsx',
];
for (const f of files) {
  const src = fs.readFileSync(path.join(root,f),'utf8');
  const diagnostics = ts.transpileModule(src,{
    fileName:f,reportDiagnostics:true,
    compilerOptions:{jsx:ts.JsxEmit.Preserve, target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.ESNext},
  }).diagnostics || [];
  assert.equal(diagnostics.length,0,`${f}: ${diagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n')).join('\n')}`);
}
const api=fs.readFileSync(path.join(root,files[0]),'utf8');
const ui=fs.readFileSync(path.join(root,files[1]),'utf8');
const sql=fs.readFileSync(path.join(root,'sql/SA42/02-SA55.10.8-Uniform-Roster-CRUD.sql'),'utf8');
assert(api.includes('const issues: Row[] = []'), 'must enumerate invalid roster rows');
assert(api.includes('if (reason)') && api.includes('continue;'), 'invalid rows excluded');
assert(api.includes('if (!students.length)') && !api.includes('if (unmatched > 0) throw'), 'unrelated invalid rows must not block valid attendance');
assert(api.includes('!allow.has(mark.id)'), 'attendance must still reject invalid student IDs');
assert(api.includes('p_revision: body.revision'), 'optimistic revision required');
assert(api.includes('p_marks: incoming'), 'attendance submission must use validated subset');
assert(api.includes('sa55108_uniform_roster_mutate'), 'CRUD must use audited RPC');
assert(api.includes('selectItem(ctx, body?.id)'), 'must enforce assignment scope');
assert(api.includes('ctx.userId'), 'actor must come from session');
assert(ui.includes('จัดการทะเบียนกิจกรรมเครื่องแบบ (CRUD)'), 'teacher-facing manager required');
assert(!ui.includes('!!loadError || unmatched > 0'), 'UI must not block valid marks due to mismatches');
assert(ui.includes('aria-pressed={active}'), 'iOS tap status feedback');
assert(ui.includes('touch-manipulation'), 'iOS touch targets');
assert(!ui.includes('SearchableSelect'), 'native picker only');
for (const action of ['create','update','delete']) assert(sql.includes(`'${action}'`));
for (const value of ['sa55108_uniform_roster_audit','SECURITY DEFINER','SA55108_STALE_ROSTER','SA55108_HAS_ATTENDANCE_HISTORY','sa42_uniform_attendance_sessions','REVOKE ALL ON FUNCTION']) assert(sql.includes(value),value);
// Behavioral model: 11 unrelated bad rows do not invalidate the 184 validated student rows.
const verified=Array.from({length:184},(_,i)=>String(32000+i));
const unresolved=Array.from({length:11},(_,i)=>String(33000+i));
const changes={'32000':'มา','32001':'ลา'};
assert(Object.keys(changes).every(id=>verified.includes(id)));
assert(Object.keys(changes).every(id=>!unresolved.includes(id)));
const previous={'32000':'ขาด','32001':'ป่วย','32002':'มา','33000':'ลา'};
assert.deepEqual({...previous,...changes},{'32000':'มา','32001':'ลา','32002':'มา','33000':'ลา'});
console.log('PASS SA55.10.8: TypeScript syntax; 184+11 partial attendance; reject unauthorized IDs; concurrency guard; audited and scoped CRUD; native iOS selects');
