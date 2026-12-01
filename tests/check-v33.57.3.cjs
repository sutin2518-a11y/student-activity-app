const fs = require('fs');
const assert = require('assert');
const path = require('path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname,'../src/components/group-sports/AthleticsSchoolSheet.tsx'),'utf8');
const checks = [
  ['keeps registration RPC unchanged',source.includes("supabase.rpc('sports_ath_school_register_many_v1'")],
  ['individual selection remains filtered',source.includes('const allowedEvents=events.filter(')],
  ['shows separate team events',source.includes('const teamEvents = currentEvents.filter(')],
  ['provides the current team registration route',source.includes('href="/group-sports/athletics?tab=registration"')],
  ['shows both individual and team counts',source.includes('สมัครแบบรายบุคคล {activeIndividual.length} รายการ · สมัครแบบทีม {teamEvents.length} รายการ')],
  ['does not mix team event into individual checkboxes',source.includes('{activeIndividual.map(e=><label')],
  ['team list is informational, not an enabled checkbox',source.includes('{teamEvents.map(e=><div')],
  ['preserves admin/school permission checks',source.includes('const canRegister=canAdminRegister || submitSchoolIds.includes(schoolId)')],
  ['no schema or scoring modifications',!/(from\(['"]sports_(results|medals|ath_people)['"]\)\.(update|delete)|supabase\.rpc\(['"]sports_ath_action)/i.test(source)],
];
for(const [name,success] of checks){assert(success,`FAIL: ${name}`); console.log('✓',name)}
const r=ts.transpileModule(source,{fileName:'AthleticsSchoolSheet.tsx', reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
assert(!r.diagnostics?.length,r.diagnostics?.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('\n'));
console.log('✓ TSX syntax');
console.log(`${checks.length+1}/${checks.length+1} checks passed`);
