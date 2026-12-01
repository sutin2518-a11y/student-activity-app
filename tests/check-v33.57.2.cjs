const fs=require('fs');
const assert=require('assert');
const path=require('path');
const root=path.resolve(__dirname,'..');
const ui=fs.readFileSync(path.join(root,'src/components/group-sports/AthleticsSchoolSheet.tsx'),'utf8');
const sql=fs.readFileSync(path.join(root,'supabase/migrations/202612010077_sports_athletics_admin_multi_event.sql'),'utf8');
const tests=[
  ['UI uses explicit competition-bound admin role',ui.includes("r.role==='competition_admin' && r.competition_id===cid")],
  ['UI allows active super admin across own competition',ui.includes("r.role==='super_admin' && (!r.competition_id || r.competition_id===cid)")],
  ['UI still lets school managers see only assigned schools',ui.includes('admin || schoolIds.has(s.id)')],
  ['UI school registration enables admins and assigned school manager',ui.includes('canAdminRegister || submitSchoolIds.includes(schoolId)')],
  ['Admin confirmation names selected school',ui.includes('window.confirm(`ยืนยันการสมัครแทน ${school?.name')],
  ['Admin notice names selected school',ui.includes('แม่แอดมินกำลังลงทะเบียนแทน: <b>{school.name}</b>')],
  ['Visibility patch button included',ui.includes('+ เพิ่มนักกีฬา / สมัครหลายรายการ')],
  ['Enrollment form reused',ui.includes("supabase.rpc('sports_ath_school_register_many_v1'")],
  ['SQL checks 076 installed',sql.includes("'public.sports_ath_school_register_many_v1(uuid,jsonb,uuid[],jsonb)'")],
  ['SQL uses original server-side admin role check',sql.includes('v_admin := public.sports_stage3_admin(v_comp);')],
  ['SQL still checks school manager school id',sql.includes('r.school_id=p_school')],
  ['SQL denies unauthenticated requests',sql.includes('IF auth.uid() IS NULL')],
  ['SQL prevents replayed event registration',sql.includes('สมัครรายการ % แล้ว')],
  ['SQL prevents adding to frozen heat',sql.includes('r.roster_ready')],
  ['SQL uses transaction and original RPC',sql.includes('BEGIN;')&&sql.includes('COMMIT;')&&sql.includes('v_saved:=public.sports_register_roster(')],
  ['SQL logs admin registrations',sql.includes("'admin_athletics_register_many'")&&sql.includes('actor,action,detail')],
  ['SQL prohibits anon',sql.includes('FROM PUBLIC,anon;')],
  ['No user data or secrets in patch',!(/SUPABASE_SERVICE_ROLE_KEY|SPORTS_GALLERY_SCRIPT_SECRET|@chiangkham\.ac\.th/i.test(sql+ui))],
  ['No writes to match scores or awards',!/(update|delete|insert into)\s+public\.sports_(ath_people|football_matches|certificate_results|medals)\b/i.test(sql)],
];
for(const [label,okay] of tests){assert(okay,`FAIL: ${label}`);console.log(`✓ ${label}`)}
const ts=require('typescript');
const transpiled=ts.transpileModule(ui,{fileName:'AthleticsSchoolSheet.tsx',reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
assert(!transpiled.diagnostics?.length,`TSX syntax: ${transpiled.diagnostics?.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; ')}`);
console.log('✓ TSX transpile syntax');
console.log(`${tests.length+1}/${tests.length+1} checks passed`);
