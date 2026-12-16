const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const files=['src/app/api/profile/me/route.ts','src/hooks/useUserRole.ts','src/app/teacher/volunteer/page.tsx','src/app/admin/volunteer-reports/page.tsx','src/components/admin/AdminHeader.tsx'];
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
files.forEach(compile);
let user={id:'self-id',email:'staff@chiangkham.ac.th',email_confirmed_at:'confirmed',identities:[{provider:'google'}]}, profile={id:'self-id',full_name:'Example',role:'teacher',student_id_card:'private'}, authError=null, dbError=null, reads=0, tokenSeen='';
function createClient(_url,key){return {auth:{getUser:async(token)=>{assert.equal(key,'anon');tokenSeen=token;return {data:{user},error:authError};}},from(table){assert.equal(key,'secret');assert.equal(table,'profiles');reads++;return {select(fields){assert.equal(fields,'id,full_name,role');return this;},eq(field,value){assert.equal(field,'id');assert.equal(value,user.id);return this;},async maybeSingle(){return {data:profile,error:dbError};}};}};}
const mod={exports:{}};
new Function('require','module','exports',compile(files[0]))(n=>n==='next/server'?{NextResponse:{json:(body,{status,headers})=>({body,status,headers})}}:n==='@supabase/supabase-js'?{createClient}:require(n),mod,mod.exports);
process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.invalid';process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='anon';process.env.SUPABASE_SECRET_KEY='secret';process.env.STUDENT_ADMIN_EMAILS='admin@chiangkham.ac.th';
const get=token=>mod.exports.GET({headers:new Headers(token?{authorization:`Bearer ${token}`}:{ }),nextUrl:new URL('https://example.invalid/api/profile/me?id=other-id&role=admin')});
(async()=>{
 assert.equal((await get()).status,401);assert.equal(reads,0);
 authError={message:'invalid'};assert.equal((await get('bad')).status,401);assert.equal(reads,0);authError=null;
 let r=await get('verified');assert.equal(tokenSeen,'verified');assert.equal(r.status,200);assert.deepEqual(r.body.profile,{id:'self-id',full_name:'Example',role:'teacher'});assert.equal(r.headers['Cache-Control'],'private, no-store');assert.equal(r.headers.Vary,'Authorization');
 profile.role='student';assert.equal((await get('verified')).body.profile.role,'student');
 profile.role='admin';assert.equal((await get('verified')).status,403);
 user.email='admin@chiangkham.ac.th';assert.equal((await get('verified')).body.profile.role,'admin');
 user.email='external@example.com';assert.equal((await get('verified')).status,403);
 user.email='admin@chiangkham.ac.th';user.identities=[{provider:'email'}];assert.equal((await get('verified')).status,403);user.identities=[{provider:'google'}];
 user.email_confirmed_at=null;assert.equal((await get('verified')).status,403);user.email_confirmed_at='yes';
 profile.role='unknown';assert.equal((await get('verified')).status,403);
 profile=null;r=await get('verified');assert.equal(r.status,200);assert.equal(r.body.status,'NOT_PROVISIONED');assert.equal(r.body.profile,null);
 dbError={message:'private error'};r=await get('verified');assert.equal(r.status,503);assert.ok(!JSON.stringify(r.body).includes('private error'));dbError=null;
 delete process.env.SUPABASE_SECRET_KEY;delete process.env.SUPABASE_SERVICE_ROLE_KEY;assert.equal((await get('verified')).status,503);
 assert.equal(mod.exports.POST,undefined);assert.equal(mod.exports.PATCH,undefined);assert.equal(mod.exports.DELETE,undefined);
 for(const p of files.slice(2)){const s=read(p);assert.ok(!/\.from\(["']profiles["']\)\s*\.(insert|update|upsert|delete)\s*\(/.test(s),p);assert.ok(!/getOrCreateProfileId/.test(s),p);assert.ok(!/\.from\(["']volunteer_records["']\)\s*\.(insert|update|upsert|delete)\s*\(/.test(s),p);}
 assert.ok(read(files[1]).includes('/api/profile/me'));assert.ok(!read(files[1]).includes('.from("profiles")'));
 console.log('PASS_SA38B11_PROFILE_API_MOCK');
})().catch(e=>{console.error(e);process.exitCode=1;});
