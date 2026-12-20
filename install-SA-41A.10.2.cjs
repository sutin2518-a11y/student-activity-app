"use strict";
// SA-41A.10.2: guarded patch, only teacher-qualification UI and helper modules.
// No SQL, no teacher or student modifications; Dashboard is never overwritten.
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const root=process.cwd(),source=__dirname,flag=process.argv[2]||"";
const manifest=require(path.join(source,"sa41a1012-manifest.json"));
const normalize=(s)=>s.replace(/^\uFEFF/,"").replace(/\r\n/g,"\n");
const hash=(s)=>crypto.createHash("sha256").update(normalize(s)).digest("hex");
function target(rel){
  if(!/^src\/(components\/sa\/(TeacherQualificationsClient|QualificationMultiPicker)\.tsx|lib\/(sa-teacher-qualification-options|sa-qualification-batch)\.ts)$/.test(rel))throw Error("BAD_TARGET "+rel);
  const dest=path.resolve(root,rel);
  if(!dest.startsWith(root+path.sep))throw Error("BAD_PATH "+rel);
  return dest;
}
function validateProject(){
  if(!fs.existsSync(path.join(root,"package.json")))throw Error("Run inside student-activity-app root");
  const base=path.join(root,"src/lib/sa-teacher-qualifications.ts");
  if(!fs.existsSync(base)||!fs.readFileSync(base,"utf8").includes("checkedQualificationPayload")){
    throw Error("STOP_MISSING_HELPER src/lib/sa-teacher-qualifications.ts");
  }
  const dashboard=path.join(root,"src/components/sa/TeacherQualificationsDashboard.tsx");
  if(!fs.existsSync(dashboard))throw Error("STOP_MISSING_DASHBOARD");
}
function check(){
  validateProject();
  const changes=[];
  for(const file of manifest.files){
    const src=path.join(source,"sa41a1012-payload",file.path),dst=target(file.path);
    if(!fs.existsSync(src)||hash(fs.readFileSync(src,"utf8"))!==file.sha256)throw Error("BROKEN_PATCH:"+file.path);
    if(!fs.existsSync(dst)){
      if(file.action!=="CREATE")throw Error("STOP_MISSING_FILE:"+file.path);
      changes.push({file,op:"CREATE"});continue;
    }
    const actual=hash(fs.readFileSync(dst,"utf8"));
    if(actual===file.sha256){changes.push({file,op:"UNCHANGED"});continue;}
    if(file.action==="CREATE")throw Error("STOP_EXISTING_FILE_DIFFERENT:"+file.path);
    if(actual!==file.previousSha256)throw Error("STOP_CHANGED_USER_FILE:"+file.path+" (existing edits kept; no overwrite)");
    changes.push({file,op:"UPDATE"});
  }
  return changes;
}
function apply(){
  const changes=check().filter(c=>c.op!=="UNCHANGED");
  if(!changes.length){console.log("SA41A1012_READY already installed");return;}
  const backups=path.join(root,".sa41a1012-backups");
  const backup=path.join(backups,new Date().toISOString().replace(/[:.]/g,"-")+"-"+process.pid);
  const finished=[];
  try{
    fs.mkdirSync(backup,{recursive:true});
    for(const change of changes){
      if(change.op==="UPDATE"){
        const savePath=path.join(backup,change.file.path);
        fs.mkdirSync(path.dirname(savePath),{recursive:true});
        fs.copyFileSync(target(change.file.path),savePath);
      }
    }
    fs.writeFileSync(path.join(backup,"undo.json"),JSON.stringify({version:manifest.version,changes:changes.map(c=>({path:c.file.path,op:c.op}))},null,2));
    for(const change of changes){
      const dest=target(change.file.path);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.copyFileSync(path.join(source,"sa41a1012-payload",change.file.path),dest);
      finished.push(change);
    }
    console.log("SA41A1012_READY",changes.length,"files updated/created");
    console.log("Backup:",path.relative(root,backup));
    console.log("Undo: node install-SA-41A.10.2.cjs --undo",path.relative(root,backup));
  }catch(error){
    for(const change of finished.reverse()){
      if(change.op==="CREATE")fs.rmSync(target(change.file.path),{force:true});
      else fs.copyFileSync(path.join(backup,change.file.path),target(change.file.path));
    }
    throw error;
  }
}
function undo(rel){
  const backupRoot=path.resolve(root,".sa41a1012-backups");
  const folder=path.resolve(root,rel||".");
  if(!folder.startsWith(backupRoot+path.sep))throw Error("INVALID_BACKUP_PATH");
  const record=JSON.parse(fs.readFileSync(path.join(folder,"undo.json"),"utf8"));
  if(record.version!==manifest.version)throw Error("BACKUP_VERSION_MISMATCH");
  for(const entry of record.changes){
    const patch=manifest.files.find(x=>x.path===entry.path);
    if(!patch||!fs.existsSync(target(entry.path))||hash(fs.readFileSync(target(entry.path),"utf8"))!==patch.sha256){
      throw Error("STOP_CHANGED_SINCE_INSTALL:"+entry.path);
    }
  }
  for(const entry of record.changes){
    if(entry.op==="CREATE")fs.rmSync(target(entry.path));
    else fs.copyFileSync(path.join(folder,entry.path),target(entry.path));
  }
  console.log("SA41A1012_UNDO_OK",record.changes.length,"files restored/removed");
}
try{
  if(flag==="--check"){
    const result=check();
    for(const c of result)console.log(c.op,c.file.path);
    console.log("SA41A1012_CHECK_OK",result.filter(c=>c.op!=="UNCHANGED").length,"file changes");
  }else if(!flag||flag==="--apply")apply();
  else if(flag==="--undo")undo(process.argv[3]);
  else throw Error("Usage: --check | --apply | --undo <backup-path>");
}catch(e){console.error("STOP:",e.message);process.exitCode=1;}
