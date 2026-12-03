const fs=require('node:fs'),assert=require('node:assert/strict');
const ts=require('typescript');
const paths=['src/app/group-sports/parade/page.tsx','src/components/group-sports/ParadeRegistration.tsx','src/app/auth/complete/page.tsx','src/components/group-sports/GroupSportsDashboard.tsx'];
const read=p=>fs.readFileSync(p,'utf8');
const sql=read('supabase/migrations/202612020089_ckw_parade_registration.sql');
let n=0;function test(name,fn){fn();console.log('PASS: '+name);n++;}
test('TSX syntax',()=>{for(const p of paths){const result=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022}});assert.equal((result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);}});
test('nine quota buckets, eight positions, 174 people',()=>{const values=[...sql.matchAll(/\('([a-z_]+)','[^']+',([0-9]+),(true|false),(NULL|'ชาย'|'หญิง'),([0-9]+)\)/g)];assert.equal(values.length,9);assert.equal(values.reduce((n,m)=>n+Number(m[2]),0),174);assert.equal(values.filter(m=>m[3]==='true').reduce((n,m)=>n+Number(m[2]),0),52);assert.equal(values.filter(m=>m[4]!== 'NULL').reduce((n,m)=>n+Number(m[2]),0),60);});
test('only verified school Google and own code',()=>{assert.match(sql,/auth\.identities/);assert.match(sql,/email_confirmed_at IS NOT NULL/);assert.match(sql,/p_code IS DISTINCT FROM a->>'code'/);assert.match(sql,/role_name='teacher'/);});
test('master lookup and active student check',()=>{assert.match(sql,/public\.student_database/);assert.match(sql,/d\.student_id_card::text=p_code/);assert.match(sql,/is_active/);assert.match(sql,/IF n<>1/);});
test('capacity and duplicate checks serialized',()=>{assert.equal((sql.match(/pg_advisory_xact_lock\(2569,174089\)/g)||[]).length,2);assert.match(sql,/student_code text PRIMARY KEY/);assert.match(sql,/IF n>=q.quota/);assert.match(sql,/q.gender IS NOT NULL/);assert.match(sql,/q.rd_required AND p_rd IS DISTINCT FROM true/);});
test('private tables, restricted RPC, admin-only list and cancellation',()=>{assert.equal((sql.match(/ENABLE ROW LEVEL SECURITY/g)||[]).length,3);assert.match(sql,/FROM PUBLIC,anon,authenticated/);assert.equal((sql.match(/a->>'role' IS DISTINCT FROM 'admin'/g)||[]).length,2);assert.match(sql,/SET active=false/);});
test('no modifications of sports or student tables',()=>{assert.doesNotMatch(sql,/(?:UPDATE|INSERT INTO|DELETE FROM|ALTER TABLE) public\.(?:sports_|student_database|profiles)/i);});
test('menu and OAuth route',()=>{assert.match(read(paths[3]),/data-parade-registration-menu="v1"/);assert.match(read(paths[2]),/router.replace\("\/group-sports\/parade"\)/);assert.match(read(paths[1]),/ckw_parade_register_2569/);});
console.log(`${n}/${n} checks passed (static only; not DB execution, browser or full build).`);
