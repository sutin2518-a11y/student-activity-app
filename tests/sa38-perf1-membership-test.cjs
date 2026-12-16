const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function compile(p){const r=ts.transpileModule(read(p),{fileName:p,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;}
const route='src/app/api/admin/activity-membership/route.ts';
const clients=['src/components/admin/AdminOverview.tsx','src/components/sa/ActivityMaintenance.tsx','src/app/student/uniform/page.tsx','src/app/public/page.tsx','src/app/teacher/dashboard/page.tsx','src/app/admin/uniform-import/UniformImportClientView.tsx','src/app/teacher/club/import/page.tsx','src/components/admin/AdminImports.tsx','src/components/student/StudentDashboard.tsx','src/lib/attendance.ts'];
[route,...clients,'src/app/api/teacher/activity-preview/route.ts'].forEach(compile);
for(const file of clients) assert.doesNotMatch(read(file),/\.from\s*\(\s*["'](?:club_activities|uniform_activities|attendance_records|uniform_teachers)["']/);
assert.match(read(clients[0]),/\/api\/admin\/activity-membership\?year=/);
let cap=1000;
let user={id:'admin-id',email:'admin@chiangkham.ac.th',email_confirmed_at:'yes',identities:[{provider:'google'}]},role='admin',authError=null,reads=[],failTable='';
const data={club_activities:[...Array.from({length:1201},(_,i)=>({id:i+1,student_id:String(i+10000),academic_year:'2569'})),{id:1202,student_id:'10000',academic_year:'2569'},{id:1203,student_id:'old',academic_year:'2568'},{id:1204,student_id:' ',academic_year:'2569'}],uniform_activities:[{id:1,student_id_card:'10000',academic_year:'2569'},{id:2,student_id_card:'10000',academic_year:'2568'},{id:3,student_id_card:'old',academic_year:'2568'}]};
function createClient(_url,key){return {auth:{getUser:async()=>{assert.equal(key,'anon');return {data:{user},error:authError};}},from(table){assert.equal(key,'secret');reads.push(table);let rows=table==='profiles'?[{id:user.id,role}]:[...data[table]];return {select(fields){if(table!=='profiles')assert.equal(fields,table==='club_activities'?'id,student_id':'id,student_id_card');return this;},eq(k,v){rows=rows.filter(r=>r[k]===v);return this;},order(k){assert.equal(k,'id');return this;},range(a,b){return Promise.resolve({data:rows.slice(a,Math.min(b+1,a+cap)),count:rows.length,error:failTable===table?{code:'42501'}:null});},maybeSingle(){return Promise.resolve({data:rows[0]??null,error:null});}};}};}
process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.invalid';process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='anon';process.env.SUPABASE_SECRET_KEY='secret';process.env.STUDENT_ADMIN_EMAILS='admin@chiangkham.ac.th';
const m={exports:{}};new Function('require','module','exports',compile(route))(n=>n==='next/server'?{NextResponse:{json:(body,{status,headers})=>({body,status,headers})}}:n==='@supabase/supabase-js'?{createClient}:require(n),m,m.exports);
const {GET}=m.exports;assert.deepEqual(Object.keys(m.exports),['GET']);
const req=(year='2569',token='test')=>({headers:new Headers(token?{authorization:`Bearer ${token}`}:{ }),nextUrl:new URL('https://example.invalid/?year='+encodeURIComponent(year))});
(async()=>{
 assert.equal((await GET(req('2569',''))).status,401);assert.deepEqual(reads,[]);
 authError={code:'invalid'};assert.equal((await GET(req())).status,401);authError=null;assert.deepEqual(reads,[]);
 user.email='other@chiangkham.ac.th';assert.equal((await GET(req())).status,403);assert.deepEqual(reads,[]);user.email='admin@chiangkham.ac.th';
 user.identities=[{provider:'email'}];assert.equal((await GET(req())).status,403);user.identities=[{provider:'google'}];
 user.email_confirmed_at=null;assert.equal((await GET(req())).status,403);user.email_confirmed_at='yes';
 for(const denied of ['student','teacher',null]){role=denied;reads=[];assert.equal((await GET(req())).status,403);assert.deepEqual(reads,['profiles']);}
 role='admin';reads=[];assert.equal((await GET(req('bad'))).status,400);assert.deepEqual(reads,['profiles']);
 reads=[];const result=await GET(req());assert.equal(result.status,200);assert.equal(result.body.clubKeys.length,1201);assert.equal(reads.filter(t=>t==='club_activities').length,2);
 cap=300;reads=[];const capped=await GET(req());assert.equal(capped.body.clubKeys.length,1201);assert.equal(reads.filter(t=>t==='club_activities').length,5);cap=1000;assert.ok(!result.body.clubKeys.includes('old'));assert.deepEqual(result.body.uniformKeys,['10000','old']);assert.equal(result.body.uniformScope,'CUMULATIVE');assert.equal(result.headers.Vary,'Authorization');assert.match(result.headers['Cache-Control'],/no-store/);
 const old=await GET(req('2568'));assert.deepEqual(old.body.clubKeys,['old']);
 failTable='club_activities';const failed=await GET(req());assert.equal(failed.status,500);assert.deepEqual(Object.keys(failed.body),['error']);
 console.log('PASS_SA38_PERF1_MEMBERSHIP_MOCK');
})().catch(e=>{console.error(e);process.exitCode=1;});
