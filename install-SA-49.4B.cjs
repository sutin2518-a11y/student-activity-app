#!/usr/bin/env node
"use strict";
// SA-49.4B: Self-contained guarded installer for CKW student-activity-app.
// --check | --apply | --verify | --test | --rollback
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto"),zlib=require("node:zlib");
const ROOT=process.cwd(),cmd=process.argv[2]||"--check";
const payload=JSON.parse(zlib.inflateSync(Buffer.from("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","base64")).toString("utf8"));
const nav="src/app/admin/layout.tsx";
const anchor='    href: "/admin",\n  },\n';
const addition='  { icon: "🗓️", title: "จัดการปีการศึกษากลาง", href: "/admin/academic-year" },\n'
             +'  { icon: "📆", title: "ปฏิทินปีการศึกษา", href: "/admin/academic-calendar" },\n';
const marker='href: "/admin/academic-year"';
const normalized=s=>s.replace(/\r\n/g,"\n");
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const resolve=p=>path.join(ROOT,...p.split("/"));
const backupDir=()=>path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),".local","share"),"CKW-SA-backups","SA-49.4B");
function checkProject(){
  const file=resolve("package.json");
  if(!fs.existsSync(file))throw Error("Open Terminal inside student-activity-app folder first");
  const info=JSON.parse(fs.readFileSync(file,"utf8"));
  if(info.name!=="student-activity-app")throw Error("Wrong project: "+info.name);
  for(const p of ["src/app/admin/layout.tsx","src/app/admin/academic-calendar/page.tsx","src/app/api/sa49/academic-year/route.ts","src/app/api/sa49/academic-calendar/route.ts"])
    if(!fs.existsSync(resolve(p)))throw Error("Missing SA49 prerequisite: "+p);
}
function desired(){
  checkProject();
  const navPath=resolve(nav),original=fs.readFileSync(navPath,"utf8"),clean=normalized(original);
  const hasMarker=clean.includes(marker),hasLink=clean.includes('href: "/admin/academic-calendar"');
  if(hasMarker!==hasLink)throw Error("Admin nav was partially changed; review manually");
  let newNav=original;
  if(!hasMarker){
    if(clean.split(anchor).length!==2)throw Error("Admin layout anchor changed; will not overwrite");
    newNav=clean.replace(anchor,anchor+addition);
    if(original.includes("\r\n"))newNav=newNav.replace(/\n/g,"\r\n");
  }
  const desired={[nav]:newNav,...payload};
  for(const [p,content] of Object.entries(payload)){
    if(fs.existsSync(resolve(p))&&fs.readFileSync(resolve(p),"utf8")!==content)
      throw Error("Existing source conflicts with patch: "+p);
  }
  return desired;
}
function installed(){
  const expected=desired();
  const problems=Object.entries(expected).filter(([p,content])=>!fs.existsSync(resolve(p))||fs.readFileSync(resolve(p),"utf8")!==content);
  if(problems.length)throw Error("Not fully installed: "+problems.map(([p])=>p).join(", "));
  const navText=fs.readFileSync(resolve(nav),"utf8");
  for(const link of ["/admin/academic-year","/admin/academic-calendar"])if(!navText.includes('href: "'+link+'"'))throw Error("Menu missing: "+link);
}
function test(){
  installed();
  const api=fs.readFileSync(resolve("src/app/api/admin/academic-year/route.ts"),"utf8");
  for(const x of ["auth.getUser(","email_confirmed_at","provider === \"google\"","STUDENT_ADMIN_EMAILS","profile?.role","connection()","register_year"])
    if(!api.includes(x))throw Error("Auth/safety missing: "+x);
  if(api.includes("export const dynamic")||api.includes('.update({ academic_year')||api.includes('from("system_settings").update'))
    throw Error("Unexpected dynamic or unsafe year update");
  console.log("TEST PASS SA-49.4B | static invariants only; npm run build and real SQL still required");
}
function backupManifestPath(){return path.join(backupDir(),"manifest.json");}
function apply(){
  const writes=desired(),allSame=Object.entries(writes).every(([p,c])=>fs.existsSync(resolve(p))&&fs.readFileSync(resolve(p),"utf8")===c);
  if(allSame){console.log("SA-49.4B already installed");return;}
  if(fs.existsSync(backupManifestPath()))throw Error("Prior install backup exists; verify/rollback or inspect before installing");
  const m={version:"SA-49.4B",at:new Date().toISOString(),files:{}};
  for(const [p,content] of Object.entries(writes))m.files[p]={existed:fs.existsSync(resolve(p)),original:fs.existsSync(resolve(p))?fs.readFileSync(resolve(p),"utf8"):null,installedSha:sha(content)};
  fs.mkdirSync(backupDir(),{recursive:true});fs.writeFileSync(backupManifestPath(),JSON.stringify(m,null,2),"utf8");
  for(const [p,content] of Object.entries(writes)){
    fs.mkdirSync(path.dirname(resolve(p)),{recursive:true});fs.writeFileSync(resolve(p),content,"utf8");
  }
  installed();console.log("APPLIED SA-49.4B | Admin /admin/academic-year; no SQL or legacy data modified");
}
function rollback(){
  const file=backupManifestPath();if(!fs.existsSync(file))throw Error("No SA-49.4B backup found");
  const m=JSON.parse(fs.readFileSync(file,"utf8"));
  for(const [p,item] of Object.entries(m.files)){
    if(!fs.existsSync(resolve(p))||sha(fs.readFileSync(resolve(p),"utf8"))!==item.installedSha)
      throw Error("Source changed after installation; refusing rollback: "+p);
  }
  for(const [p,item] of Object.entries(m.files)){
    if(item.existed)fs.writeFileSync(resolve(p),item.original,"utf8");else fs.unlinkSync(resolve(p));
  }
  fs.rmSync(backupDir(),{recursive:true,force:true});console.log("ROLLED BACK SA-49.4B source only; no Supabase changes made");
}
try{
 if(cmd==="--check"){
  const writes=desired(),dirty=Object.entries(writes).filter(([p,c])=>!fs.existsSync(resolve(p))||fs.readFileSync(resolve(p),"utf8")!==c);
  console.log(dirty.length ? "READY SA-49.4B | files: "+dirty.map(([p])=>p).join(", ") : "SA-49.4B already installed");
 } else if(cmd==="--apply")apply();
 else if(cmd==="--verify"){installed();console.log("VERIFIED SA-49.4B | admin menu + safe API + admin page");}
 else if(cmd==="--test")test();
 else if(cmd==="--rollback")rollback();
 else throw Error("Use --check | --apply | --verify | --test | --rollback");
}catch(e){console.error("STOP SA-49.4B: "+(e instanceof Error?e.message:String(e)));process.exitCode=1;}
