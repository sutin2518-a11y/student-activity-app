const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
function load(p,resolve=require){const r=ts.transpileModule(read(p),{fileName:p,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);const m={exports:{}};new Function('require','module','exports',r.outputText)(resolve,m,m.exports);return m.exports;}
const {testProfiles,simulateRequest}=load('src/lib/sa-student-test.ts');
const c={source_title:'Example'},p=testProfiles[0];
assert.equal(testProfiles.length,4);assert.ok(testProfiles.every(p=>/^TEST\d+$/.test(p.id)));
const pending=simulateRequest(p,c,'reason',2,null);assert.equal(pending.ok,true);assert.equal(pending.request.status,'PENDING');
for(const v of [0,null,-1,NaN])assert.equal(simulateRequest(p,c,'reason',v,null).ok,false);
assert.equal(simulateRequest(testProfiles[3],c,'reason',2,null).ok,false);
assert.equal(simulateRequest(p,c,'reason',2,pending.request).ok,false);
assert.equal(simulateRequest(p,c,'reason',2,{...pending.request,status:'APPROVED'}).ok,false);
assert.equal(simulateRequest(p,c,'reason',2,{...pending.request,status:'REJECTED'}).ok,true);
assert.equal(simulateRequest(p,c,' ',2,null).ok,false);
let role='admin',email='admin@chiangkham.ac.th',calls=[];
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://example.invalid',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SECRET_KEY:'secret',STUDENT_ADMIN_EMAILS:'admin@chiangkham.ac.th',STUDENT_TEST_MODE:'true',NODE_ENV:'development'});delete process.env.VERCEL;
function createClient(){return {auth:{getUser:async()=>({data:{user:{id:'test-id',email,email_confirmed_at:'yes',identities:[{provider:'google'}]}},error:null})},from(t){const rows=t==='profiles'?[{role}]:t==='system_settings'?[{academic_year:'2569'}]:[];const q={select(){return q},eq(){return q},ilike(){return q},limit(){return Promise.resolve({data:rows,error:null})},maybeSingle(){return Promise.resolve({data:rows[0]??null,error:null})}};return q;},rpc:async(name)=>{calls.push(name);assert.equal(name,'sa40e3_catalog');return {data:[],error:null};}};}
const api=load('src/app/api/club-requests/route.ts',n=>n==='next/server'?{NextResponse:{json:(body,{status,headers})=>({body,status,headers})}}:n==='@supabase/supabase-js'?{createClient}:require(n));
const req=(auth=true,body)=>({headers:new Headers(auth?{authorization:'Bearer token'}:{}),nextUrl:new URL('http://localhost:3000/?mode=student-test'),text:async()=>JSON.stringify(body)});
(async()=>{assert.equal((await api.GET(req(false))).status,401);role='student';assert.equal((await api.GET(req())).status,403);role='admin';email='other@chiangkham.ac.th';assert.equal((await api.GET(req())).status,403);email='admin@chiangkham.ac.th';process.env.NODE_ENV='production';assert.equal((await api.GET(req())).status,403);process.env.NODE_ENV='development';process.env.STUDENT_TEST_MODE='false';assert.equal((await api.GET(req())).status,403);process.env.STUDENT_TEST_MODE='true';process.env.VERCEL='1';assert.equal((await api.GET(req())).status,403);delete process.env.VERCEL;assert.equal(calls.length,0);assert.equal((await api.GET(req())).status,200);assert.deepEqual(calls,['sa40e3_catalog']);assert.equal((await api.POST(req(true,{action:'TEST_SUBMIT'}))).status,400);assert.equal((await api.POST(req(true,{action:'ASSIGN',student_code:'12345',order_no:1,source_title:'Example',confirmed:true}))).status,400);assert.equal(calls.length,1);
const page=read('src/app/admin/student-test/page.tsx');assert.doesNotMatch(page,/action\s*:\s*['"](?:SUBMIT|ASSIGN|APPROVE|REJECT)|\.rpc\(|\.from\(|localStorage|sessionStorage/);assert.match(page,/<ClubAdmissionCatalog testMode/);assert.match(page,/SearchableClubPicker/);
for(const f of ['src/app/admin/student-test/page.tsx','src/app/student/club/page.tsx','src/components/sa/ClubAdmissionCatalog.tsx']){const r=ts.transpileModule(read(f),{fileName:f,compilerOptions:{jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,f);}
console.log('PASS_SA40T_STUDENT_TEST_MOCK');})().catch(e=>{console.error(e);process.exitCode=1});
