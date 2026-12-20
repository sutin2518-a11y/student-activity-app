'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const ts=require('typescript');
const root=process.cwd();
const helper=path.join(root,'src/lib/sa43-advisor-mail.ts');
const api=path.join(root,'src/app/api/sa43-volunteer/route.ts');
const teacher=path.join(root,'src/app/teacher/volunteer/page.tsx');
const student=path.join(root,'src/app/volunteer/page.tsx');
const cron=path.join(root,'src/app/api/sa43-notifications/dispatch/route.ts');
const targets=[helper,api,teacher,student,cron];
for(const f of targets){
 assert(fs.existsSync(f),`Required file missing: ${f}`);
 const raw=fs.readFileSync(f,'utf8');
 const result=ts.transpileModule(raw,{fileName:f,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:f.endsWith('.tsx')?ts.JsxEmit.ReactJSX:ts.JsxEmit.Preserve},reportDiagnostics:true});
 const errors=(result.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error);
 assert.equal(errors.length,0,`${f}: ${errors.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join('; ')}`);
}
assert(fs.readFileSync(api,'utf8').includes('ctx.type==="teacher" && str(row.status)!=="PENDING"'));
console.log('PASS 5 TS/TSX syntax checks + single-review guard');
const tsHelper=fs.readFileSync(helper,'utf8');
const js=ts.transpileModule(tsHelper,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
new Function('module','exports','require',js)(mod,mod.exports,(name)=>{
 if(name==='server-only')return {};
 throw Error('Unexpected import '+name);
});
const notify=mod.exports.notifyAdvisersForRecord;
assert.equal(typeof notify,'function');
const oldEnv={...process.env};
process.env.SA43_EMAIL_LIVE_ENABLED='true';
process.env.RESEND_API_KEY='test-secret';
process.env.SA43_EMAIL_FROM='CKW <no-reply@example.org>';
process.env.SA43_APP_BASE_URL='https://student-activity-app-1.vercel.app';
const oldFetch=global.fetch;
function mockDb(records){
 const rows=records;
 return {
  rows,
  from:()=>({select:()=>({eq:async()=>({data:rows.map(x=>({status:x.status})),error:null})})}),
  rpc:async(name,args)=>{
   if(name==='sa43_enqueue_advisor_emails')return {error:null,data:0};
   if(name==='sa43_claim_advisor_emails')return {error:null,data:rows.filter(x=>x.status==='PENDING').map(x=>({
     queue_id:x.id,record_id:args.p_record_id,recipient_email:x.email,claim_key:`claim-${x.id}`,
     activity_name:'เก็บขยะ',activity_date:'2026-12-20',student_name:'นักเรียนทดสอบ',grade:'1',room:'1',
   }))};
   if(name==='sa43_finish_advisor_email'){
     const row=rows.find(x=>x.id===args.p_queue_id);assert(row);row.status=args.p_sent?'SENT':'FAILED';
     return {error:null,data:true};
   }
   throw Error('Unexpected RPC '+name);
  },
 };
}
(async()=>{
 let calls=[];
 global.fetch=async(url,opts)=>{
  calls.push({url,headers:opts.headers,to:JSON.parse(opts.body).to});
  return {ok:true,status:200,json:async()=>({id:'mail-'+calls.length})};
 };
 const db=mockDb([
  {id:101,status:'PENDING',email:'advisor1@chiangkham.ac.th'},
  {id:102,status:'PENDING',email:'advisor2@chiangkham.ac.th'},
 ]);
 const result=await notify(db,77);
 assert.equal(result.state,'SENT');assert.equal(result.queued,2);assert.equal(result.sent,2);
 assert.equal(calls.length,2);
 assert.deepEqual(calls.map(c=>c.to[0]).sort(),['advisor1@chiangkham.ac.th','advisor2@chiangkham.ac.th']);
 assert.deepEqual(calls.map(c=>c.headers['Idempotency-Key']).sort(),['sa43a3-email-101','sa43a3-email-102']);
 assert(calls.every(c=>!JSON.stringify(c).includes('access_token')));
 const result2=await notify(db,77);assert.equal(result2.state,'SENT');assert.equal(calls.length,2);
 console.log('PASS two recipients, stable idempotency key, link without token, no re-send');
 process.env.SA43_EMAIL_LIVE_ENABLED='false';
 const queued=await notify(mockDb([{id:104,status:'PENDING',email:'advisor1@chiangkham.ac.th'},{id:105,status:'PENDING',email:'advisor2@chiangkham.ac.th'}]),78);
 assert.equal(queued.state,'MAIL_NOT_CONFIGURED');assert.equal(calls.length,2);
 console.log('PASS disabled/test mode never sends');
 const missing=await notify(mockDb([]),79);
 assert.equal(missing.state,'INCOMPLETE_ADVISERS');
 console.log('PASS missing adviser emails do not silently report delivery');
 console.log('PASS SA-43A.3 mocked tests');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{global.fetch=oldFetch;process.env=oldEnv;});
