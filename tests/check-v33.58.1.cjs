const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const sql=fs.readFileSync('supabase/migrations/202612020090_ckw_parade_workspace_access.sql','utf8');
const path='src/components/group-sports/ParadeRegistration.tsx',ui=fs.readFileSync(path,'utf8');
let n=0;function check(name,fn){fn();n++;console.log('PASS: '+name);}
check('TSX syntax',()=>assert.equal((ts.transpileModule(ui,{fileName:path,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022}}).diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0));
check('confirmed Google identity, exact matching domain and email',()=>{assert.match(sql,/email_confirmed_at IS NOT NULL/);assert.match(sql,/i.provider='google'/);assert.match(sql,/i.identity_data->>'email'/);assert.ok(sql.includes('@chiangkham\\.ac\\.th$'));const re=/^[^@\s]+@chiangkham\.ac\.th$/i;for(const e of ['12345@chiangkham.ac.th','teacher@chiangkham.ac.th'])assert.ok(re.test(e));for(const e of ['teacher@gmail.com','teacher@chiangkham.ac.th.evil.com','teacher@otherchiangkham.ac.th'])assert.ok(!re.test(e));});
check('student own code and student profile before staff fallback',()=>{assert.match(sql,/p_code IS DISTINCT FROM a->>'code'/);assert.ok(sql.indexOf("IF role_name='student'")<sql.indexOf("code ~ '^[a-z]+$'"));assert.match(sql,/profile_code ~ /);});
check('profile-free conventional CKW teacher only; no automatic admin',()=>{assert.match(sql,/role_name IS NULL AND code ~ '\^\[a-z\]\+\$'/);assert.match(sql,/IF admin_ok OR role_name='admin'/);});
check('unclassified school accounts enter but cannot look up or register',()=>{assert.match(sql,/jsonb_build_object\('role','member'/);assert.match(sql,/NOT IN \('student','teacher','admin'\)/);assert.match(ui,/actor.role==="member"/);});
check('no table data mutations or new grants outside lookup',()=>{assert.doesNotMatch(sql,/(?:INSERT INTO|UPDATE|DELETE FROM|ALTER TABLE) public\./i);assert.match(sql,/GRANT EXECUTE ON FUNCTION public.ckw_parade_student_2569\(text\) TO authenticated/);});
check('school account chooser hint and browser precheck',()=>{assert.match(ui,/hd:"chiangkham.ac.th"/);assert.match(ui,/@chiangkham\\\.ac\\\.th\$\/i/);});
console.log(`${n}/${n} checks passed (static only; not database or browser execution).`);
