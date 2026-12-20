/* SA-43A deterministic static + installer safety tests, no remote Supabase writes. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),crypto=require('node:crypto');
const ROOT=process.cwd(),f=rel=>fs.readFileSync(path.join(ROOT,rel),'utf8');
const tests=[];function test(name,fn){tests.push([name,fn]);}
const sources=[
'src/app/api/sa43-volunteer/route.ts','src/lib/sa43-volunteer-client.ts','src/app/volunteer/page.tsx',
'src/app/teacher/volunteer/page.tsx','src/app/admin/volunteer/page.tsx','src/app/admin/volunteer-reports/page.tsx'];
for(const file of sources)test('TypeScript syntax: '+file,()=>{
 const raw=f(file);const result=ts.transpileModule(raw,{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,strict:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
 const errors=(result.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error);
 assert.equal(errors.length,0,errors.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join('\n'));
});
test('API roles & year sourced from server',()=>{const s=f(sources[0]);for(const phrase of ['auth.getUser(token)','STUDENT_ADMIN_EMAILS','sa_advisor_my_class_23a','system_settings','student_database','is_active','academic_year','source==="new"','"legacy"'])assert(s.includes(phrase),phrase);});
test('No client writes to volunteer_records',()=>{for(const file of sources.slice(1)){const s=f(file);assert(!/\.from\(["\x27]volunteer_records["\x27]\)\s*\.\s*(?:insert|update|delete|upsert)/.test(s),file);}});
test('Student cannot approve; teacher must be assigned',()=>{const s=f(sources[0]);assert(s.includes('ctx.type==="student")throw new Denied("นักเรียนไม่สามารถอนุมัติรายการเองได้")'));assert(s.includes('await authorizedCards(ctx,cards)'));assert(s.includes('await authorizedCards(ctx,[str(row.student_card)])'));});
test('No evaluation result in new UI',()=>{for(const file of sources.slice(1)){const s=f(file);assert(!s.includes('isPass'),file);assert(!s.includes('เกณฑ์ขั้นต่ำ'),file);}});
test('Idempotent new record writes',()=>{const s=f(sources[0]);assert(s.includes('onConflict:"event_key,student_card"'));assert(s.includes('ignoreDuplicates:true'));});
test('SQL is additive',()=>{const s=f('patch-files/sql/SA43/01-SA43-Apply.sql');assert(s.includes('BEGIN;'));assert(s.includes('COMMIT;'));assert(s.includes('CREATE TABLE IF NOT EXISTS public.sa43_social_records'));assert(s.includes('ENABLE ROW LEVEL SECURITY'));assert(!/\bDROP TABLE\b/i.test(s));assert(!s.includes('REVOKE INSERT, UPDATE, DELETE ON public.volunteer_records'));});
test('Legacy hardening is separate',()=>{const s=f('patch-files/sql/SA43/03-SA43-Legacy-Write-Protection.sql');assert(s.includes('REVOKE INSERT, UPDATE, DELETE ON public.volunteer_records'));assert(s.includes('ROLLBACK')===false);});
test('Frontend auto-loads assigned rooms',()=>{const s=f('src/app/teacher/volunteer/page.tsx');assert(s.includes('void load()'));assert(s.includes('scope:"teacher"'));});
let passed=0;for(const [name,fn]of tests){try{fn();console.log('PASS',name);passed++;}catch(e){console.error('FAIL',name,e.message);process.exitCode=1;}}
console.log(`${passed}/${tests.length} tests passed.`);

if(!process.exitCode){
 const {spawnSync}=require('node:child_process');
 const run=spawnSync(process.execPath,[path.join(__dirname,'tests/sa43-api-mock.cjs')],{stdio:'inherit'});
 if(run.error||run.status!==0){console.error('SA43 API mock tests failed');process.exitCode=1;}
}
