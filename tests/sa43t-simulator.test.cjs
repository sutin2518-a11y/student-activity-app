// Safe offline simulation tests. No database, network or real student accounts.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
function compiled(file, resolve=require) {
  const content=fs.readFileSync(file,'utf8');
  const result=ts.transpileModule(content,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});
  assert.equal((result.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,`${file}: syntax`);
  const module={exports:{}};
  new Function('require','module','exports',result.outputText)(resolve,module,module.exports);
  return module.exports;
}
const root='src/lib/sa43-social-test.ts';
const profiles=compiled('src/lib/sa-student-test.ts');
const sim=compiled(root, name=>name==='@/lib/sa-student-test'?profiles:require(name));
let state=sim.initialDemoState();
const day='2026-12-20';
const form={activityName:'ทำความสะอาดลานกีฬา',date:day,hours:2,minutes:15,note:'งานบริการ'};
const bad={...form,date:'2026-12-21'};
assert.equal(sim.submitDemoStudent(state,'TEST001',bad,day).ok,false,'future dates must fail');
assert.equal(sim.demoProfiles.length,6,'Four SA-40T student profiles plus two classmate mocks');
assert.equal(new Set(sim.demoProfiles.map(x=>x.id)).size,6);
assert.equal(sim.groupRoster('ROOM','ม.1','1').length,2);
let v=sim.submitDemoStudent(state,'TEST001',form,day);assert(v.ok);state=v.state;
assert.equal(sim.demoTotals(state,'TEST001').totalMinutes,0,'pending adds no hours');
assert.equal(sim.submitDemoStudent(state,'TEST001',form,day).ok,false,'duplicate must fail');
const first=state.events[0];
assert.equal(sim.reviewDemoStudent(state,'teacher',first.id,'APPROVED',136).ok,false,'cannot approve more hours');
v=sim.reviewDemoStudent(state,'teacher',first.id,'APPROVED',120);assert(v.ok);state=v.state;
assert.equal(sim.demoTotals(state,'TEST001').normalMinutes,120);
assert.equal(sim.reviewDemoStudent(state,'teacher',first.id,'REJECTED').ok,false,'decision is final');
v=sim.submitDemoStudent(state,'TEST003',{...form,activityName:'ปลูกต้นไม้'},day);assert(v.ok);state=v.state;
assert.equal(sim.reviewDemoStudent(state,'teacher',state.events[1].id,'APPROVED',60).ok,false,'cannot review other room');
v=sim.reviewDemoStudent(state,'admin',state.events[1].id,'REJECTED');assert(v.ok);state=v.state;
assert.equal(sim.demoTotals(state,'TEST003').totalMinutes,0);
assert.equal(sim.submitDemoGroup(state,'teacher','ALL','ม.1','1',['TEST001'],form,'SPECIAL',day).ok,false,'teacher cannot write school-wide');
v=sim.submitDemoGroup(state,'teacher','ROOM','ม.1','1',['TEST001'],{...form,activityName:'เก็บขยะห้องเรียน'},'NORMAL',day);assert(v.ok);state=v.state;
let ev=state.events.at(-1);
assert.equal(sim.demoTotals(state,'TEST001').totalMinutes,255);
assert.equal(sim.demoTotals(state,'TEST005').absent,1);
assert.equal(sim.demoTotals(state,'TEST005').totalMinutes,0);
assert.equal(sim.submitDemoGroup(state,'teacher','ROOM','ม.1','1',['TEST001'],{...form,activityName:'เก็บขยะห้องเรียน'},'NORMAL',day).ok,false,'group duplicate');
v=sim.reviseDemoGroup(state,'teacher',ev.id,['TEST001','TEST005']);assert(v.ok);state=v.state;
assert.equal(state.events.length,3,'edit does not create event');
assert.equal(sim.demoTotals(state,'TEST005').normalMinutes,135);
v=sim.submitDemoGroup(state,'admin','ALL','','',['TEST001','TEST002'],{...form,activityName:'กิจกรรมพิเศษอาสา'},'SPECIAL',day);assert(v.ok);state=v.state;
ev=state.events.at(-1);
assert.equal(sim.demoTotals(state,'TEST001').specialMinutes,135);
assert.equal(sim.demoTotals(state,'TEST005').specialMinutes,0);
assert.equal(sim.reviseDemoGroup(state,'teacher',ev.id,['TEST001']).ok,false,'teacher must not edit admin whole-school event');
v=sim.cancelDemoGroup(state,ev.id);assert(v.ok);state=v.state;
assert.equal(state.events.length,4);
assert.equal(sim.demoTotals(state,'TEST001').specialMinutes,0);
assert.equal(sim.demoTotals(state,'TEST001').normalMinutes,255);
assert.equal(sim.cancelDemoGroup(state,ev.id).ok,false,'double cancellation');
const source=fs.readFileSync('src/app/admin/volunteer-test/page.tsx','utf8');
assert.doesNotMatch(source,/(?:volunteerApi|localStorage|sessionStorage|\/api\/sa43-volunteer|\.from\(|\.rpc\()/,'test UI cannot talk to production volunteer API');
assert.match(source,/"\/api\/sa43-test-mode"/);
assert.match(source,/useEffect\(\(\) =>/);
assert.match(source,/initialDemoState\(\)/);
for(const file of ['src/app/admin/volunteer-test/page.tsx','src/app/api/sa43-test-mode/route.ts']){
  const r=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});
  assert.equal(r.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,file);
}
// API gate: testing behavior in isolation (mock Supabase + NextResponse), never a live DB.
let role='admin',email='admin@chiangkham.ac.th',authValid=true,profileQueries=0;
function createClient(){return {auth:{getUser:async()=>({data:{user:authValid?{id:'uuid',email,email_confirmed_at:'2026-01-01',identities:[{provider:'google'}]}:null},error:null})},from(t){assert.equal(t,'profiles');profileQueries++;const q={select(){return q},eq(){return q},maybeSingle(){return Promise.resolve({data:{role},error:null});}};return q;}};}
const route=compiled('src/app/api/sa43-test-mode/route.ts',n=>n==='next/server'?{NextResponse:{json:(body,{status})=>({body,status})}}:n==='@supabase/supabase-js'?{createClient}:n==='@/lib/sa43-social-test'?sim:require(n));
assert.equal(route.POST,undefined,'no write method');
Object.assign(process.env,{NODE_ENV:'development',STUDENT_TEST_MODE:'true',NEXT_PUBLIC_SUPABASE_URL:'https://example.invalid',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SECRET_KEY:'secret',STUDENT_ADMIN_EMAILS:email});
delete process.env.VERCEL;
const req=(hostname='localhost',token='Bearer demo')=>({headers:new Headers(token?{authorization:token}:{}),nextUrl:new URL(`http://${hostname}:3000/api/sa43-test-mode`)});
(async()=>{
  assert.equal((await route.GET(req('localhost',''))).status,401);
  assert.equal((await route.GET(req('not-localhost'))).status,403);
  process.env.NODE_ENV='production';assert.equal((await route.GET(req())).status,404);
  process.env.NODE_ENV='development';process.env.STUDENT_TEST_MODE='false';assert.equal((await route.GET(req())).status,404);
  process.env.STUDENT_TEST_MODE='true';process.env.VERCEL='1';assert.equal((await route.GET(req())).status,404);
  delete process.env.VERCEL;
  role='teacher';assert.equal((await route.GET(req())).status,403);
  role='admin';email='other@chiangkham.ac.th';assert.equal((await route.GET(req())).status,403);
  email='admin@chiangkham.ac.th';authValid=false;assert.equal((await route.GET(req())).status,401);
  authValid=true;const r=await route.GET(req());assert.equal(r.status,200);assert.equal(r.body.mode,'SA43T_MEMORY_ONLY');assert.equal(r.body.students,6);
  assert.ok(profileQueries>0);
  console.log('PASS_SA43T_1_SIMULATION_AND_ACCESS_GUARDS');
})().catch(e=>{console.error(e);process.exitCode=1});
