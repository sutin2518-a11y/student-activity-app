"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const project=process.cwd();
const target=path.join(project,"src","components","group-sports","SportsAdminFullControl.tsx");
const patch=path.join(__dirname,"patch-files","SportsAdminFullControl.tsx");
const root=path.join(project,".gs9161-backups");
const eligible=new Set(["89416954c148842533e2f22d4489f78e5027fa47e1379ae6305727e858e60a65","c521820f837400552ba6c43946f7e76e877ddc45b956def32fa37279f7073020"]);
const expected="4f8df8f440d41cf2d20d2c96e4b20b31718ee84581caa02c5944257a839ccf0e";
const checksum=p=>crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const command=process.argv[2]||"--check";
try{
 if(!fs.existsSync(target)||!fs.existsSync(patch))throw Error("STOP: missing SportsAdminFullControl.tsx or patch");
 if(checksum(patch)!==expected)throw Error("STOP: patch checksum invalid");
 const actual=checksum(target);
 if(command==="--check"){
   if(actual===expected)console.log("GS9161_ALREADY_INSTALLED");
   else if(eligible.has(actual))console.log("GS9161_CHECK_OK 1 file to update");
   else throw Error("STOP: existing admin file differs from reviewed source; do not overwrite");
 } else if(command==="--apply"){
   if(actual===expected){console.log("GS9161_ALREADY_INSTALLED");process.exit(0);}
   if(!eligible.has(actual))throw Error("STOP: existing admin file differs from reviewed source");
   fs.mkdirSync(root,{recursive:true});
   const folder=`backup-${new Date().toISOString().replace(/[:.]/g,"-")}`;
   const dir=path.join(root,folder);fs.mkdirSync(dir);
   const snapshot=path.join(dir,"SportsAdminFullControl.tsx");
   fs.copyFileSync(target,snapshot);
   fs.writeFileSync(path.join(root,"latest.json"),JSON.stringify({folder,original_sha256:actual,patched_sha256:expected},null,2));
   fs.copyFileSync(patch,target);
   if(checksum(target)!==expected){fs.copyFileSync(snapshot,target);throw Error("STOP: installation verification failed; source restored");}
   console.log("GS9161_READY 1 file updated");console.log("Backup:",dir);
 } else if(command==="--undo"){
   const pointer=path.join(root,"latest.json");
   if(!fs.existsSync(pointer))throw Error("STOP: backup missing");
   const info=JSON.parse(fs.readFileSync(pointer,"utf8"));
   const source=path.join(root,info.folder,"SportsAdminFullControl.tsx");
   if(!fs.existsSync(source)||checksum(source)!==info.original_sha256||!eligible.has(info.original_sha256))throw Error("STOP: backup verification failed");
   if(actual!==expected)throw Error("STOP: file modified since installation; will not overwrite");
   fs.copyFileSync(source,target);console.log("GS9161_UNDO_OK 1 file restored");
 } else throw Error("Use --check, --apply, or --undo");
}catch(e){console.error(e.message);process.exitCode=1;}
