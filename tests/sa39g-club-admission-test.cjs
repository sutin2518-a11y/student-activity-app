const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function compile(p){const r=ts.transpileModule(read(p),{fileName:p,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;}
let role=null,email='student@chiangkham.ac.th',id='00000000-0000-4000-8000-000000000001',google=true,staff=false,reads=[],calls=[];
const requestId='00000000-0000-4000-8000-000000000002';
const sample={id:requestId,requester:id,student_code:'12345',claimed_name:'Test Student',order_no:1,source_title:'Old Name',status:'PENDING',academic_year:'2569'};
function createClient(_url,key){return {auth:{getUser:async()=>({data:{user:{id,email,email_confirmed_at:'yes',identities:[{provider:google?'google':'email'}]}},error:null})},rpc:async(name,args)=>{assert.equal(key,'secret');calls.push({name,args});return {data:name==='sa39g_club_catalog'?[{order_no:1,source_title:'Old Name',club_name:'New Name'}]:{status:'OK'},error:null};},from(t){assert.equal(key,'secret');reads.push(t);let rows=({profiles:role?[{id,role}]:[],system_settings:[{academic_year:'2569'}],sa_teacher_directory_22b:staff?[{directory_email:email,teacher_id:1}]:[],sa39g_club_requests:[sample],student_database:[{student_id_card:'12345',full_name:'Test Student',is_active:true}],club_activities:[]})[t];assert.ok(rows,t);const q={select(){return q},eq(k,v){rows=rows.filter(r=>String(r[k])===String(v));return q},ilike(k,v){rows=rows.filter(r=>r[k]===v);return q},order(){return q},limit(n){return Promise.resolve({data:rows.slice(0,n),error:null})},range(a,b){return Promise.resolve({data:rows.slice(a,b+1),count:rows.length,error:null})},maybeSingle(){return Promise.resolve({data:rows[0]??null,error:null})}};return q;}};}
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://example.invalid',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SECRET_KEY:'secret',STUDENT_ADMIN_EMAILS:'admin@chiangkham.ac.th'});
const resolve=n=>n==='next/server'?{NextResponse:{json:(body,{status,headers})=>({body,status,headers})}}:n==='@supabase/supabase-js'?{createClient}:require(n);
function load(p){const m={exports:{}};new Function('require','module','exports',compile(p))(resolve,m,m.exports);return m.exports;}
const api=load('src/app/api/club-requests/route.ts'),students=load('src/app/api/admin/students/route.ts');
const req=(q='',body,token=true)=>({headers:new Headers(token?{authorization:'Bearer token'}:{}),nextUrl:new URL('https://example.invalid/?'+q),text:async()=>JSON.stringify(body)});
(async()=>{
 assert.equal((await api.GET(req('mode=catalog',null,false))).status,401);
 assert.equal((await api.GET(req('mode=queue'))).status,403);
 assert.equal((await api.GET(req('mode=inspect&id='+requestId))).status,403);
 assert.equal((await api.POST(req('',{action:'APPROVE',request_id:requestId,confirmed:true}))).status,403);
 reads=[];let r=await api.GET(req('mode=mine'));assert.equal(r.status,200);assert.ok(!reads.includes('student_database')&&!reads.includes('club_activities'));
 reads=[];r=await api.GET(req('mode=catalog'));assert.equal(r.body.items[0].club_name,'New Name');assert.ok(!reads.includes('club_activities'));
 const body={action:'SUBMIT',student_code:'12345',claimed_name:'Test Student',reason:'new',order_no:1,source_title:'Old Name',requester:'spoof'};
 r=await api.POST(req('',body));assert.equal(r.status,200);assert.equal(calls.at(-1).args.p_actor,id);assert.equal(calls.at(-1).args.p_payload.requester,undefined);
 assert.equal((await api.POST(req('',{...body,student_code:'bad'}))).status,400);
 staff=true;assert.equal((await api.GET(req('mode=mine'))).status,403);staff=false;google=false;assert.equal((await api.GET(req('mode=mine'))).status,403);google=true;
 role='admin';email='wrong@chiangkham.ac.th';assert.equal((await api.GET(req('mode=queue'))).status,403);
 email='admin@chiangkham.ac.th';reads=[];r=await api.GET(req('mode=queue'));assert.equal(r.status,200);assert.ok(!reads.includes('student_database')&&!reads.includes('club_activities'));
 r=await api.GET(req('mode=inspect&id='+requestId));assert.equal(r.body.master[0].student_id_card,'12345');assert.deepEqual(r.body.membership,[]);
 assert.equal((await api.POST(req('',{action:'APPROVE',request_id:requestId,confirmed:false}))).status,400);
 assert.equal((await api.POST(req('',{action:'REJECT',request_id:requestId,confirmed:true,note:''}))).status,400);
 assert.equal((await api.POST(req('',{action:'APPROVE',request_id:requestId,confirmed:true}))).status,200);
 const student={student_id_card:'12345',full_name:'Test Student',grade_level:'ม.1',classroom:'1',no:1,gender:'ชาย'};
 assert.equal((await students.POST(req('',{student,club:{order_no:1,source_title:'Old Name'}}))).status,200);assert.equal(calls.at(-1).args.p_action,'CREATE');assert.equal(calls.at(-1).args.p_payload.student.student_id_card,'12345');
 assert.equal((await students.POST(req('',{student}))).status,200);assert.equal(calls.at(-1).name,'manage_student_master');
 for(const p of ['src/app/admin/students/page.tsx','src/app/admin/club-requests/page.tsx','src/app/student/club/page.tsx','src/app/student/page.tsx','src/app/page.tsx','src/app/admin/layout.tsx','src/app/auth/complete/page.tsx','src/components/sa/ClubChoicePicker.tsx','src/lib/sa-club-request-client.ts'])compile(p);
 const sql=read('sql act/01-SA-39G-club-admission-apply.sql');assert.ok(sql.includes('LOCK TABLE public.student_database,public.club_activities IN SHARE ROW EXCLUSIVE MODE'));assert.ok(sql.includes('SA39G_ALREADY_ENROLLED'));assert.ok(sql.includes('SA39G_NAME_MISMATCH'));assert.ok(sql.includes('public.manage_student_master(\'CREATE\''));assert.ok(sql.includes('FROM PUBLIC,anon,authenticated'));assert.ok(!/UPDATE public\.club_activities|DELETE FROM public\.club_activities/i.test(sql));assert.ok(read('sql act/00-SA-39G-club-admission-rollback-test.sql').replace(/\r\n/g,'\n').endsWith('ROLLBACK;\n'));
 const {clubRoster}=load('src/lib/sa-club-access.ts');
 const master=[{id:10,student_id_card:'12345',full_name:'Test Student',grade_level:'ม.1',classroom:'1',no:1,is_active:true}];
 const legacy=[{id:1,academic_year:'2569',student_id:'12345',full_name:'Test Student',grade_level:'ม.1',classroom:'1',no:'1',club_name:'Old Name'}];
 assert.deepEqual(clubRoster('2569','Old Name',legacy,master).rows.map(r=>r.student_id),['12345']);
 console.log('PASS_SA39G_CLUB_ADMISSION_API_MOCK');
})().catch(e=>{console.error(e);process.exitCode=1});
