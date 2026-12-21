#!/usr/bin/env node
"use strict";
/** SA-44.3 - safe, exact-version homepage header adjustment. No DB changes. */
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto");
const mode=process.argv[2] || "--check";
const file="src/app/page.tsx";
const oldSha="4c586edb86fb13521027b1a31aaee08e394c146ff418866bac9b8108ef425ba3";
const newSha="732035b9c15e3fe827e8aee4347462bd6753c48ca555dd5934b65b9e64bee5ba";
const replacements=[["{account !== undefined && <Link prefetch={false} href={portal} className=\"shrink-0 rounded-lg bg-amber-400 px-3 py-2 font-bold text-slate-950 hover:bg-amber-300\">{account ? account.sports ? \"กีฬากลุ่ม\" : account.role ? \"เมนูของฉัน\" : \"ตรวจสิทธิ์\" : \"เข้าสู่ระบบ\"}</Link>}", "{account !== undefined && !account?.role && <Link prefetch={false} href={portal} className=\"shrink-0 rounded-lg bg-amber-400 px-3 py-2 font-bold text-slate-950 hover:bg-amber-300\">{account ? account.sports ? \"กีฬากลุ่ม\" : \"ตรวจสิทธิ์\" : \"เข้าสู่ระบบ\"}</Link>}"], ["<div className=\"relative z-10 mx-auto hidden max-w-7xl justify-end px-4 pt-3 md:flex\">{identity}</div>", "<div className=\"absolute inset-x-0 top-0 z-10 hidden justify-end px-4 pt-3 md:flex lg:px-6\">{identity}</div>"], ["<div className=\"mx-3 mt-3 md:hidden\">{identity}</div>", "<div className=\"mx-3 mt-3 flex justify-end md:hidden\">{identity}</div>"]];
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
function stop(message){console.error("STOP SA-44.3: "+message);process.exitCode=2;}
function main(){
 if(!["--check","--apply","--verify","--rollback"].includes(mode)) return stop("Use --check / --apply / --verify / --rollback");
 const root=fs.realpathSync(process.cwd());
 const packageFile=path.join(root,"package.json");
 if(!fs.existsSync(packageFile) || JSON.parse(fs.readFileSync(packageFile,"utf8")).name!=="student-activity-app") return stop("Run from student-activity-app project root");
 let p=root;
 for(const part of file.split("/")){
   p=path.join(p,part);
   if(fs.existsSync(p) && fs.lstatSync(p).isSymbolicLink()) return stop("Symlink detected; refusing to edit "+file);
 }
 if(!fs.existsSync(p)) return stop("Missing "+file);
 const backupDir=path.join(os.homedir(),".ckw-sa-backups","SA-44.3-"+sha(root).slice(0,16));
 const backupPath=path.join(backupDir,"page.tsx.backup");
 const content=fs.readFileSync(p,"utf8"),digest=sha(content);
 if(mode==="--rollback"){
   if(digest!==newSha) return stop("File has changed since install; manual review required before rollback");
   if(!fs.existsSync(backupPath)) return stop("No backup available");
   const original=fs.readFileSync(backupPath,"utf8");
   if(sha(original)!==oldSha) return stop("Backup does not match expected SA-44.2 file");
   writeAtomic(p,original);
   fs.renameSync(backupPath,backupPath+".restored-"+Date.now());
   console.log("ROLLED BACK SA-44.3");return;
 }
 if(mode==="--verify"){
   if(digest!==newSha)return stop("Not yet installed, or file changed; run --check");
   console.log("VERIFIED SA-44.3 - homepage header only");return;
 }
 if(digest===newSha){console.log("ALREADY INSTALLED SA-44.3");return;}
 if(digest!==oldSha)return stop("Page differs from verified SA-44.2; no changes made. Send this output for review.");
 let result=content;
 for(const [a,b] of replacements){
   if(result.split(a).length!==2)return stop("Expected UI anchor missing; no changes made");
   result=result.replace(a,b);
 }
 if(sha(result)!==newSha)return stop("Patch checksum mismatch; no changes made");
 if(mode==="--check"){
   console.log("READY SA-44.3 - remove Menu of Mine and align user badge to far right");return;
 }
 // apply: do not overwrite an existing backup, protect concurrent edits
 if(fs.existsSync(backupPath))return stop("Backup already exists at "+backupPath+"; refusing to overwrite");
 if(fs.readFileSync(p,"utf8")!==content)return stop("File changed during installation");
 fs.mkdirSync(backupDir,{recursive:true});
 fs.writeFileSync(backupPath,content,{flag:"wx"});
 try{writeAtomic(p,result);if(sha(fs.readFileSync(p,"utf8"))!==newSha)throw new Error("verification failed");}
 catch(e){writeAtomic(p,content);return stop(e.message)}
 console.log("APPLIED SA-44.3 - 1 file updated; backup: "+backupPath);
}
function writeAtomic(file,value){
 const tmp=file+".sa443-"+crypto.randomUUID();
 try{fs.writeFileSync(tmp,value,{flag:"wx"});fs.renameSync(tmp,file);}
 finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
try{main()}catch(e){stop(e.message)}
