#!/usr/bin/env node
"use strict";
// SA-45.2: fix the Next.js 16 prerender error on /teacher/uniform.
// Touches only the Client Component page. Does not modify data or SQL.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const root = fs.realpathSync(process.cwd());
const mode = process.argv[2] || "--check";
const rel = "src/app/teacher/uniform/page.tsx";
const before = "2850ca5d2481bf9e46cddf81edebcfaac46ec73505833a2ab04bb3ea0ccbfda3";
const after  = "ea58da787e46d7a0c1f39886bde4ce3bf296fd46372d3aa0bd577b9c729ef442";
const sha = s => crypto.createHash("sha256").update(s,"utf8").digest("hex");
const backupDir = path.join(os.homedir(), ".ckw-sa-backups", "SA-45.2-"+sha(root).slice(0,16));
const backupFile = path.join(backupDir,"teacher-uniform-page.before.tsx");
const file = path.resolve(root,rel);
function stop(reason) { console.error("STOP SA-45.2:",reason);process.exit(2); }
function writeAtomic(value) {
 const temp=file+".sa452-"+crypto.randomUUID();
 try { fs.writeFileSync(temp,value,{encoding:"utf8",flag:"wx"}); fs.renameSync(temp,file); }
 finally { if(fs.existsSync(temp))fs.unlinkSync(temp); }
}
function change(s) {
 let out=s;
 const changes=[
  ['  const [attendanceDate, setAttendanceDate] = useState("");',
   '  const [attendanceDate, setAttendanceDate] = useState("");\n  const [maxAttendanceDate, setMaxAttendanceDate] = useState("");'],
  ['    setAttendanceDate(todayStr);',
   '    setMaxAttendanceDate(todayStr);\n    setAttendanceDate(todayStr);'],
  ['setAttendanceDate(date);void loadIdentity(date);',
   'setMaxAttendanceDate(date);setAttendanceDate(date);void loadIdentity(date);'],
  ['max={new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}',
   'max={maxAttendanceDate || undefined}']
 ];
 for(const [oldPart,newPart] of changes) {
  if(out.split(oldPart).length!==2)stop("Expected one match for: "+oldPart.slice(0,75));
  out=out.replace(oldPart,newPart.replaceAll("\\n","\n"));
 }
 if(sha(out)!==after)stop("Patch integrity check failed");
 return out;
}
if(!["--check","--apply","--verify","--rollback"].includes(mode))stop("Use --check, --apply, --verify, --rollback");
if(!fs.existsSync(path.join(root,"package.json")))stop("Run inside student-activity-app project root");
const pkg=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8"));
if(pkg.name!=="student-activity-app")stop("Wrong project");
if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.lstatSync(file).isSymbolicLink())stop("Source file missing or unsafe");
let current=fs.readFileSync(file,"utf8");
const digest=sha(current);
if(mode==="--rollback"){
 if(digest!==after)stop("Cannot rollback: installed file changed");
 if(!fs.existsSync(backupFile))stop("No backup for this project");
 const original=fs.readFileSync(backupFile,"utf8");
 if(sha(original)!==before)stop("Backup checksum mismatch");
 writeAtomic(original);
 fs.renameSync(backupFile,backupFile+".restored-"+Date.now());
 console.log("ROLLED BACK SA-45.2");process.exit(0);
}
if(digest===after){console.log(mode==="--verify"?"VERIFIED SA-45.2":"ALREADY INSTALLED SA-45.2");process.exit(0);}
if(digest!==before)stop("Unsupported source version: "+digest.slice(0,12)+". Do not overwrite later edits.");
if(mode==="--verify")stop("SA-45.2 not installed");
const patched=change(current);
if(mode==="--check"){console.log("READY SA-45.2 — one file, no SQL");process.exit(0);}
if(fs.existsSync(backupFile))stop("Existing backup found. Review before applying");
fs.mkdirSync(backupDir,{recursive:true});
fs.writeFileSync(backupFile,current,{flag:"wx"});
try {writeAtomic(patched);if(sha(fs.readFileSync(file,"utf8"))!==after)throw Error("Installed checksum mismatch");}
catch(err){writeAtomic(current);throw err;}
console.log("APPLIED SA-45.2 (1 file), backup:",backupFile);
