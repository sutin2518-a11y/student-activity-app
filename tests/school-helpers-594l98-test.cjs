// Static patch contract and TS transpilation; live authorization checks are in SQL 72.
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const files=['src/components/group-sports/SchoolHelpersRegistry.tsx','src/components/group-sports/GroupSportsDashboard.tsx','src/app/group-sports/school-helpers/page.tsx'];
for(const f of files){const r=ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics?.length??0,0,f);}
const ui=fs.readFileSync(files[0],'utf8'),nav=fs.readFileSync(files[1],'utf8');
assert.match(nav,/school_manager.*school-helpers/);assert.match(ui,/await import\('xlsx'\)/);assert.match(ui,/sports_school_helpers_print_594l98/);assert.match(ui,/!r.ever_issued/);assert.match(ui,/p_rows:rows/);assert.doesNotMatch(ui,/supabase\.from\(/);
const apply=fs.readFileSync('sql/73-school-helpers-apply.sql','utf8'),test=fs.readFileSync('sql/72-school-helpers-rollback-test.sql','utf8');
assert.equal(test,apply.replace('READY_SCHOOL_HELPERS_594L98','PASS_SCHOOL_HELPERS_594L98_ROLLBACK').replace("NOTIFY pgrst,'reload schema';\nCOMMIT;",'ROLLBACK;'));
for(const needle of ['a.user_id=auth.uid()','a.is_active',"r.role='school_manager'",'r.is_active','r.school_id=a.school_id',"p.category='helper'","p.source='manual'",'p.updated_at=',"VALUES(s.comp,'helper',nm,s.school_name",'pg_advisory_xact_lock(594107,2569)','ON CONFLICT DO NOTHING','foreign row edit accepted','foreign certificate accepted','forged school accepted','issued_by_install','sports_cert_personnel_auto_594l8b'])assert.ok(apply.includes(needle),needle);
assert.doesNotMatch(apply,/\b(?:DELETE\s+FROM|TRUNCATE\s+TABLE|UPDATE|INSERT\s+INTO)\s+public\.(?:sports_cert_number_claims_594l8b|sports_cert_official_numbers|sports_cert_personnel_issued_594l8b|sports_athletes|sports_entries)\b/i);
console.log('PASS_SCHOOL_HELPERS_594L98_STATIC');
