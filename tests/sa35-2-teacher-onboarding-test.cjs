const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');
const root=path.resolve(__dirname,'..');
function load(file,resolve=require){const r=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);const mod={exports:{}};new Function('require','module','exports',r.outputText)(resolve,mod,mod.exports);return mod.exports;}
const club=load('src/lib/sa-club-access.ts'),match=load('src/lib/sa-activity-match.ts');
const year='2569';const c=(order_no,title,extra={})=>({academic_year:year,order_no,title,transcription_reviewed:true,is_active:true,...extra});
const a=(order_no,candidate_master_teacher_id,extra={})=>({academic_year:year,order_no,adviser_no:1,candidate_master_teacher_id,approved:true,is_active:true,review_status:'ADMIN_CONFIRMED',...extra});
const g=(source_title,suggested_order_no,extra={})=>({academic_year:year,source_title,suggested_order_no,approved:true,suggestion_type:'EXACT_TITLE',...extra});
const r=(id,student_id,club_name,extra={})=>({id,academic_year:year,student_id,club_name,grade_level:'ม.2',classroom:'1',...extra});
const m=(id,extra={})=>({id:Number(id),student_id_card:id,full_name:`Student ${id}`,grade_level:'ม.2',classroom:'1',no:1,is_active:true,...extra});
const rows={system_settings:[{academic_year:year}],profiles:[{id:'u',role:'teacher',full_name:'Teacher'}],teachers:[{id:1,full_name:'Teacher'},{id:2,full_name:'Teacher B'}],sa_teacher_directory_22b:[{teacher_id:1,directory_email:'a@chiangkham.ac.th'},{teacher_id:2,directory_email:'b@chiangkham.ac.th'}],sa_club_order_registry_24b:[c(45,'Cover Dance'),c(118,'Cover Dance 2'),c(30,'Other'),c(31,'Pending'),c(32,'No approved group'),c(33,'Inactive',{is_active:false}),c(34,'Not reviewed',{transcription_reviewed:false})],sa_club_adviser_registry_24b:[a(45,1),a(118,1),a(45,2,{adviser_no:2}),a(30,2),a(31,1,{approved:false}),a(32,1),a(33,1),a(34,1)],sa_club_group_review_24b:[g('Cover Dance',45),g('Cover Dance 2',118),g('Other',30),g('Pending',31,{approved:false}),g('No approved group',32,{approved:false}),g('Inactive',33),g('Not reviewed',34),g('Cover Dance alias',45,{suggestion_type:'REVIEW_ALIAS'})],club_activities:[r(1,'100','Cover Dance'),r(2,'100','Cover Dance'),r(3,'101','Cover Dance'),r(4,'101','Cover Dance 2'),r(5,'102','Cover Dance 2'),r(6,'103','Cover Dance',{academic_year:'2568'}),r(7,'104','Other'),r(8,'105','Pending'),r(9,'106','Cover Dance alias'),r(10,'107','Cover Dance',{classroom:'9'}),r(11,'108','Cover Dance 2')],student_database:['100','101','102','103','104','105','106','107'].map(x=>m(x)).concat(m('108',{is_active:false}))};
let email='a@chiangkham.ac.th',google=true,reads=[],rpcCalls=[],rpcFailure=false;
function createClient(_url,key){return {auth:{getUser:async()=>({data:{user:{id:'u',email,email_confirmed_at:'yes',identities:[{provider:google?'google':'email'}]}},error:null})},async rpc(name,args){assert.equal(key,'secret');assert.equal(name,'sa35_provision_teacher_profile');rpcCalls.push(args);if(rpcFailure)return {data:null,error:{code:'TEST'}};if(rows.profiles.length)return {data:'EXISTING_TEACHER',error:null};rows.profiles.push({id:args.p_user_id,role:'teacher',full_name:'Teacher'});return {data:'CREATED',error:null}},from(table){assert.equal(key,'secret');reads.push(table);assert.ok(table in rows,table);let result=[...rows[table]];return {select(){return this},order(){return this},eq(k,v){result=result.filter(r=>String(r[k])===String(v));return this},in(k,v){result=result.filter(r=>v.includes(r[k]));return this},range(a,b){return Promise.resolve({data:result.slice(a,b+1),error:null})},maybeSingle(){return Promise.resolve({data:result[0]??null,error:null})}}}};}
process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.invalid';process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='anon';process.env.SUPABASE_SECRET_KEY='secret';process.env.STUDENT_ADMIN_EMAILS='admin@chiangkham.ac.th';
const {GET,POST}=load('src/app/api/teacher/activity-preview/route.ts',n=>n==='next/server'?{NextResponse:{json:(body,{status,headers})=>({body,status,headers})}}:n==='@supabase/supabase-js'?{createClient}:n==='@/lib/sa-club-access'?club:n==='@/lib/sa-activity-match'?match:require(n));
const get=(id,token='token')=>{const p=new URLSearchParams({kind:'CLUB'});if(id)p.set('id',id);return GET({headers:new Headers(token?{authorization:`Bearer ${token}`}:{ }),nextUrl:new URL('https://example.invalid/?'+p)})};
const post=(token='token')=>POST({headers:new Headers(token?{authorization:`Bearer ${token}`}:{ }),nextUrl:new URL('https://example.invalid/')});
(async()=>{
  delete process.env.SA_TEACHER_AUTO_PROVISION_ENABLED;delete process.env.SA_ACTIVE_TEACHER_EMAILS;
  rows.profiles=[];
  let res=await get();assert.equal(res.status,200);assert.equal(res.body.accessMode,'TEACHER_PENDING');assert.equal(res.body.hasAssignment,true);assert.deepEqual(res.body.items,[]);assert.ok(!reads.includes('club_activities'));assert.ok(!reads.includes('student_database'));assert.equal(rpcCalls.length,0);
  assert.equal((await get('CLUB_REG_45_Cover%20Dance')).status,403);
  res=await post();assert.equal(res.body.status,'PENDING_ACTIVATION');assert.equal(rows.profiles.length,0);assert.equal(rpcCalls.length,0);
  rows.sa_club_adviser_registry_24b=[];res=await get();assert.equal(res.body.hasAssignment,false);
  email='unknown@chiangkham.ac.th';assert.equal((await get()).status,403);assert.equal((await post()).status,403);
  email='a@chiangkham.ac.th';google=false;assert.equal((await post()).status,403);google=true;assert.equal((await post('')).status,401);
  rows.sa_teacher_directory_22b.push({teacher_id:2,directory_email:email});assert.equal((await post()).status,403);rows.sa_teacher_directory_22b.pop();
  rows.profiles=[{id:'u',role:'student'}];assert.equal((await post()).status,403);assert.equal(rows.profiles[0].role,'student');
  rows.profiles=[{id:'u',role:'admin'}];assert.equal((await post()).status,403);assert.equal(rows.profiles[0].role,'admin');rows.profiles=[];
  process.env.SA_TEACHER_AUTO_PROVISION_ENABLED='true';assert.equal((await post()).body.status,'PENDING_ACTIVATION');assert.equal(rpcCalls.length,0);
  process.env.SA_ACTIVE_TEACHER_EMAILS='a@chiangkham.ac.th';rpcFailure=true;assert.equal((await post()).status,500);assert.equal(rows.profiles.length,0);rpcFailure=false;
  res=await post();assert.equal(res.body.status,'CREATED');assert.equal(rows.profiles.length,1);assert.deepEqual(rpcCalls.at(-1),{p_user_id:'u',p_email:email,p_teacher_id:'1'});
  const calls=rpcCalls.length;assert.equal((await post()).body.status,'EXISTING_TEACHER');assert.equal(rpcCalls.length,calls);assert.equal(rows.profiles.length,1);
  res=await get();assert.equal(res.body.accessMode,'TEACHER_ASSIGNED');assert.deepEqual(res.body.items,[]);
  const callback=fs.readFileSync(path.join(root,'src/app/auth/complete/page.tsx'),'utf8');
  assert.ok(callback.indexOf('if (hasSportsAccess)')<callback.indexOf('if (!profileError && !profile && isCkwAccount)'));
  for(const file of ['src/app/auth/complete/page.tsx','src/app/teacher/club/page.tsx']){const parsed=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});assert.equal(parsed.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0)}
  console.log('PASS_SA35_2_TEACHER_ONBOARDING_MOCK');
})().catch(e=>{console.error(e);process.exitCode=1});
