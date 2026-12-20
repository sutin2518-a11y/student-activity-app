"use strict";
// SA-41A.09.12 guarded UI-only installer. Never alters database or any sports files.
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const root=process.cwd(),source=__dirname,flag=process.argv[2]||"";
const manifest=require(path.join(source,"sa41a0912-manifest.json"));
const digest=b=>crypto.createHash("sha256").update(b).digest("hex");
function dest(rel){
  if(!/^src\/components\/sa\/TeacherQualifications(?:Client|Dashboard)\.tsx$/.test(rel)) throw Error("INVALID_PATH:"+rel);
  const p=path.resolve(root,rel);
  if(!p.startsWith(root+path.sep)) throw Error("PATH_OUTSIDE_PROJECT");
  return p;
}
function check(){
  const actions=[];
  for(const entry of manifest.files){
    const local=dest(entry.path),patch=path.join(source,"sa41a0912-payload",entry.path);
    if(!fs.existsSync(patch)||digest(fs.readFileSync(patch))!==entry.sha256) throw Error("PATCH_BROKEN:"+entry.path);
    if(!fs.existsSync(local)) throw Error("STOP_MISSING_SOURCE:"+entry.path+"; install SA-41A.09.11 first");
    const actual=digest(fs.readFileSync(local));
    if(actual===entry.sha256){actions.push({op:"UNCHANGED",rel:entry.path});continue;}
    if(actual!==entry.previousSha256) throw Error("STOP_CHANGED_FILE:"+entry.path+"; source differs from SA-41A.09.11, do not overwrite it");
    actions.push({op:"UPDATE",rel:entry.path});
  }
  return actions;
}
function install(){
  const changes=check().filter(a=>a.op==="UPDATE");
  if(!changes.length){console.log("SA41A0912_READY already installed");return;}
  const backupRoot=path.join(root,".sa41a0912-backups");
  const backup=path.join(backupRoot,new Date().toISOString().replace(/[:.]/g,"-"));
  const history=[];
  try{
    fs.mkdirSync(backup,{recursive:true});
    // Back up everything before touching a project file.
    for(const {rel} of changes){
      const copy=path.join(backup,rel);
      fs.mkdirSync(path.dirname(copy),{recursive:true});
      fs.copyFileSync(dest(rel),copy);
    }
    fs.writeFileSync(path.join(backup,"undo.json"),JSON.stringify({files:changes,version:manifest.version},null,2));
    for(const {rel} of changes){
      const target=dest(rel);
      fs.copyFileSync(path.join(source,"sa41a0912-payload",rel),target);
      history.push(rel);
    }
    console.log("SA41A0912_READY",changes.length,"files updated");
    console.log("Backup:",path.relative(root,backup));
    console.log("Undo: node install-SA-41A.09.12.cjs --undo",path.relative(root,backup));
  }catch(e){
    for(const rel of history.reverse()) fs.copyFileSync(path.join(backup,rel),dest(rel));
    throw e;
  }
}
function undo(relative){
  const backupRoot=path.join(root,".sa41a0912-backups");
  const absolute=path.resolve(root,relative||".");
  if(!absolute.startsWith(backupRoot+path.sep))throw Error("INVALID_BACKUP_PATH");
  const data=JSON.parse(fs.readFileSync(path.join(absolute,"undo.json"),"utf8"));
  if(data.version!==manifest.version)throw Error("BACKUP_VERSION_MISMATCH");
  for(const {rel} of data.files){
    const entry=manifest.files.find(f=>f.path===rel);
    if(!entry||digest(fs.readFileSync(dest(rel)))!==entry.sha256)throw Error("STOP_CHANGED_SINCE_INSTALL:"+rel);
  }
  for(const {rel} of data.files)fs.copyFileSync(path.join(absolute,rel),dest(rel));
  console.log("SA41A0912_UNDO_OK",data.files.length,"files restored");
}
try{
  if(!fs.existsSync(path.join(root,"package.json")))throw Error("Run from student-activity-app project root");
  if(flag==="--check"){
    const actions=check();actions.forEach(({op,rel})=>console.log(op,rel));
    console.log("SA41A0912_CHECK_OK",actions.filter(a=>a.op!=="UNCHANGED").length,"files to update");
  }else if(flag==="--undo")undo(process.argv[3]);
  else if(!flag||flag==="--apply") install();
  else throw Error("Usage: --check | --apply | --undo <backup-path>");
}catch(e){console.error("STOP:",e.message);process.exitCode=1;}
