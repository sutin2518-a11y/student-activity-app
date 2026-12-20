// SA43 mocked server API authorization/flow tests. No Supabase/network calls.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript');
const SRC=fs.readFileSync(path.join(__dirname,'..','patch-files/src/app/api/sa43-volunteer/route.ts'),'utf8');
const code=ts.transpileModule(SRC,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const users={
 teacher:{id:'u-teacher',email:'teacher@chiangkham.ac.th',email_confirmed_at:'yes',identities:[{provider:'google'}]},
 student:{id:'u-student',email:'student@chiangkham.ac.th',email_confirmed_at:'yes',identities:[{provider:'google'}]},
 admin:{id:'u-admin',email:'admin@chiangkham.ac.th',email_confirmed_at:'yes',identities:[{provider:'google'}]},
};
const db={
 profiles:[
 {id:'u-teacher',role:'teacher',full_name:'Teacher',student_id_card:null},
 {id:'u-student',role:'student',full_name:'Student 1001',student_id_card:'1001',grade_level:'ม.1',classroom:'1'},
 {id:'u-admin',role:'admin',full_name:'Admin'},
 ],
 system_settings:[{academic_year:'2569'}],
 student_database:[
  {id:1,student_id_card:'1001',full_name:'Student 1001',grade_level:'ม.1',classroom:'1',is_active:true,no:1},
  {id:2,student_id_card:'1002',full_name:'Student 1002',grade_level:'ม.1',classroom:'1',is_active:true,no:2},
  {id:3,student_id_card:'2001',full_name:'Student 2001',grade_level:'ม.2',classroom:'1',is_active:true,no:1},
 ],
 sa43_social_records:[], volunteer_records:[],
};
class Query{
 constructor(table){this.table=table;this.filters=[];this.action='read';this.payload=null;this.countWanted=false;this.rangeBounds=null;}
 select(_fields,opts){this.countWanted=opts?.count==='exact';return this;}
 eq(k,v){this.filters.push(r=>String(r[k])===String(v));return this;}
 in(k,values){this.filters.push(r=>values.some(v=>String(v)===String(r[k])));return this;}
 order(){return this;}
 lte(k,v){this.filters.push(r=>String(r[k])<=String(v));return this;}
 limit(n){this.rangeBounds=[0,n-1];return this;}
 range(a,b){this.rangeBounds=[a,b];return Promise.resolve(this.result());}
 maybeSingle(){const out=this.result();return Promise.resolve({data:out.data[0]||null,error:null});}
 update(payload){this.action='update';this.payload=payload;return this;}
 upsert(payload,opts){const rows=Array.isArray(payload)?payload:[payload];for(const row of rows){if(!db[this.table].some(x=>x.event_key===row.event_key&&x.student_card===row.student_card))db[this.table].push({...row,id:db[this.table].length+1,revision:0,created_at:'2026-12-20T00:00:00Z'});}return Promise.resolve({error:null,data:[]});}
 result(){let rows=db[this.table].filter(row=>this.filters.every(f=>f(row)));const count=rows.length;
  if(this.action==='update'){for(const row of rows)Object.assign(row,this.payload);}
  if(this.rangeBounds)rows=rows.slice(this.rangeBounds[0],this.rangeBounds[1]+1);
  return {data:rows.map(r=>({...r})),error:null,count};}
 then(ok,bad){return Promise.resolve(this.result()).then(ok,bad);}
}
function createClient(url,key){return {
 auth:{getUser:async token=>({data:{user:users[token]||null},error:users[token]?null:new Error('login')})},
 from:table=>{if(!db[table])throw Error('Unexpected table '+table);return new Query(table);},
 rpc:async name=>{if(name==='sa_advisor_my_class_23a')return {data:{academicYear:'2569',rooms:[{grade:'ม.1',room:'1',students:[{student_card:'1001',name:'Student 1001',no:1},{student_card:'1002',name:'Student 1002',no:2}]}]},error:null};
  return {data:false,error:null};},
 };}
const output={};const processStub={env:{NEXT_PUBLIC_SUPABASE_URL:'http://db',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SECRET_KEY:'secret',STUDENT_ADMIN_EMAILS:'admin@chiangkham.ac.th'}};
vm.runInNewContext(code,{exports:output,module:{exports:output},require:id=>{
 if(id==='next/server')return {NextResponse:{json:(body,opts)=>({status:opts?.status||200,body})}};
 if(id==='@supabase/supabase-js')return {createClient};throw Error('Bad module '+id);},
 process:processStub,console,Date,Intl,Map,Set,Promise,Number,JSON,String,Error,RegExp,Array,Object}, {filename:'sa43-mocked-route.js'});
const req=(token,body={},params={})=>({headers:{get:()=>`Bearer ${token}`},nextUrl:{searchParams:new URLSearchParams(params)},json:async()=>body});
(async()=>{
 let r=await output.GET(req('teacher',{}, {scope:'teacher'}));assert.equal(r.status,200);assert.equal(r.body.rooms.length,1);console.log('PASS teacher assigned-room listing');
 let e={event_key:'00000000-0000-4000-8000-000000000001',student_cards:['1001','1002'],activity_name:'กิจกรรมบำเพ็ญประโยชน์',activity_date:'2026-12-01',hours:2,minutes:30};
 r=await output.POST(req('teacher',e));assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(db.sa43_social_records.length,2);assert(db.sa43_social_records.every(x=>x.status==='APPROVED'));console.log('PASS teacher batch without student profiles');
 r=await output.POST(req('teacher',{...e,event_key:'00000000-0000-4000-8000-000000000002',student_cards:['2001']}));assert.equal(r.status,403);assert.equal(db.sa43_social_records.length,2);console.log('PASS teacher denied outside assigned room');
 r=await output.POST(req('teacher',e));assert.equal(r.status,200);assert.equal(db.sa43_social_records.length,2);console.log('PASS idempotent batch retry');
 r=await output.POST(req('student',{...e,event_key:'00000000-0000-4000-8000-000000000003',student_cards:['1002']}));assert.equal(r.status,403);console.log('PASS student denied selecting another student');
 r=await output.POST(req('student',{event_key:'00000000-0000-4000-8000-000000000004',activity_name:'จิตอาสาชุมชน',activity_date:'2026-12-01',hours:1,minutes:0}));assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(db.sa43_social_records.length,3);assert.equal(db.sa43_social_records.at(-1).status,'PENDING');console.log('PASS student submits pending only');
 r=await output.PATCH(req('student',{key:'new:3',status:'APPROVED'}));assert.equal(r.status,403);console.log('PASS student denied self-approval');
 r=await output.GET(req('student',{}, {scope:'student'}));assert.equal(r.status,200);assert.equal(r.body.totalMinutes,150);console.log('PASS student current-year approved minutes only');
 r=await output.GET(req('student',{}, {scope:'report'}));assert.equal(r.status,403);console.log('PASS student denied admin report');
 r=await output.GET(req('admin',{}, {scope:'report'}));assert.equal(r.status,200);assert(r.body.summary.find(s=>s.student_card==='1002').approvedMinutes===150);console.log('PASS admin current-year aggregation');
 console.log('SA43 mock runtime: 10/10 PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
