/** Tests SA-43A.2 route behavior with in-memory Supabase, no real network. */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
let ts;try{ts=require('typescript');}catch{ts=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript');}
const code=fs.readFileSync(path.join(__dirname,'../patch-files/src/app/api/sa43-volunteer/route.ts'),'utf8');
const moduleJs=ts.transpileModule(code,{fileName:'route.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const profiles=[
 {id:'admin-uuid',role:'admin',full_name:'ผู้ดูแลระบบ'},
 {id:'teacher-uuid',role:'teacher',full_name:'ครูที่ปรึกษา'},
 {id:'student-uuid',role:'student',student_id_card:'10001',grade_level:'1',classroom:'1',full_name:'เด็กหนึ่ง'},
];
const students=[
 {id:1,student_id_card:'10001',full_name:'เด็กหนึ่ง',grade_level:'1',classroom:'1',no:1,is_active:true},
 {id:2,student_id_card:'10002',full_name:'เด็กสอง',grade_level:'1',classroom:'1',no:2,is_active:true},
 {id:3,student_id_card:'10003',full_name:'เด็กสาม',grade_level:'4',classroom:'2',no:1,is_active:true},
];
const store={profiles,student_database:students,system_settings:[{id:1,academic_year:'2569'}],sa43_social_records:[],sa43_activity_catalog:[],volunteer_records:[]};
const authUser=token=>({id:token==='admin'?'admin-uuid':token==='teacher'?'teacher-uuid':'student-uuid',
 email:token==='admin'?'admin@chiangkham.ac.th':token==='teacher'?'teacher@chiangkham.ac.th':'10001@chiangkham.ac.th',
 email_confirmed_at:'2026-12-01',identities:[{provider:'google'}]});
class Q{
 constructor(table){this.table=table;this.filters=[];this.action='SELECT';this.count=null;}
 select(fields,opt){this.fields=fields;if(opt)this.count=opt.count;return this;}
 order(){return this;}
 eq(k,v){this.filters.push(x=>x[k]===v);return this;}
 in(k,values){this.filters.push(x=>values.includes(x[k]));return this;}
 range(lo,hi){return Promise.resolve(this.result(lo,hi));}
 maybeSingle(){const result=this.result(0,0);return Promise.resolve({data:result.data[0]||null,error:null});}
 upsert(rows,opts){for(const row of (Array.isArray(rows)?rows:[rows])){
   const existing=store[this.table].find(x=> (this.table==='sa43_social_records'?x.event_key===row.event_key&&x.student_card===row.student_card:
     x.academic_year===row.academic_year&&x.name===row.name&&x.activity_kind===row.activity_kind));
   if(existing){if(opts.ignoreDuplicates)continue;Object.assign(existing,row);}
   else store[this.table].push({...row,id:store[this.table].length+1,revision:0,created_at:'2026-12-20T10:00:00Z'});
  }
  return Promise.resolve({data:[],error:null});}
 update(values){this.action='UPDATE';this.updates=values;return this;}
 result(lo=0,hi=999999){const all=store[this.table]||[];const matched=all.filter(x=>this.filters.every(f=>f(x)));
  if(this.action==='UPDATE'){matched.forEach(x=>Object.assign(x,this.updates));return {data:matched,error:null,count:matched.length};}
  return {data:matched.slice(lo,hi+1),error:null,count:matched.length};}
 then(resolve,reject){return Promise.resolve(this.result()).then(resolve,reject);}
}
function createClient(url,key,opt){const caller=!!opt?.global?.headers?.Authorization;
 return {auth:{getUser:async token=>({data:{user:authUser(token)},error:null})},from:table=>new Q(table),
  rpc:async(name,params)=>{
   if(name==='sa_advisor_my_class_23a')return {data:{academicYear:'2569',rooms:[{grade:'1',room:'1',students:students.slice(0,2).map(x=>({student_card:x.student_id_card,name:x.full_name,no:x.no}))}]},error:null};
   if(name==='sa43_list_group_events'){
      const groups=new Map();for(const r of store.sa43_social_records.filter(x=>x.academic_year===params.p_year&&x.event_scope!=='INDIVIDUAL')){
       if(!groups.has(r.event_key))groups.set(r.event_key,{event_key:r.event_key,activity_name:r.activity_name,activity_date:r.activity_date,activity_kind:r.activity_kind,event_scope:r.event_scope,roster_count:0,attended_count:0,absent_count:0,revision:r.revision,event_status:r.status});
       const x=groups.get(r.event_key);x.roster_count++;if(r.participated)x.attended_count++;else x.absent_count++;
      }
      return {data:[...groups.values()],error:null};
   }
   if(name==='sa43_cancel_group_event'){
     const rows=store.sa43_social_records.filter(r=>r.event_key===params.p_event_key);
     if(!rows.length||rows.some(r=>r.revision!==params.p_expected_revision))return {data:null,error:{code:'STALE'}};
     for(const r of rows){r.status='REJECTED';r.approved_minutes=0;r.revision++;}
     return {data:rows.length,error:null};
   }
   if(name==='sa43_revise_group_attendance'){
      const rows=store.sa43_social_records.filter(r=>r.event_key===params.p_event_key);
      if(!rows.length||rows.some(x=>x.revision!==params.p_expected_revision))return {data:null,error:{code:'STALE'}};
      for(const r of rows){r.participated=params.p_present_cards.includes(r.student_card);r.approved_minutes=r.participated?r.minutes_total:0;r.revision++;}
      return {data:rows.length,error:null};
   }
   return {data:null,error:{message:'unknown rpc'}};
  }};
}
const mod={exports:{}};
const fakeRequire=id=>id==='next/server'?{NextResponse:{json:(body,opt)=>({body,status:opt?.status||200})}}:
 id==='@supabase/supabase-js'?{createClient}:require(id);
new Function('require','module','exports','process',moduleJs)(fakeRequire,mod,mod.exports,{
 env:{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'private',STUDENT_ADMIN_EMAILS:'admin@chiangkham.ac.th'}
});
const api=mod.exports;
const today='2026-12-10',key1='11111111-1111-4111-8111-111111111111',key2='22222222-2222-4222-8222-222222222222',key3='33333333-3333-4333-8333-333333333333';
const req=(token,params={},body={})=>({headers:{get:()=>`Bearer ${token}`},nextUrl:{searchParams:new URLSearchParams(params)},json:async()=>body});
let tests=0;async function verify(name,run,expected){const res=await run();assert.equal(res.status,expected,name+': '+JSON.stringify(res.body));tests++;console.log('PASS',name);return res.body;}
(async()=>{
 const rooms=await verify('admin roster loads active central students',()=>api.GET(req('admin',{scope:'roster'})),200);
 assert.equal(rooms.rooms.length,2);
 await verify('teacher denied whole-school bulk',()=>api.POST(req('teacher',{}, {mode:'group',event_key:key2,scope:'ALL',activity_kind:'SPECIAL',activity_name:'ทำความสะอาด',activity_date:today,hours:1,minutes:0,absent_cards:[]})),403);
 await verify('student denied group creation',()=>api.POST(req('student',{}, {mode:'group',event_key:key2,scope:'ROOM',activity_kind:'NORMAL',activity_name:'ทำความสะอาด',activity_date:today,hours:1,minutes:0,absent_cards:[]})),403);
 const event=await verify('admin bulk activity whole school',()=>api.POST(req('admin',{}, {mode:'group',event_key:key1,scope:'ALL',activity_kind:'SPECIAL',activity_name:'ทำความสะอาด',activity_date:today,hours:1,minutes:0,absent_cards:['10002']})),200);
 assert.equal(event.count,3);assert.equal(event.absent,1);
 assert.equal(store.sa43_social_records.filter(x=>x.event_key===key1&&x.participated===false).length,1);
 assert.equal(store.sa43_social_records.find(x=>x.student_card==='10002').approved_minutes,0);
 tests++;console.log('PASS absent record receives zero minutes');
 const report=await verify('report excludes absent, separates special',()=>api.GET(req('admin',{scope:'report'})),200);
 assert.equal(report.summary.find(x=>x.student_card==='10002').approvedMinutes,0);
 assert.equal(report.summary.find(x=>x.student_card==='10001').specialMinutes,60);
 tests++;console.log('PASS normal/special/absence accounting');
 const change=await verify('admin changes group attendance',()=>api.PATCH(req('admin',{}, {mode:'group',event_key:key1,expected_revision:0,present_cards:['10001','10002','10003']})),200);
 assert.equal(change.updated,3);assert.equal(store.sa43_social_records.find(x=>x.student_card==='10002').approved_minutes,60);
 tests++;console.log('PASS corrected participant gets approved minutes');
 await verify('stale revision rejected',()=>api.PATCH(req('admin',{}, {mode:'group',event_key:key1,expected_revision:0,present_cards:['10001']})),409);
 await verify('teacher cannot edit whole-school event',()=>api.PATCH(req('teacher',{}, {mode:'group',event_key:key1,expected_revision:1,present_cards:['10001']})),403);
 await verify('teacher cannot cancel group activity',()=>api.PATCH(req('teacher',{}, {mode:'cancel-group',event_key:key1,expected_revision:1})),403);
 const teacher=await verify('teacher creates own classroom event',()=>api.POST(req('teacher',{}, {mode:'group',event_key:key2,scope:'ROOM',grade:'1',room:'1',activity_kind:'NORMAL',activity_name:'จิตอาสาหน้าห้อง',activity_date:today,hours:0,minutes:30,absent_cards:['10002']})),200);
 assert.equal(teacher.count,2);
 await verify('teacher cannot include another classroom',()=>api.POST(req('teacher',{}, {mode:'group',event_key:key3,scope:'ROOM',grade:'4',room:'2',activity_kind:'NORMAL',activity_name:'จิตอาสาหน้าห้อง',activity_date:today,hours:0,minutes:30,absent_cards:[]})),403);
 await verify('student own record starts pending',()=>api.POST(req('student',{}, {event_key:key3,activity_name:'บริการชุมชน',activity_date:today,hours:1,minutes:0,evidence_urls:[]})),200);
 const row=store.sa43_social_records.find(x=>x.event_key===key3);
 assert.equal(row.status,'PENDING');
 await verify('teacher approves with reduced duration',()=>api.PATCH(req('teacher',{}, {key:`new:${row.id}`,status:'APPROVED',approved_hours:0,approved_minutes:30})),200);
 assert.equal(row.approved_minutes,30);
 tests++;console.log('PASS teacher adjusts approved minutes');
 await verify('student cannot self-approve',()=>api.PATCH(req('student',{}, {key:`new:${row.id}`,status:'APPROVED'})),403);
 await verify('catalog creation denied to teacher',()=>api.POST(req('teacher',{}, {mode:'catalog',name:'ค่ายชุมชน',activity_kind:'SPECIAL',minutes_total:60})),403);
 await verify('catalog creation allowed to admin',()=>api.POST(req('admin',{}, {mode:'catalog',name:'ค่ายชุมชน',activity_kind:'SPECIAL',minutes_total:60})),200);
 await verify('admin can cancel entire event without deleting rows',()=>api.PATCH(req('admin',{}, {mode:'cancel-group',event_key:key1,expected_revision:1})),200);
 assert.equal(store.sa43_social_records.filter(r=>r.event_key===key1).length,3);
 const canceled=await verify('report excludes canceled hours',()=>api.GET(req('admin',{scope:'report'})),200);
 assert.equal(canceled.summary.find(r=>r.student_card==='10003').approvedMinutes,0);
 tests++;console.log('PASS cancellation preserves rows and excludes credit');
 await verify('canceled event cannot be edited by attendance update',()=>api.PATCH(req('admin',{}, {mode:'group',event_key:key1,expected_revision:2,present_cards:['10001']})),409);
 const cat=await verify('teacher reads official activity catalog',()=>api.GET(req('teacher',{scope:'catalog'})),200);
 assert.equal(cat.items[0].name,'ค่ายชุมชน');
 tests++;console.log('PASS catalog items shared without exposing direct write');
 console.log(`SUCCESS ${tests} API mock checks`);
})().catch(e=>{console.error('FAILED API mock:',e);process.exitCode=1;});
