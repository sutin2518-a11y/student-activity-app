'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ts = require('typescript');
const root = process.cwd();
const api = path.join(root, 'src/app/api/teacher/uniform-attendance/route.ts');
const ui = path.join(root, 'src/app/teacher/uniform/page.tsx');
const schema = path.join(root, 'sql/SA42/01-SA42-Attendance-Apply.sql');
let checks = 0;
function check(label, value) { assert.ok(value, label); checks++; }
function compile(file) {
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, isolatedModules: true }
  });
  const errors = (output.diagnostics || []).filter(x => x.category === ts.DiagnosticCategory.Error);
  check('TypeScript syntax ' + path.basename(file), errors.length === 0);
  return output.outputText;
}
const routeCode = compile(api), uiCode = compile(ui), schemaText = fs.readFileSync(schema, 'utf8');
check('Admin + teacher roles', routeCode.includes('STUDENT_ADMIN_EMAILS') && routeCode.includes('master_teacher_id'));
check('Server checks assignments', routeCode.includes('selectItem(ctx, body?.id)'));
check('Server cross-checks active master roster', routeCode.includes('student_database') && routeCode.includes('uniform_activities'));
check('Academic-year isolated attendance', routeCode.includes('sa42_uniform_attendance_sessions'));
check('Optimistic concurrency', routeCode.includes('p_revision') && schemaText.includes('SA42_REVISION_CONFLICT'));
check('Immutable audit rows', schemaText.includes('sa42_uniform_attendance_audit'));
check('RPC only service role', schemaText.includes('TO service_role') && schemaText.includes('FROM PUBLIC, anon, authenticated'));
check('Auto selects first authorized roster', uiCode.includes('setSelectedActivity(data.items[0])'));
check('Four statuses', ['มา','ลา','ป่วย','ขาด'].every(x=>routeCode.includes(x)));
check('SweetAlert confirmation', fs.readFileSync(ui, 'utf8').includes('Swal.fire'));
check('Legacy evaluation no auto-write', !uiCode.includes('setEvaluations('));
check('Complete roster required', routeCode.includes('body.marks.length !== students.length'));
check('Duplicate guard', routeCode.includes('Object.prototype.hasOwnProperty.call(incoming, mark.id)'));

// Small end-to-end API mock: validate real GET/POST route flow, role isolation and roster.
const db = {
  profiles: [{ id:'u-teacher', role:'teacher', full_name:'Teacher A' },{id:'u-admin',role:'admin',full_name:'Admin'}],
  system_settings: [{ academic_year: '2569' }],
  sa_teacher_directory_22b: [{ teacher_id: 20, directory_email:'teach@chiangkham.ac.th' }],
  teachers: [{id:20,full_name:'Teacher A'}],
  sa_uniform_teacher_registry_24b: [{source_key:'src20',source_name:'Teacher A',activity_name:'ลูกเสือ',grade:'1',master_teacher_id:20,academic_year:'2569',assignment_role:'TEACHER',is_active:true,level_1:null,level_2:null,level_3:null}],
  uniform_activities: [
    {id:1,academic_year:'2569',student_id_card:'1001',full_name:'Student A',grade_level:'ม.1',classroom:'1',no:1,activity_name:'ลูกเสือ',level_1:'A',level_2:'B',level_3:'C'},
    {id:2,academic_year:'2569',student_id_card:'1002',full_name:'Student B',grade_level:'ม.1',classroom:'1',no:2,activity_name:'ลูกเสือ',level_1:'A',level_2:'B',level_3:'C'},
    {id:3,academic_year:'2569',student_id_card:'2001',full_name:'Student C',grade_level:'ม.2',classroom:'1',no:1,activity_name:'ลูกเสือ',level_1:'A',level_2:'B',level_3:'C'},
  ],
  student_database: [
    {id:11,student_id_card:'1001',full_name:'Student A',grade_level:'ม.1',classroom:'1',no:1,is_active:true},
    {id:12,student_id_card:'1002',full_name:'Student B',grade_level:'ม.1',classroom:'1',no:2,is_active:true},
    {id:13,student_id_card:'2001',full_name:'Student C',grade_level:'ม.2',classroom:'1',no:1,is_active:true},
  ],
  sa42_uniform_attendance_sessions: [],
};
function createQuery(table) {
  let rows = [...(db[table] || [])], selectedCols = null;
  const obj = {
    select(cols){ selectedCols=cols; return obj; },
    eq(k,v){ rows=rows.filter(x=>String(x[k])===String(v)); return obj; },
    in(k,vs){rows=rows.filter(x=>vs.map(String).includes(String(x[k])));return obj;},
    lte(k,v){rows=rows.filter(x=>String(x[k])<=String(v));return obj;},
    order(k,{ascending=true}={}){rows.sort((a,b)=>String(a[k]).localeCompare(String(b[k]))*(ascending?1:-1));return obj;},
    range(start,end){return Promise.resolve({data:rows.slice(start,end+1),error:null});},
    maybeSingle(){return Promise.resolve({data:rows[0]??null,error:null});}
  };
  return obj;
}
const requests = [];
let currentToken = 'teacher';
function createClient(url,key) {
  return {
    auth: { getUser: async(token)=>({data:{user: {
      id:token==='admin'?'u-admin':'u-teacher',
      email:token==='admin'?'admin@chiangkham.ac.th':token==='outsider'?'test@gmail.com':'teach@chiangkham.ac.th',
      email_confirmed_at:'2026-12-01',identities:[{provider:'google'}]
    }},error:null})},
    from:createQuery,
    rpc: async (name,args) => {requests.push({name,args});return {data:1,error:null};}
  };
}
function localReq(url,token='teacher',body) {return {nextUrl:new URL(url),headers:new Map([['authorization','Bearer '+token]]),text:async()=>JSON.stringify(body||{})};}
const clean=v=>String(v??'').trim().normalize('NFC');
const deps={
 'next/server':{NextResponse:{json:(body,{status,headers})=>({body,status,headers})}},
 '@supabase/supabase-js':{createClient},
 '@/lib/sa-activity-match':{clean,gradeKey:v=>clean(v).replace(/^ม\.?\s*/, '')},
 '@/lib/sa-club-access':{clubActor:(directory,teachers,email)=>{
   const x=directory.filter(x=>x.directory_email===email);if(x.length!==1)return null;
   const t=teachers.find(t=>t.id===x[0].teacher_id);return t?{id:String(t.id),name:t.full_name}:null;
 }}
};
const mod={exports:{}};
const sandbox={module:mod,exports:mod.exports,require:name=>{if(!(name in deps))throw Error(name);return deps[name];},process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',STUDENT_ADMIN_EMAILS:'admin@chiangkham.ac.th'}},console,URL,Date,Intl,Set,Map,Error,Object,String,Number,JSON};
vm.runInNewContext(routeCode,sandbox,{filename:api});
(async()=>{
  const route=mod.exports,base='https://ckw.edu/api/teacher/uniform-attendance';
  let r=await route.GET(localReq(base,'teacher'));
  check('Teacher lists only assigned activity',r.status===200 && r.body.items.length===1 && r.body.items[0].grade==='1');
  const id=r.body.items[0].id;
  r=await route.GET(localReq(base+'?id='+encodeURIComponent(id)+'&date=2026-12-20','teacher'));
  check('Teacher receives actual master roster for assigned grade',r.status===200 && r.body.rows.length===2 && r.body.rows.every(x=>x.grade==='1'));
  check('History/session empty by default',r.body.revision===0 && Object.keys(r.body.marks).length===0);
  r=await route.GET(localReq(base+'?id=UNIFORM_ADMIN_foo&date=2026-12-20','teacher'));
  check('Teacher cannot view admin activity id',r.status===403);
  r=await route.GET(localReq(base+'?id='+encodeURIComponent(id)+'&date=2026-12-20','outsider'));
  check('Untrusted email is forbidden',r.status===403);
  r=await route.POST(localReq(base,'teacher',{id,date:'2026-12-20',revision:0,marks:[{id:'1001',status:'มา'}]}));
  check('Cannot save incomplete roster',r.status===409);
  r=await route.POST(localReq(base,'teacher',{id,date:'2026-12-20',revision:0,marks:[{id:'1001',status:'มา'},{id:'1002',status:'ป่วย'}]}));
  check('Successful save calls guarded RPC once',r.status===200 && requests.length===1 && requests[0].args.p_marks['1002']==='ป่วย');
  r=await route.GET(localReq(base,'admin'));
  check('Admin can access multiple current-year scopes',r.status===200 && r.body.items.some(x=>x.grade==='2'));
  console.log(`SA42_TEST_OK ${checks} assertions`);
})().catch(e=>{console.error(e);process.exitCode=1});
