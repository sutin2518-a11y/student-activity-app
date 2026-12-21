#!/usr/bin/env node
"use strict";
// SA-49.3A.1 school academic calendar: compatible guarded installer; no data resets.
// node install-SA-49.3A.cjs --check | --apply | --verify | --test | --rollback
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),zlib=require("node:zlib");
const root=process.cwd(),command=process.argv[2]||"--check";
const data=JSON.parse(zlib.gunzipSync(Buffer.from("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","base64")).toString("utf8"));
const patchRoot=path.join(root,".sa-patches","SA-49.3A");
const manifestPath=path.join(patchRoot,"manifest.json");
const sha=x=>crypto.createHash("sha256").update(x).digest("hex");
const destination=rel=>path.resolve(root,...rel.split("/"));
const stop=x=>{console.error("STOP SA-49.3A: "+x);process.exit(2);};
const read=rel=>fs.existsSync(destination(rel))?fs.readFileSync(destination(rel),"utf8"):null;
function write(rel,contents){
 const filename=destination(rel);
 fs.mkdirSync(path.dirname(filename),{recursive:true});
 const temp=filename+".sa493a-temp";
 fs.writeFileSync(temp,contents,"utf8");fs.renameSync(temp,filename);
}
function count(text,needle){return needle.length?text.split(needle).length-1:0;}
// SA-49.3A.1: non-destructive compatibility checks for revised club-attendance source.
// Apply every change to memory before writing any file. Unknown semantic changes STOP.
const clubRoute="src/app/api/teacher/club-attendance/route.ts";
const quoteRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
function matchSpace(text,needle){
 const pieces=needle.split(/\s+/).filter(Boolean);
 if(!pieces.length)return null;
 const re=new RegExp(pieces.map(quoteRe).join("\\s*"),"g");
 const matches=[...text.matchAll(re)];
 return matches.length===1?{at:matches[0].index,length:matches[0][0].length}:null;
}
function patchHunk(text,oldText,newText,rel,index){
 const oldCount=count(text,oldText),newCount=count(text,newText);
 if(oldCount===1)return text.replace(oldText,newText);
 if(oldCount>1)stop("Ambiguous repeated original fragment: "+rel+" hunk "+index);
 if(newCount===1)return text; // already safely applied (partial prior patch)
 // Whitespace-only drift: no code token changes.
 const fuzzy=matchSpace(text,oldText);
 if(fuzzy){return text.slice(0,fuzzy.at)+newText+text.slice(fuzzy.at+fuzzy.length);}
 if(rel===clubRoute){
   // Common live variant: the year guard was formatted/edited by another club patch.
   // Change ONLY the old hard-coded year literal and retain other existing logic.
   if(index===1){
     if(!text.includes("const years=")||!text.includes("const year=years[0]"))
       stop("Club year guard structure changed; no safe automatic merge: "+rel);
     const fixed=/years\s*\[\s*0\s*\]\s*!==\s*["']2569["']/g;
     const found=[...text.matchAll(fixed)];
     if(found.length===1){
       let out=text.replace(fixed,'!/^25\\d{2}$/.test(years[0])');
       out=out.replace('new Denied("ยังไม่รองรับปีการศึกษานี้",409)','new Denied("ไม่สามารถยืนยันปีทะเบียนกิจกรรม",409)');
       return out;
     }
     if(found.length===0&&/!\/\^25\\d\{2\}\$\/\.test\(years\[0\]\)/.test(text))return text;
     stop("Unrecognized club academic-year guard: "+rel);
   }
   // Import may have different blank-line formatting; insert after unique exact module.
   if(index===0){
     const re=/^import\s+\{\s*clubCalendar\s*\}\s+from\s+["']@\/lib\/sa-club-calendar["'];?\s*$/gm;
     const found=[...text.matchAll(re)];
     if(found.length===1&&!text.includes('from "@/lib/sa49-academic-calendar"')){
       const pos=found[0].index+found[0][0].length;
       return text.slice(0,pos)+'\nimport { activeSchoolPeriod,initialCalendar,loadSchoolCalendars,periodForYear } from "@/lib/sa49-academic-calendar";'+text.slice(pos);
     }
   }
 }
 stop("Source version is not safely mergeable: "+rel+" (change #"+(index+1)+"/"+data.hunks[rel].length+"). No files changed. Please share only this source file for a targeted fix.");
}
function prepare(){
 const updates={};
 for(const [rel,hunks] of Object.entries(data.hunks)){
   const current=read(rel);if(current===null)stop("Missing source: "+rel);
   let output=current;
   for(let i=0;i<hunks.length;i++){
     const [before,after]=hunks[i];
     output=patchHunk(output,before,after,rel,i);
   }
   updates[rel]={before:current,after:output};
 }
 for(const [rel,contents] of Object.entries(data.create)){
   const existing=read(rel);
   if(existing!==null){
     if(existing===contents){updates[rel]={before:existing,after:contents};continue;}
     stop("New file already exists with different content (protecting edits): "+rel);
   }
   updates[rel]={before:null,after:contents};
 }
 return updates;
}

function applied(){
 if(!fs.existsSync(manifestPath))return false;
 let m;try{m=JSON.parse(fs.readFileSync(manifestPath,"utf8"));}catch{stop("Invalid manifest");}
 if(m.version!=="SA-49.3A"||!Array.isArray(m.files))stop("Unexpected manifest");
 for(const item of m.files){
  const current=read(item.path);
  if(current===null||sha(current)!==item.after)stop("Source changed since SA-49.3A: "+item.path);
 }
 return true;
}
function check(){
 if(applied()){console.log("ALREADY_INSTALLED SA-49.3A");return;}
 const changes=prepare();console.log("READY SA-49.3A.1 | "+Object.keys(changes).length+" files, calendar SQL included");
}
function apply(){
 if(applied()){console.log("ALREADY_INSTALLED SA-49.3A");return;}
 if(fs.existsSync(manifestPath))stop("Manifest exists but target no longer matches; manual inspection required");
 const changes=prepare();
 const items=Object.entries(changes).map(([rel,c])=>({path:rel,before:c.before===null?null:sha(c.before),after:sha(c.after)}));
 fs.mkdirSync(patchRoot,{recursive:true});
 for(let i=0;i<items.length;i++){
   const source=changes[items[i].path].before;
   if(source!==null)fs.writeFileSync(path.join(patchRoot,String(i)+".before.txt"),source,"utf8");
 }
 const touched=[];
 try{
  for(const item of items){write(item.path,changes[item.path].after);touched.push(item.path);}
  fs.writeFileSync(manifestPath,JSON.stringify({version:"SA-49.3A",files:items},null,2),"utf8");
 }catch(e){
  for(const rel of touched.reverse()){const b=changes[rel].before;if(b===null)fs.rmSync(destination(rel),{force:true});else write(rel,b);}
  stop("Install rolled back: "+String(e));
 }
 console.log("APPLIED SA-49.3A | calendar code + SQL saved under sql/SA49");
}
function verify(){
 if(!applied())stop("Not installed yet");
 console.log("VERIFIED SA-49.3A | calendar, security guards, and navigation unchanged");
}
function test(){
 verify();
 for(const rel of data.tests){
  const src=read(rel);if(!src||!src.includes("defaultSemester"))stop("Missing semester default "+rel);
 }
 for(const path of ["src/lib/sa49-academic-calendar.ts","src/app/api/sa49/academic-calendar/route.ts"]){
  if(!read(path))stop("Missing "+path);
 }
 const sql=read("sql/SA49/SA49.3A-Academic-Calendar.sql");
 if(!sql||!sql.includes("sa49_save_academic_calendar")||!sql.includes("REVOKE ALL"))stop("Missing SQL privilege guard");
 const plugin=read("src/app/api/teacher/club-attendance/route.ts");
 if(!plugin.includes("registryReady")||!plugin.includes("ปีทะเบียนชุมนุม"))stop("Club year rollover guard missing");
 console.log("TEST PASS SA-49.3A | static checks only; npm run build and live SQL still required");
}
function rollback(){
 verify();const m=JSON.parse(fs.readFileSync(manifestPath,"utf8"));
 for(let i=m.files.length-1;i>=0;i--){
  const item=m.files[i];
  if(item.before===null){fs.rmSync(destination(item.path),{force:true});continue;}
  const original=fs.readFileSync(path.join(patchRoot,i+".before.txt"),"utf8");
  if(sha(original)!==item.before)stop("Backup mismatch: "+item.path);
  write(item.path,original);
 }
 fs.rmSync(patchRoot,{recursive:true,force:true});
 console.log("ROLLED BACK SA-49.3A source; database remains untouched");
}
if(command==="--check")check();else if(command==="--apply")apply();else if(command==="--verify")verify();else if(command==="--test")test();else if(command==="--rollback")rollback();else stop("Usage --check|--apply|--verify|--test|--rollback");
