#!/usr/bin/env node
/* CKW Activity performance v1, guarded, source-only patch. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = process.cwd();
const mode = process.argv[2] || '--check';
const targetFiles = [
  'src/lib/supabase.ts',
  'src/hooks/useSaHome.ts',
  'src/hooks/useSaActivityStats.ts',
  'src/app/api/teacher/club-attendance/route.ts',
  'src/app/api/teacher/uniform-attendance/route.ts',
  'src/app/teacher/club/page.tsx',
  'src/app/teacher/uniform/page.tsx',
];
const cacheFile = 'src/lib/ckw-perf/short-ttl-cache.ts';
const backupRoot = path.resolve(root, '..', '.ckw-activity-perf-backups');
const latestPath = path.join(backupRoot, 'latest.json');
const marker = 'CKW-PERF-v1';
function hash(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function error(message) { throw new Error(message); }
function edit(text, before, after, label, optional=false) {
  if (text.includes(after)) return text;
  const count=text.split(before).length-1;
  if (count!==1) {
    if (optional && count===0) return text;
    error(`${label}: expected exactly one original anchor; found ${count}`);
  }
  return text.replace(before, after);
}
function transform(name, src) {
  let s=src;
  if (name==='src/lib/supabase.ts') {
    s=edit(s, 'createClient(supabaseUrl, supabaseAnonKey)', 'createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })', name);
  }
  if (name==='src/hooks/useSaHome.ts') {
    s=edit(s,'const CACHE_MS = 3 * 60 * 1000;','const CACHE_MS = 15 * 60 * 1000;',name);
    // Longer-lived display hint (name/role only), scoped by verified browser-session user ID.
    s=edit(s,'window.sessionStorage.getItem(PROFILE_KEY)','window.localStorage.getItem(PROFILE_KEY)',name);
    s=edit(s,'window.sessionStorage.setItem(PROFILE_KEY,','window.localStorage.setItem(PROFILE_KEY,',name);
    s=edit(s,'window.sessionStorage.removeItem(PROFILE_KEY)','window.localStorage.removeItem(PROFILE_KEY)',name);
    s=edit(s,'Date.now() - totalCache.at < 60_000','Date.now() - totalCache.at < 5 * 60_000',name);
  }
  if (name==='src/hooks/useSaActivityStats.ts') {
    s=edit(s,'const EXPIRY_MS = 60_000;','const EXPIRY_MS = 5 * 60_000;',name);
  }
  if (name==='src/app/api/teacher/club-attendance/route.ts') {
    const imp='import { cachedRead } from "@/lib/ckw-perf/short-ttl-cache";';
    if (!s.includes(imp)) s=imp+'\n'+s;
    s=edit(s,'async function readRoster(ctx:Context,source:string){', 'async function uncachedRoster(ctx:Context,source:string){',name);
    const helper=`// ${marker}: only verified GET reads may reuse a short-lived student roster.\n// A POST always reloads the roster; identity/scopes and saved marks are never cached.\nasync function readRoster(ctx:Context,source:string,allowCached=false){\n  if(!allowCached)return uncachedRoster(ctx,source);\n  return cachedRead(JSON.stringify(["club-roster",ctx.year,source]),120_000,()=>uncachedRoster(ctx,source));\n}\n`;
    if (!s.includes(helper)) s=edit(s,'async function detail(ctx:Context,id:unknown,date:unknown){',helper+'async function detail(ctx:Context,id:unknown,date:unknown,allowCached=false){',name);
    s=edit(s,'  const [data,attendance]=await Promise.all([\n\n    readRoster(ctx,source),','  const [data,attendance]=await Promise.all([\n\n    readRoster(ctx,source,allowCached),',name);
    s=edit(s,'detailPayload(await detail(ctx,id,req.nextUrl.searchParams.get("date")))','detailPayload(await detail(ctx,id,req.nextUrl.searchParams.get("date"),req.nextUrl.searchParams.get("fresh")!=="1"))',name);
    s=edit(s,'detailPayload(await detail(ctx,selected.id,day))','detailPayload(await detail(ctx,selected.id,day,req.nextUrl.searchParams.get("fresh")!=="1"))',name);
  }
  if (name==='src/app/api/teacher/uniform-attendance/route.ts') {
    const imp='import { cachedRead } from "@/lib/ckw-perf/short-ttl-cache";';
    if (!s.includes(imp)) s=imp+'\n'+s;
    s=edit(s,'async function roster(ctx: Ctx, item: Entry) {','async function uncachedRoster(ctx: Ctx, item: Entry) {',name);
    const helper=`// ${marker}: cache only stable read-only roster data, after authorization.\n// Do not cache attendance marks or bypass fresh roster validation on POST.\nasync function roster(ctx: Ctx, item: Entry, allowCached = false) {\n  if (!allowCached) return uncachedRoster(ctx, item);\n  return cachedRead(JSON.stringify(["uniform-roster",ctx.year,item.activity_name,item.grade]),120_000,()=>uncachedRoster(ctx,item));\n}\n`;
    s=edit(s,'function statusMarks(value: unknown): Record<string, string> {',helper+'function statusMarks(value: unknown): Record<string, string> {',name);
    s=edit(s,'async function detail(ctx: Ctx, item: Entry, day: string) {','async function detail(ctx: Ctx, item: Entry, day: string, allowCached = false) {',name);
    s=edit(s,'    roster(ctx, item),','    roster(ctx, item, allowCached),',name);
    s=edit(s,'return reply({ ...base, initial: await detail(ctx, ctx.items[0], day) });','return reply({ ...base, initial: await detail(ctx, ctx.items[0], day, req.nextUrl.searchParams.get("fresh") !== "1") });',name);
    s=edit(s,'return reply(await detail(ctx, selected, day));','return reply(await detail(ctx, selected, day, req.nextUrl.searchParams.get("fresh") !== "1"));',name);
  }
  if (name==='src/app/teacher/club/page.tsx') {
    s=edit(s,'  async function refresh(){','  async function refresh(force=false){',name);
    s=edit(s,'call("?initial=1",undefined,data.session.access_token)','call("?initial=1"+(force?"&fresh=1":""),undefined,data.session.access_token)',name);
    s=edit(s,'if(canLeave())void refresh();','if(canLeave())void refresh(true);',name);
  }
  if (name==='src/app/teacher/uniform/page.tsx') {
    s=edit(s,'const loadIdentity = async (dateStr: string) => {','const loadIdentity = async (dateStr: string, fresh = false) => {',name);
    s=edit(s,'?initial=1&date=${encodeURIComponent(dateStr)}`','?initial=1&date=${encodeURIComponent(dateStr)}${fresh ? "&fresh=1" : ""}`',name);
    s=edit(s,'onClick={()=>void loadIdentity(attendanceDate)}','onClick={()=>void loadIdentity(attendanceDate,true)}',name);
  }
  return s;
}
const cacheContent = `import "server-only";\n// ${marker}: process-local, bounded, short-lived cache for READ-ONLY roster computations.\n// No credential, role grant, attendance mark or evaluation result belongs in this cache.\ntype CacheEntry = { expires: number; pending: Promise<unknown> };\nconst MAX_ENTRIES = 60;\nconst cache = new Map<string, CacheEntry>();\nexport async function cachedRead<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {\n  const now = Date.now();\n  const hit = cache.get(key);\n  if (hit && hit.expires > now) return hit.pending as Promise<T>;\n  if (hit) cache.delete(key);\n  for (const [k,v] of cache) if (v.expires <= now) cache.delete(k);\n  while (cache.size >= MAX_ENTRIES) {\n    const oldest = cache.keys().next().value;\n    if (oldest === undefined) break;\n    cache.delete(oldest);\n  }\n  const promise = Promise.resolve().then(loader);\n  const entry: CacheEntry = { expires: now + Math.max(1000, Math.min(ttlMs, 180000)), pending: promise };\n  cache.set(key, entry);\n  try { return await promise; } catch (e) { if (cache.get(key) === entry) cache.delete(key); throw e; }\n}\n`;
function getPlan() {
  const plans = [];
  for (const rel of targetFiles) {
    const full=path.join(root,rel);
    if (!fs.existsSync(full)) error(`Missing ${rel}. Verify you are in student-activity-app repository.`);
    const old=fs.readFileSync(full,'utf8');
    const eol = old.includes('\r\n') ? '\r\n' : '\n';
    const newer=transform(rel,old.replace(/\r\n/g,'\n')).replace(/\n/g,eol);
    const isPatched = old===newer;
    if (!isPatched && old.includes(marker)) error(`Partial patch detected in ${rel}. Stop for review.`);
    plans.push({rel,old,newer,isPatched});
  }
  if (fs.existsSync(path.join(root,cacheFile)) && fs.readFileSync(path.join(root,cacheFile),'utf8') !== cacheContent) error(`Existing ${cacheFile} has different content; stopping.`);
  return plans;
}
function printPlan(plans) {
  for(const p of plans) console.log(`${p.isPatched?'already-patched':'ready-to-patch'}  ${p.rel}`);
  console.log(fs.existsSync(path.join(root,cacheFile))?'already-patched  '+cacheFile:'ready-to-create  '+cacheFile);
}
function restore(){
  if (!fs.existsSync(latestPath)) error('No recorded installation backup.');
  const manifest=JSON.parse(fs.readFileSync(latestPath,'utf8'));
  for(const item of manifest.files){
    const p=path.join(root,item.rel);
    if (!fs.existsSync(p)||hash(fs.readFileSync(p))!==item.postHash) error(`File changed after install: ${item.rel}. Stop rollback to avoid losing edits.`);
  }
  for(const item of manifest.files){
    const p=path.join(root,item.rel);
    if(item.created) fs.unlinkSync(p);
    else fs.copyFileSync(path.join(manifest.folder,item.rel),p);
  }
  console.log('Rollback complete. Verify git diff and run npm run build.');
}
try {
  if (!fs.existsSync(path.join(root,'package.json'))) error('Run in student-activity-app project root.');
  if (mode==='--rollback'){restore();process.exit(0);}
  if (!['--check','--apply','--verify','--test'].includes(mode)) error('Usage: node install-CKW-Activity-Performance-v1.cjs --check|--apply|--verify|--test|--rollback');
  const plans=getPlan();
  if (mode==='--check') {printPlan(plans);console.log('CHECK PASS (no changes made)');process.exit(0);}
  if(mode==='--verify'){
    if(plans.some(p=>!p.isPatched)||!fs.existsSync(path.join(root,cacheFile))) error('Patch is not fully installed.');
    console.log('VERIFY PASS');process.exit(0);
  }
  if(mode==='--test'){
    if(plans.some(p=>!p.isPatched)||!fs.existsSync(path.join(root,cacheFile))) error('Run --apply first.');
    if(!fs.readFileSync(path.join(root,'src/lib/supabase.ts'),'utf8').includes('persistSession: true'))error('Session persistence missing');
    if(!fs.readFileSync(path.join(root,'src/app/api/teacher/uniform-attendance/route.ts'),'utf8').includes('roster(ctx, item, allowCached)'))error('Uniform cache not applied');
    console.log('TEST PASS (source guards; run npm run build for full typecheck)');process.exit(0);
  }
  if(plans.every(p=>p.isPatched)&&fs.existsSync(path.join(root,cacheFile))){console.log('Already installed. No changes.');process.exit(0);}
  const folder=path.join(backupRoot,'backup-'+new Date().toISOString().replace(/[:.]/g,'-'));
  fs.mkdirSync(folder,{recursive:true});
  const files=[];
  for (const p of plans) {
    if(p.old===p.newer)continue;
    const back=path.join(folder,p.rel);fs.mkdirSync(path.dirname(back),{recursive:true});fs.writeFileSync(back,p.old);
    files.push({rel:p.rel,created:false,postHash:hash(p.newer)});
  }
  if (!fs.existsSync(path.join(root,cacheFile))) files.push({rel:cacheFile,created:true,postHash:hash(cacheContent)});
  // Write only after every transformation preflight succeeded. Keep original line ending style.
  for(const p of plans){
    if(p.old===p.newer)continue;
    const eol=p.old.includes('\r\n')?'\r\n':'\n';
    const converted=p.newer.replace(/\r?\n/g,eol);
    // file bytes preserved around edited parts; hash rollback uses actual bytes
    fs.writeFileSync(path.join(root,p.rel),converted);
    files.find(x=>x.rel===p.rel).postHash=hash(converted);
  }
  if (!fs.existsSync(path.join(root,cacheFile))) {fs.mkdirSync(path.dirname(path.join(root,cacheFile)),{recursive:true});fs.writeFileSync(path.join(root,cacheFile),cacheContent);}
  fs.mkdirSync(backupRoot,{recursive:true});fs.writeFileSync(latestPath,JSON.stringify({folder,files,installedAt:new Date().toISOString()},null,2));
  console.log(`APPLY PASS (${files.length} files). Backups: ${folder}`);
} catch(e) { console.error('STOPPED:',e.message);process.exit(1); }
