// Local only. Run from the application root. No writes, no network.
'use strict';
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const dir=process.argv[2]||__dirname;
let failures=0;
function test(label,fn){
 try{let v=fn(); console.log('OK',label);return v}
 catch(e){console.log('STOP',label, ['ENOENT','ENOTDIR','EISDIR','EACCES','EPERM'].includes(e.code)?e.code:e.safe||'INVALID');failures++}
}
function need(value,safe){if(!value)throw Object.assign(new Error(),{safe})}
const read=name=>fs.readFileSync(p.join(dir,name),'utf8').trim();
test('.env.local',()=>{
 const env=require('node:util').parseEnv(fs.readFileSync('.env.local','utf8'));
 need(/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(env.NEXT_PUBLIC_SUPABASE_URL),'URL');
 need(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY,'SERVER_KEY');
});
test('09B-auth.cjs',()=>fs.accessSync(p.join(dir,'09B-auth.cjs'),fs.constants.R_OK));
const plan=test('accounts.csv',()=>{
 const [h,x,...rest]=read('accounts.csv').split(/\r?\n/).map(l=>l.trim().replace(/^"|"$/g,''));
 need(h==='private_reset09','WRONG_HEADER');need(!rest.length&&/^x([0-9a-f]{2})+$/.test(x),'WRONG_FORMAT');
 const a=JSON.parse(Buffer.from(x.slice(1),'hex').toString());
 need(a.targets?.length===8&&a.files?.length===10&&Number.isInteger(a.issued),'WRONG_PLAN');
 return a;
});
if(plan)test('plan time',()=>{const age=Date.now()/1000-plan.issued;need(age>=-300,'CHECK_CLOCK');need(age<3600,'PLAN_EXPIRED')});
const idx=test('backup-01/private-index.json',()=>{
 const a=JSON.parse(read('backup-01/private-index.json'));
 need(Array.isArray(a)&&a.length===10,'INDEX_COUNT');return a;
});
if(idx)idx.forEach((i,k)=>test('backup file '+(k+1),()=>{
 need(/^[a-f0-9-]{36}$/.test(i.id)&&i.local===i.id+'.bin','INDEX');
 const b=fs.readFileSync(p.join(dir,'backup-01',i.local));
 need(b.length===Number(i.size)&&crypto.createHash('sha256').update(b).digest('hex')===i.sha256,'HASH');
}));
if(plan&&idx)test('manifest',()=>need(new Set(plan.files.map(f=>f.id)).size===10&&plan.files.every(f=>idx.some(i=>['id','bucket','path','size','etag'].every(k=>i[k]===f[k]))),'MISMATCH'));
console.log(failures?'LOCAL_ERRORS='+failures:'LOCAL_OK');
process.exitCode=failures?1:0;
