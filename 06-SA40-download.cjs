// Node 20.12+; run from student-activity-app, save backups outside the project.
// Only GET requests to the configured Supabase project. No redirects.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{parseEnv}=require('node:util');
const stop=msg=>{throw new Error(msg)};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function run(){
 if(!parseEnv)stop('Use Node 20.12+ or 22.1+');
 const [csv,location]=process.argv.slice(2);
 if(!csv||!location)stop('Expected CSV path and a NEW private backup folder');
 const cfg=parseEnv(fs.readFileSync('.env.local','utf8'));
 const url=new URL(cfg.NEXT_PUBLIC_SUPABASE_URL);
 const secret=cfg.SUPABASE_SECRET_KEY||cfg.SUPABASE_SERVICE_ROLE_KEY;
 if(!secret||url.protocol!=='https:'||!/^([a-z0-9]+)\.supabase\.co$/.test(url.hostname)||url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash)stop('Check project URL and server key in .env.local');
 const unquote=line=>line.trim().replace(/^"|"$/g,'');
 const [header,...lines]=fs.readFileSync(csv,'utf8').trim().split(/\r?\n/).map(unquote);
 if(header!=='private_item'||lines.length!==10)stop('Expected private_item and 10 rows');
 const items=lines.map(line=>{
 if(!/^x([a-f0-9]{2})+$/.test(line))stop('Invalid CSV');
 const o=JSON.parse(Buffer.from(line.slice(1),'hex').toString());
 if(!/^[a-f0-9-]{36}$/i.test(o.id)||!/^[-a-zA-Z0-9_.]+$/.test(o.bucket)||!o.path||[o.bucket,...o.path.split('/')].some(x=>!x||x==='.'||x==='..'||x.includes('\\')))stop('Unexpected object path');
 return o;
 });
 if(new Set(items.map(o=>o.id)).size!==10||new Set(items.map(o=>o.bucket+'/'+o.path)).size!==10)stop('Duplicate items');
 const out=path.resolve(location);
 if(!path.isAbsolute(path.relative(process.cwd(),out))&&!path.relative(process.cwd(),out).startsWith('..'+path.sep))stop('Use a NEW private folder outside the project');
 fs.mkdirSync(out,{mode:0o700});
 const headers={apikey:secret};
 if(!secret.startsWith('sb_secret_'))headers.Authorization='Bearer '+secret;
 const index=[];
 for(const item of items){
 const key=[item.bucket,...item.path.split('/')].map(encodeURIComponent).join('/');
 const res=await fetch(url.origin+'/storage/v1/object/authenticated/'+key,{method:'GET',redirect:'error',headers,signal:AbortSignal.timeout(120000)});
 if(res.status!==200)stop('Storage HTTP '+res.status+' at item '+(index.length+1));
 const etag=res.headers.get('etag');
 if(item.etag&&etag&&item.etag.replace(/"/g,'')!==etag.replace(/"/g,''))stop('ETag changed');
 const size=Number(item.size);
 if(item.size==null||!Number.isSafeInteger(size)||size<0||size>250000000)stop('Missing size or file over 250 MB');
 const bytes=Buffer.from(await res.arrayBuffer());
 if(bytes.length!==size)stop('Size mismatch');
 const target=path.join(out,item.id+'.bin');
 fs.writeFileSync(target,bytes,{flag:'wx',mode:0o600});
 const sha256=hash(bytes);
 if(hash(fs.readFileSync(target))!==sha256)stop('Disk check failed');
 index.push({...item,sha256,local:item.id+'.bin'});
 console.log('Checked',index.length,'/ 10');
 }
 fs.writeFileSync(path.join(out,'private-index.json'),JSON.stringify(index,null,2),{flag:'wx',mode:0o600});
 console.log('FILES_BACKED_UP=10');
}
run().catch(e=>{console.error('STOP:',e.code||(/^(Expected|Check|Storage|Duplicate|Use |Invalid|Unexpected|Disk|ETag|Missing|Size)/.test(e.message)?e.message:'Check Node, CSV, project and network'));process.exitCode=1});
