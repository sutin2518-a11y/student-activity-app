const fs=require('fs'),assert=require('node:assert/strict'),ts=require('typescript');
const manager='src/components/group-sports/OpeningCeremonyManager.tsx',api='src/app/api/group-sports/opening-management/route.ts';
const read=f=>fs.readFileSync(f,'utf8');
const ui=read(manager),src=read(api),sql=read('supabase/migrations/202612040104_sports_opening_admin_reopen.sql');
let n=0;
async function test(name,fn){await fn();n++;console.log('PASS '+name);}
const compile=(s,f)=>ts.transpileModule(s,{fileName:f,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
let principal=true,allowed=true,calls=[];
const rows=[{school_id:'a',has_word:true,status:'accepted'},{school_id:'b',has_word:true,status:'returned'},{school_id:'c',has_word:true,status:'submitted'},{school_id:'d',has_word:false,status:'not_submitted'}];
const mocks={
 'next/server':{NextResponse:{json:(data,opts)=>({data,status:opts.status})}},
 'xlsx':{},
 '@/lib/group-sports/opening-export':{},
 '@/lib/group-sports/opening-server':{openingAccess:async()=>allowed?{principal,competitionId:'comp'}:null,openingRoster:async()=>rows,userScopedClient:()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:{status:'returned'}}}})},
 '@/lib/group-sports/school-auth-server':{messageOf:e=>String(e),readBearer:()=> 'jwt',validUUID:v=>v==='school'},
};
const exportsStub={};new Function('require','exports',compile(src,api).outputText)(name=>{if(!(name in mocks))throw Error(name);return mocks[name]},exportsStub);
const request=(data)=>({json:async()=>data});
const body={school_id:'school',revision:2,status:'returned',note:'request'};
(async()=>{
for(const f of [manager,api])await test('TS syntax '+f,()=>assert.deepEqual((compile(read(f),f).diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error),[]));
await test('principal-only UI with confirmation',()=>{assert(ui.includes('data.principal&&<button'));assert(ui.includes('if(!data?.principal||busy'));assert(ui.includes('await sportsConfirm(`ยืนยันยกเลิกการส่ง'));assert(ui.includes("action:'reopen'"))});
await test('principal reopen routes to new RPC',async()=>{principal=true;allowed=true;calls=[];const r=await exportsStub.PATCH(request({...body,action:'reopen'}));assert.equal(r.status,200);assert.deepEqual(calls,[{name:'sports_opening_reopen_submission_v1',args:{p_comp:'comp',p_school:'school',p_revision:2,p_note:'request'}}]);});
await test('delegate cannot reopen',async()=>{principal=false;calls=[];const r=await exportsStub.PATCH(request({...body,action:'reopen'}));assert.equal(r.status,403);assert.equal(calls.length,0)});
await test('unauthorized cannot reopen',async()=>{allowed=false;calls=[];const r=await exportsStub.PATCH(request({...body,action:'reopen'}));assert.equal(r.status,403);assert.equal(calls.length,0);allowed=true;});
await test('existing delegate correction stays available',async()=>{principal=false;calls=[];const r=await exportsStub.PATCH(request(body));assert.equal(r.status,200);assert.equal(calls[0].name,'sports_opening_return_document_v1')});
await test('unknown action or missing reason rejected',async()=>{calls=[];assert.equal((await exportsStub.PATCH(request({...body,action:'unknown'}))).status,400);assert.equal((await exportsStub.PATCH(request({...body,note:''}))).status,400);assert.equal(calls.length,0)});
await test('ZIP status counts use same eligible filter',()=>{assert.equal((src.match(/rows\.filter\(readyWord\)/g)||[]).length,2);const expr=src.match(/function readyWord\([^\n]+\) \{\n return ([^;]+);/)[1];assert.deepEqual(rows.filter(new Function('r','return '+expr)).map(r=>r.school_id),['a','c']);assert(src.includes('wordDocument(access,schoolId)'))});
await test('SQL principal scope and audited delegation',()=>{for(const s of ['auth.uid() is null','sports_stage3_admin(p_comp)','sports_opening_return_document_v1(p_comp,p_school,p_revision,v_prefix||v_note)','from public, anon, authenticated','install migration 103 first'])assert(sql.includes(s),s);assert(!/\b(update|insert into|delete from|truncate|drop table)\b/i.test(sql));});
console.log(`${n}/${n} checks passed`);
})().catch(e=>{console.error(e);process.exitCode=1});
