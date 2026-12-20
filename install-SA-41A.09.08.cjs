"use strict";
// SA-41A.09.08 — guarded installer for existing SA-41A.09.07. No SQL changes.
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const root=process.cwd(),source=__dirname,flag=process.argv[2]||"";
const manifest=require(path.join(source,"sa41a0908-manifest.json"));
function hash(b){return crypto.createHash("sha256").update(b).digest("hex");}
function guard(rel){
  if(!rel.startsWith("src/")||rel.includes("..")||rel.includes("\\"))throw Error("INVALID_PATH:"+rel);
  const full=path.resolve(root,rel);
  if(!full.startsWith(root+path.sep))throw Error("PATH_OUTSIDE_PROJECT");
  return full;
}
function check(){
  const report=[];
  for(const entry of manifest.files){
    const full=guard(entry.path);
    const payload=path.join(source,"sa41a0908-payload",entry.path);
    if(!fs.existsSync(payload)||hash(fs.readFileSync(payload))!==entry.sha256)throw Error("PATCH_BROKEN:"+entry.path);
    const exists=fs.existsSync(full);
    const old=exists?hash(fs.readFileSync(full)):null;
    if(exists&&old===entry.sha256)report.push(["UNCHANGED",entry.path]);
    else if(entry.previousSha256){
      if(!exists||old!==entry.previousSha256)throw Error("STOP_CHANGED_FILE:"+entry.path+". Keep modifications and inspect before patching.");
      report.push(["UPDATE",entry.path]);
    }else{
      if(exists)throw Error("STOP_EXISTING_FILE:"+entry.path);
      report.push(["CREATE",entry.path]);
    }
  }
  return report;
}
function install(){
  const actions=check().filter(r=>r[0]!=="UNCHANGED");
  if(!actions.length){console.log("SA41A0908_READY already installed");return;}
  const backup=path.join(root,".sa41a0908-backups",new Date().toISOString().replace(/[:.]/g,"-"));
  const history=[];
  try {
    fs.mkdirSync(backup,{recursive:true});
    for(const [op,rel] of actions){
      const target=guard(rel),payload=path.join(source,"sa41a0908-payload",rel);
      if(op==="UPDATE"){
        const backupFile=path.join(backup,rel);
        fs.mkdirSync(path.dirname(backupFile),{recursive:true});
        fs.copyFileSync(target,backupFile);
      }
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.copyFileSync(payload,target);
      history.push({op,rel});
    }
    fs.writeFileSync(path.join(backup,"undo.json"),JSON.stringify({files:history,manifestHash:hash(JSON.stringify(manifest))},null,2));
    console.log("SA41A0908_READY "+actions.length+" files updated");
    console.log("Backup:",path.relative(root,backup));
    console.log("Undo: node install-SA-41A.09.08.cjs --undo",path.relative(root,backup));
  } catch(e){
    for(const {op,rel} of history.reverse()){
      const target=guard(rel),prior=path.join(backup,rel);
      if(op==="CREATE")fs.rmSync(target,{force:true});
      else if(fs.existsSync(prior))fs.copyFileSync(prior,target);
    }
    throw e;
  }
}
function undo(relative){
  if(!relative||!relative.startsWith(".sa41a0908-backups"))throw Error("Provide backup path printed by installer");
  const b=path.resolve(root,relative);
  if(!b.startsWith(path.join(root,".sa41a0908-backups")+path.sep))throw Error("INVALID_BACKUP");
  const m=JSON.parse(fs.readFileSync(path.join(b,"undo.json"),"utf8"));
  if(m.manifestHash!==hash(JSON.stringify(manifest)))throw Error("BACKUP_MISMATCH");
  for(const {op,rel} of m.files){
    const target=guard(rel);
    const installedSha=hash(fs.readFileSync(target));
    const expected=manifest.files.find(f=>f.path===rel)?.sha256;
    if(installedSha!==expected)throw Error("STOP_CHANGED_SINCE_INSTALL:"+rel);
    if(op==="CREATE")fs.rmSync(target,{force:true});
    else fs.copyFileSync(path.join(b,rel),target);
  }
  console.log("SA41A0908_UNDO_OK",m.files.length,"files restored");
}
try {
  if(!fs.existsSync(path.join(root,"package.json")))throw Error("Run from student-activity-app project root");
  if(flag==="--check"){
    const actions=check();actions.forEach(([op,rel])=>console.log(op,rel));
    console.log("SA41A0908_CHECK_OK",actions.filter(r=>r[0]!=="UNCHANGED").length,"files to update");
  }else if(flag==="--undo")undo(process.argv[3]);
  else if(!flag)install();else throw Error("Usage: --check | --undo <backup-relative-path>");
}catch(e){console.error("STOP:",e.message);process.exitCode=1;}
