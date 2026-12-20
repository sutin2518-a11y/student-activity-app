/** SA-43A.2 static and server API mock tests. Does NOT touch Supabase or network. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=__dirname,payload=path.join(root,'patch-files');let checks=0;
function check(title,ok){assert.ok(ok,title);checks++;console.log('✅ '+title);}
const files=Object.keys(JSON.parse(fs.readFileSync(path.join(root,'baseline-SA43A2.json'),'utf8')));
for(const rel of files)check('exists '+rel,fs.existsSync(path.join(payload,rel)));
const api=fs.readFileSync(path.join(payload,'src/app/api/sa43-volunteer/route.ts'),'utf8');
const sql=fs.readFileSync(path.join(payload,'sql/SA43/04-SA43A2-Additive-Upgrade.sql'),'utf8');
const group=fs.readFileSync(path.join(payload,'src/components/sa43/SocialGroupAttendanceForm.tsx'),'utf8');
const student=fs.readFileSync(path.join(payload,'src/app/volunteer/page.tsx'),'utf8');
const report=fs.readFileSync(path.join(payload,'src/app/admin/volunteer-reports/page.tsx'),'utf8');
check('admin only school-wide scope',api.includes('ctx.type==="teacher"&&scope!=="ROOM"'));
check('server validates school membership',api.includes('!roster.has(c)'));
check('server forbids self-approval',api.includes('นักเรียนไม่สามารถอนุมัติรายการเองได้'));
check('server writes group with one API operation',api.includes('.upsert(records,{onConflict:"event_key,student_card",ignoreDuplicates:true})'));
check('group absences get zero approved minutes',api.includes('approved_minutes:absentSet.has(card)?0:form.minutes_total'));
check('group attendance revisions via service-only database function',api.includes('sa43_revise_group_attendance'));
check('atomic change history SQL',sql.includes('sa43_social_change_audit')&&sql.includes('FOR EACH ROW EXECUTE FUNCTION public.sa43_change_audit_trigger()'));
check('attendance revision uses transaction locks',sql.includes('FOR UPDATE')&&sql.includes('revision <> p_expected_revision'));
check('data RLS enabled on new tables',sql.includes('ALTER TABLE public.sa43_social_change_audit ENABLE ROW LEVEL SECURITY')&&sql.includes('ALTER TABLE public.sa43_activity_catalog ENABLE ROW LEVEL SECURITY'));
check('4 evidence photos',student.includes('multiple onChange=')&&api.includes('evidence_urls.length > 4'));
check('Next.js 16 date deferred to useEffect',student.includes('const localDay=todayThailand();')&&group.includes('useEffect(()=>{const now=todayThailand()'));
check('schoolwide activity filters and 100-row view window',group.includes('value="JUNIOR"')&&group.includes('value="SENIOR"')&&group.includes('value="ALL"')&&group.includes('filtered.slice(0,100)'));
check('reports normal and special separately',report.includes('normalMinutes')&&report.includes('specialMinutes')&&report.includes('window.print()'));
check('no pass/fail evaluation or certificate changes',!files.some(f=>/evaluation|certificate|assess|club|uniform/.test(f)));
let TS;
try{TS=require('typescript');}catch{try{TS=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript');}catch{TS=null;}}
if(TS){
 for(const rel of files.filter(x=>/\.tsx?$/.test(x))){const source=fs.readFileSync(path.join(payload,rel),'utf8');
 const checked=TS.transpileModule(source,{fileName:rel,compilerOptions:{target:TS.ScriptTarget.ES2022,module:TS.ModuleKind.ESNext,jsx:TS.JsxEmit.Preserve},reportDiagnostics:true});
 check('TSX syntax '+rel,!checked.diagnostics?.length);
 }
}else console.log('ℹ️ typescript unavailable: skip TypeScript parser (run npm run build on school machine)');
check('installer manifest complete',files.length===9);
const {spawnSync}=require('node:child_process');
const mock=spawnSync(process.execPath,[path.join(root,'tests/sa43a2-api-mock.cjs')],{encoding:'utf8'});
if(mock.status!==0){console.error(mock.stdout,mock.stderr);throw Error('API mock failed');}
console.log(mock.stdout.trim().split('\n').slice(-2).join('\n'));
check('API mock 26 functional tests',mock.stdout.includes('SUCCESS 26 API mock checks'));
console.log(`\nPASS: ${checks} checks (mock/source only; NOT Next.js Full Build or Supabase production test)`);
