/* SA55.10.11 — ROTC admin authorization & announcement attribution checks.
   Uses mocked Supabase; does not connect to your production database.
   Run: node tests/sa55.10.11-rotc-admin.cjs */
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const path=require('node:path');
const ts=require('typescript');
const project=path.resolve(__dirname,'..');
const actorSource=fs.readFileSync(path.join(project,'src/lib/rotc/server.ts'),'utf8');
const apiSource=fs.readFileSync(path.join(project,'src/app/api/rotc/route.ts'),'utf8');
const clientSource=fs.readFileSync(path.join(project,'src/app/rotc/page.tsx'),'utf8');
const sql=fs.readFileSync(path.join(project,'sql/SA55/20-sa551011-rotc-admin-announcer.sql'),'utf8');

// Parse all three Next.js files exactly as TypeScript/JSX, before running mocks.
for(const [name,source,kind] of [
 ['server.ts',actorSource,ts.ScriptKind.TS],
 ['route.ts',apiSource,ts.ScriptKind.TS],
 ['page.tsx',clientSource,ts.ScriptKind.TSX]
]){
 const sf=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,kind);
 assert.equal(sf.parseDiagnostics.length,0,`${name} has TypeScript parser errors`);
}

// Enforce security invariants and fail if later edits remove the critical gates.
assert.match(actorSource,/google=user\.identities\?\.some\(i=>i\.provider==="google"\)/);
assert.match(actorSource,/isSchoolMainAdmin\(email,profileQ\.data\?\.role\)/);
assert.match(actorSource,/sa_rotc_admin_accounts/);
assert.match(actorSource,/rotcAdminQ\.data\?\.is_active===true/);
assert.match(apiSource,/if\(!actor\.isAdmin\)throw new RotcError\("เฉพาะแอดมิน นศท\. สามารถแก้ผู้ประกาศ"/);
assert.match(apiSource,/sa_rotc_assign_activity_announcer/);
assert.match(apiSource,/announced_by:actor\.email/);
assert.match(clientSource,/ผู้ประกาศ \$\{act\.announced_by\|\|act\.created_by\|\|"–"\}/);
assert.match(sql,/REVOKE ALL ON public\.sa_rotc_admin_accounts FROM PUBLIC, anon, authenticated/);
assert.match(sql,/GRANT SELECT ON public\.sa_rotc_admin_accounts TO service_role/);
assert.match(sql,/INSERT INTO public\.sa_rotc_activity_change_audit/);
assert.doesNotMatch(sql,/UPDATE\s+public\.profiles\b/i);
assert.doesNotMatch(sql,/UPDATE\s+public\.sa_rotc_activities\s+SET\s+created_by\b/i);

// Execute actual rotcActor function with a stub Supabase implementation.
const code=ts.transpileModule(actorSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const fixtures={
 year:'2569',
 student:{student_code:'32556',company:'4',email:'32556@chiangkham.ac.th'},
};
async function setup({email,mainAdmin=false,rotcAdmin=false,adminActive=true,teacher=false,teacherActive=true,adminTableMissing=false}){
 const responses={
  sa_rotc_config:{academic_year:fixtures.year,pass_activities:5},
  profiles:{role:mainAdmin?'admin':'teacher'},
  sa_rotc_admin_accounts:rotcAdmin?{email,is_active:adminActive}:null,
  sa_rotc_instructors:teacher?{email,name:'ครูทดสอบ',company:'1',is_active:teacherActive,training_years:[1],can_view_all_evaluations:false}:null,
  sa_rotc_students:email.startsWith('32556@')?fixtures.student:null,
 };
 let selectCalls=[];
 const db={from(table){let q={select(){return q},eq(){return q},maybeSingle:async()=>{
    selectCalls.push(table);
    if(table==='sa_rotc_admin_accounts'&&adminTableMissing)return {data:null,error:{code:'42P01',message:'relation public.sa_rotc_admin_accounts does not exist'}};
    return {data:responses[table]??null,error:null};
   }};return q;}};
 const stubSupabase={createClient(_url,key){return key==='anon'?{
  auth:{getUser:async()=>({data:{user:{id:'uuid-user',email,email_confirmed_at:new Date().toISOString(),identities:[{provider:'google'}]}},error:null})}
 }:db;}};
 const module={exports:{}};
 const mockRequire=(id)=>id==='server-only'?{}:
   id==='@supabase/supabase-js'?stubSupabase:
   id==='@/lib/sa-main-admin'?{isSchoolMainAdmin:(a,role)=>a==='sutin@chiangkham.ac.th'&&role==='admin'}:
   (()=>{throw new Error('Unexpected import '+id)})();
 const fn=vm.runInNewContext('(function(require,module,exports){'+code+'\n})',{process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://mock.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SECRET_KEY:'secret'}}});
 fn(mockRequire,module,module.exports);
 return {actor:await module.exports.rotcActor({headers:{get(name){return name==='authorization'?'Bearer token':null}}}),calls:selectCalls};
}
(async()=>{
 const main=await setup({email:'sutin@chiangkham.ac.th',mainAdmin:true});
 assert.equal(main.actor.isAdmin,true);
 assert.equal(main.actor.adminScope,'school');
 assert(!main.calls.includes('sa_rotc_admin_accounts'),'school admin should not depend on ROTC admin registry');
 const rotc=await setup({email:'pacharpol@chiangkham.ac.th',rotcAdmin:true,teacher:true});
 assert.equal(rotc.actor.isAdmin,true);
 assert.equal(rotc.actor.adminScope,'rotc');
 assert.equal(rotc.actor.company,'ทุกกองร้อย');
 assert.deepEqual(Array.from(rotc.actor.evaluationYears),[1,2,3]);
 const teacher=await setup({email:'teacher@chiangkham.ac.th',teacher:true});
 assert.equal(teacher.actor.isAdmin,false);
 assert.equal(teacher.actor.company,'1');
 const disabled=await setup({email:'pacharpol@chiangkham.ac.th',rotcAdmin:true,adminActive:false,teacher:true});
 assert.equal(disabled.actor.isAdmin,false);
 const student=await setup({email:'32556@chiangkham.ac.th'});
 assert.equal(student.actor.role,'student');
 assert.equal(student.actor.isAdmin,undefined);
 const legacy=await setup({email:'teacher@chiangkham.ac.th',teacher:true,adminTableMissing:true});
 assert.equal(legacy.actor.role,'teacher');
 console.log('SA55.10.11: 6 mocked actor cases passed + TypeScript AST + database security checks');
})().catch(e=>{console.error(e);process.exitCode=1});
