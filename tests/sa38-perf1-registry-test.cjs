const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');
const root=path.resolve(__dirname,'..');const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function compile(p){const r=ts.transpileModule(read(p),{fileName:p,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;}
function load(p,resolver){const m={exports:{}};new Function('require','module','exports',compile(p))(resolver,m,m.exports);return m.exports;}
const files=['src/app/api/admin/students/route.ts','src/app/api/admin/teachers/route.ts','src/lib/sa-admin-student-master-client.ts','src/components/admin/AdminOverview.tsx','src/app/admin/AdminClientView.tsx','src/app/admin/volunteer-reports/page.tsx','src/components/admin/AdminImports.tsx','src/app/api/teacher/activity-preview/route.ts'];files.forEach(compile);
let cap=1000;
let user={id:'admin-id',email:'admin@chiangkham.ac.th',email_confirmed_at:'yes',identities:[{provider:'google'}]},role='admin',authError=null,profileError=null,reads=[],rpcCalls=[];
const students=Array.from({length:2684},(_,i)=>({id:i+1,student_id_card:String(10000+i),full_name:'Example',grade_level:'ม.1',classroom:'1',no:i%40+1,is_active:true,gender:null}));
function createClient(_url,key){return {auth:{getUser:async()=>{assert.equal(key,'anon');return {data:{user},error:authError};}},from(table){assert.equal(key,'secret');reads.push(table);let rows=table==='student_database'?[...students]:table==='profiles'?[{id:user.id,role}]:table==='system_settings'?[{academic_year:'2569'}]:[];return {select(){return this;},eq(k,v){rows=rows.filter(r=>r[k]===v);return this;},gt(k,v){rows=rows.filter(r=>r[k]>v);return this;},order(){return this;},limit(n){rows=rows.slice(0,Math.min(n,cap));return this;},range(a,b){return Promise.resolve({data:rows.slice(a,b+1),error:null});},maybeSingle(){return Promise.resolve({data:rows[0]??null,error:table==='profiles'?profileError:null});},then(resolve){return Promise.resolve({data:rows,error:null}).then(resolve);}};},async rpc(name,args){assert.equal(key,'secret');rpcCalls.push({name,args});return {data:{record:{id:1}},error:null};}};}
process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.invalid';process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='anon';process.env.SUPABASE_SECRET_KEY='secret';process.env.STUDENT_ADMIN_EMAILS='admin@chiangkham.ac.th';
const resolve=n=>n==='next/server'?{NextResponse:{json:(body,{status,headers})=>({body,status,headers})}}:n==='@supabase/supabase-js'?{createClient}:n==='./order-2569'?{ORDER_2569:[]}:n==='@/app/admin/teachers/email-sync'?{buildEmailSync:()=>null,syncWrites:()=>null}:require(n);
const student=load(files[0],resolve),teacher=load(files[1],resolve);
const req=(token='test',body={})=>({headers:new Headers(token?{authorization:`Bearer ${token}`}:{ }),nextUrl:new URL('https://example.invalid/?mode=master'),json:async()=>body,text:async()=>JSON.stringify(body)});
(async()=>{
 for(const api of [student,teacher]){
  reads=[];assert.equal((await api.GET(req(''))).status,401);assert.deepEqual(reads,[]);
  authError={code:'invalid'};assert.equal((await api.GET(req())).status,401);authError=null;assert.deepEqual(reads,[]);
  user.email='other@chiangkham.ac.th';assert.equal((await api.GET(req())).status,403);assert.equal((await api.POST(req())).status,403);assert.deepEqual(reads,[]);
  user.email='admin@chiangkham.ac.th';user.identities=[{provider:'email'}];assert.equal((await api.GET(req())).status,403);user.identities=[{provider:'google'}];
  user.email_confirmed_at=null;assert.equal((await api.GET(req())).status,403);user.email_confirmed_at='yes';
  role='student';reads=[];assert.equal((await api.GET(req())).status,403);assert.equal((await api.POST(req())).status,403);assert.deepEqual(reads,['profiles','profiles']);
  role='teacher';assert.equal((await api.GET(req())).status,403);role='admin';profileError={code:'err'};assert.equal((await api.GET(req())).status,503);profileError=null;
 }
 assert.equal(rpcCalls.length,0);reads=[];let r=await student.GET(req());assert.equal(r.status,200);assert.equal(r.body.students.length,2684);assert.equal(r.body.students.at(-1).id,2684);assert.equal(reads.filter(t=>t==='student_database').length,4);
 cap=400;reads=[];r=await student.GET(req());assert.equal(r.body.students.length,2684);assert.equal(reads.filter(t=>t==='student_database').length,8);cap=1000;assert.equal(r.headers['Vary'],'Authorization');assert.equal(r.headers['Cache-Control'],'no-store, private');
 reads=[];r=await teacher.GET(req());assert.equal(reads.filter(t=>t==='student_database').length,4);assert.equal(r.status,200);assert.equal(r.body.rooms[0].count,2684);assert.ok(!JSON.stringify(r.body).includes('Example'));
 role='student';assert.equal((await student.DELETE(req('test',{id:1}))).status,403);assert.equal((await student.PATCH(req('test',{id:1}))).status,403);assert.equal(rpcCalls.length,0);role='admin';
 r=await student.POST(req('test',{student:{student_id_card:'12345',full_name:'Example',grade_level:'ม.1',classroom:'1',no:1,gender:'ชาย'}}));assert.equal(r.status,200);assert.equal(rpcCalls.at(-1).name,'manage_student_master');
 r=await teacher.POST(req('test',{action:'teacher-master',mode:'import',rows:[{full_name:'Example Teacher',department:'Math'}]}));assert.equal(r.status,200);assert.equal(rpcCalls.at(-1).name,'sa_teacher_master_save_22b');
 // Client: authenticated request only, no fallback to direct database on failure.
 let token='test',response={ok:true,json:async()=>({students:[students[0]]})},calls=0;
 const helper=load(files[2],n=>n==='@/lib/supabase'?{supabase:{auth:{getSession:async()=>({data:{session:token?{access_token:token}:null},error:null})}}}:require(n));
 const oldFetch=global.fetch;global.fetch=async(url,opts)=>{calls++;assert.equal(url,'/api/admin/students?mode=master');assert.equal(opts.headers.Authorization,'Bearer test');assert.equal(opts.cache,'no-store');return response;};
 try{assert.equal((await helper.loadAdminStudentMaster()).length,1);response={ok:false,json:async()=>({error:'denied'})};await assert.rejects(()=>helper.loadAdminStudentMaster(),/denied/);token='';await assert.rejects(()=>helper.loadAdminStudentMaster());assert.equal(calls,2);}finally{global.fetch=oldFetch;}
 for(const p of [files[3],files[5]]){assert.ok(read(p).includes('loadAdminStudentMaster()'));assert.ok(!/\.from\(["']student_database["']\)|fetchAllRows\(["']student_database["']\)/.test(read(p)));}
 assert.ok(!/\.from\(["']teachers["']\)/.test(read(files[6])));assert.ok(read(files[4]).includes('!isAdmin'));assert.ok(read(files[7]).includes('readAll(masterClient,"student_database"'));
 console.log('PASS_SA38_PERF1_REGISTRY_MOCK');
})().catch(e=>{console.error(e);process.exitCode=1;});
