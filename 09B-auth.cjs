'use strict';
// Run from student-activity-app. Node 24. No third-party packages.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const file=name=>path.join(__dirname,name);
const read=name=>fs.readFileSync(file(name),'utf8');
function must(ok,why){if(!ok)throw Object.assign(new Error(),{safe:why})}
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
let pos=0,changed=0;
async function main(){
 const [mode='check',pin]=process.argv.slice(2);
 must(['check','apply','restore-banned'].includes(mode),'MODE');
 const env=require('node:util').parseEnv(fs.readFileSync('.env.local','utf8'));
 const url=new URL(env.NEXT_PUBLIC_SUPABASE_URL),key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY;
 must(/^https:\/\/[a-z0-9]+\.supabase\.co\/$/.test(url.href)&&key,'ENV');
 const [h,x,...extra]=read('accounts.csv').trim().split(/\r?\n/).map(l=>l.trim().replace(/^"|"$/g,''));
 must(h==='private_reset09'&&!extra.length&&/^x([0-9a-f]{2})+$/.test(x),'CSV');
 const {issued,targets,files}=JSON.parse(Buffer.from(x.slice(1),'hex').toString());
 must(targets.length===8&&new Set(targets.map(t=>t.id)).size===8&&new Set(targets.map(t=>t.code)).size===8,'COUNT');
 const idx=JSON.parse(read('backup-01/private-index.json'));
 must(idx.length===10&&files.length===10&&new Set(files.map(f=>f.id)).size===10,'FILES');
 for(const f of files){
  const i=idx.find(z=>z.id===f.id);
  must(uuid.test(f.id)&&i&&['bucket','path','size','etag'].every(k=>i[k]===f[k])&&i.local===f.id+'.bin','MANIFEST');
  const b=fs.readFileSync(file('backup-01/'+i.local));
  must(b.length===Number(f.size)&&hash(b)===i.sha256,'BACKUP_HASH');
 }
 const token=hash(url.origin+'|'+x).slice(0,12);
 const journal=file('09-'+token+'.log');
 const restore=mode==='restore-banned';
 if(mode!=='check')must(pin===token,'RUN_CHECK_FIRST');
 if(restore)must(fs.existsSync(journal),'JOURNAL_REQUIRED');
 if(!restore)must(Number.isInteger(issued)&&Date.now()/1000-issued>=-300&&Date.now()/1000-issued<3600,'PLAN_EXPIRED');
 const headers={apikey:key,'Content-Type':'application/json'};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 async function req(t,body){
  const r=await fetch(url.origin+'/auth/v1/admin/users/'+t.id,{headers,method:body?'PUT':'GET',body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(30000)});
  must(r.ok,'HTTP_'+r.status);
  return r.json();
 }
 async function state(t){
  must(uuid.test(t.id)&&/^[0-9]{4,12}$/.test(t.code)&&typeof t.confirmed==='boolean','BAD_TARGET');
  const u=await req(t),i=u.identities?.[0];
  must(u.id===t.id&&u.role==='authenticated'&&!u.phone&&!u.new_email&&!u.deleted_at&&!u.is_anonymous&&!u.is_sso_user&&!u.factors?.length&&u.identities?.length===1&&i.provider==='email'&&i.user_id===t.id,'NOT_TEST_EMAIL_ONLY');
  const mail=u.email.toLowerCase(),banned=Date.parse(u.banned_until)>Date.now()+365*86400000;
  must(!i.identity_data?.email||i.identity_data.email.toLowerCase()===mail,'IDENTITY_MISMATCH');
  if(mail===t.archive&&banned)return 'archived';
  must(mail===t.original&&Boolean(u.email_confirmed_at)===t.confirmed,'ACCOUNT_CHANGED');
  if(restore&&banned)return 'held';
  must(!(Date.parse(u.banned_until)>Date.now()),'UNEXPECTED_BAN');
  return 'original';
 }
 for(const t of targets){
  pos++;
  t.original=t.code+'@chiangkham.ac.th';t.archive='sa40-'+t.id+'@example.invalid';
  t.before=await state(t);
  if(t.before==='archived')must(fs.existsSync(journal),'UNEXPECTED_ARCHIVE');
 }
 console.log('BACKUP_OK=10 ACCOUNTS_CHECKED=8 ARCHIVED='+targets.filter(t=>t.before==='archived').length);
 if(mode==='check'){
  console.log('Compare project in Dashboard:',url.hostname);
  console.log('node "'+__filename+'" apply '+token);return;
 }
 const log=msg=>fs.appendFileSync(journal,new Date().toISOString()+' '+mode+' '+pos+' '+msg+'\n',{mode:0o600});
 pos=0;
 for(const t of targets){
  pos++;
  must(await state(t)===t.before,'CHANGED_RECHECK');
  if(restore?t.before!=='archived':t.before==='archived')continue;
  log('START');
  await req(t,{email:restore?t.original:t.archive,ban_duration:'876000h'});
  changed++;
  must(await state(t)===(restore?'held':'archived'),'POSTCHECK');
  log('OK');console.log('Checked',pos,'/ 8');
 }
 pos=0;
 for(const t of targets){pos++;const s=await state(t);must(restore?s!=='archived':s==='archived','FINAL_CHECK')}
 console.log(restore?'ORIGINAL_ADDRESSES=8 RESTORED_USERS_STILL_BANNED':'AUTH_QUARANTINED=8');
}
main().catch(e=>{console.error('STOP',e.safe||'CHECK_FILES_ENV_OR_NETWORK','ITEM',pos,'PUT_OK',changed,'Do not run 09C. Recheck server state.');process.exitCode=1});
