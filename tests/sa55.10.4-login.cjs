'use strict';
// Offline regression checks for ROTC identity gate (no database connection).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let ts;
try { ts = require('typescript'); }
catch { console.error('ต้องติดตั้ง dependencies ก่อน: npm install'); process.exit(2); }

const src=fs.readFileSync(path.join(process.cwd(),'src/lib/rotc/server.ts'),'utf8');
const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(out.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0, 'TS transpile failed');

async function actorFor(c) {
  const seen=[];
  const user={id:'id-1',email:c.email??'teacher@chiangkham.ac.th',email_confirmed_at:'2026-12-01T00:00:00Z',identities:[{provider:'google'}]};
  const db={from(table){
    const state={table,fields:'',filters:[]};
    const q={
      select(fields){state.fields=fields;return q;},
      eq(field,value){state.filters.push([field,value]);return q;},
      async maybeSingle(){
        seen.push({table:state.table,fields:state.fields});
        if(table==='sa_rotc_config')return {data:{academic_year:'2569',pass_activities:5},error:c.configError??null};
        if(table==='profiles')return {data:{role:c.role??'teacher'},error:c.profileError??null};
        if(table==='sa_rotc_instructors'){
          if(state.fields==='email,name,company,is_active')return {data:c.instructor??null,error:c.baseError??null};
          if(state.fields==='training_years,can_view_all_evaluations')return c.optionalError?{data:null,error:c.optionalError}:{data:c.optional??{},error:null};
          throw Error('Unexpected instructor column select: '+state.fields);
        }
        if(table==='sa_rotc_students')return {data:c.student??null,error:null};
        throw Error('Unexpected table '+table);
      }
    }; return q;
  }};
  const module={exports:{}};
  const context={module,exports:module.exports,process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service'}}};
  const getModule=n=>{
    if(n==='server-only')return {};
    if(n==='@supabase/supabase-js')return {createClient:(url,key)=>key==='anon'?{auth:{getUser:async()=>({data:{user},error:null})}}:db};
    if(n==='@/lib/sa-main-admin')return {isSchoolMainAdmin:(email,role)=>role==='admin' && email==='sutin@chiangkham.ac.th'};
    throw Error('Unexpected module '+n);
  };
  vm.runInNewContext(`(function(require,module,exports,process){${out.outputText}\n})`,context)(getModule,module,module.exports,context.process);
  const req={headers:{get(k){return k==='authorization'?'Bearer test-token':'';}}};
  try {return {actor:await module.exports.rotcActor(req),seen};}
  catch(error){return {error,seen};}
}

(async()=>{
  const admin=await actorFor({email:'sutin@chiangkham.ac.th',role:'admin'});
  assert.equal(admin.actor?.isAdmin,true);
  assert.equal(admin.actor?.company,'ทุกกองร้อย');
  assert.ok(!admin.seen.some(x=>x.table==='sa_rotc_instructors'), 'Admin must not query instructor table');

  const legacy=await actorFor({instructor:{email:'teacher@chiangkham.ac.th',name:'ครู ก',company:'2',is_active:true},optionalError:{code:'42703',message:'column sa_rotc_instructors.training_years does not exist'}});
  assert.equal(legacy.actor?.role,'teacher');
  assert.equal(legacy.actor?.company,'2');
  assert.equal(legacy.actor?.evaluationAll,false);
  assert.equal(legacy.actor?.evaluationYears?.length,0);

  const current=await actorFor({instructor:{email:'teacher@chiangkham.ac.th',name:'ครู ก',company:'1',is_active:true},optional:{training_years:[1,3],can_view_all_evaluations:false}});
  assert.equal(current.actor?.evaluationYears?.join(','),'1,3');

  const student=await actorFor({email:'33307@chiangkham.ac.th',role:'student',student:{student_code:'33307',company:'1',email:'33307@chiangkham.ac.th'}});
  assert.equal(student.actor?.role,'student');
  assert.equal(student.seen.filter(x=>x.table==='sa_rotc_instructors').length,1,'Students do not query optional instructor permissions');

  const absent=await actorFor({instructor:{email:'teacher@chiangkham.ac.th',name:'ครู ก',company:'1',is_active:true},optionalError:{code:'42501',message:'permission denied'}});
  assert.equal(absent.error?.status,503,'Permission failures must not be silently ignored');

  const notAdmin=await actorFor({email:'other@chiangkham.ac.th',role:'admin'});
  assert.equal(notAdmin.error?.status,403,'Non-allowlisted admin must not get ROTC access');

  const noTeacher=await actorFor({email:'teacher@chiangkham.ac.th',role:'teacher',baseError:{code:'42P01',message:'relation missing'}});
  assert.equal(noTeacher.error?.status,503,'Core instructor lookup cannot be bypassed');

  const inactive=await actorFor({instructor:{email:'teacher@chiangkham.ac.th',name:'ครู ก',company:'2',is_active:false}});
  assert.equal(inactive.error?.status,403,'Inactive instructor cannot enter as teacher');

  console.log('PASS SA55.10.4: admin, legacy schema teacher, current schema teacher, student, fail-closed x4');
})().catch(e=>{console.error(e);process.exitCode=1;});
