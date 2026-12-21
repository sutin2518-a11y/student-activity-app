#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const root=fs.realpathSync(process.cwd());
const mode=process.argv[2]||'--check';
const plan=[
 {file:'src/app/teacher/uniform/page.tsx',allowed:['89ea2b308e519d97d139a0aa948f91bf24f3d68ccabdff46935ab46c34574bb2'],target:'2850ca5d2481bf9e46cddf81edebcfaac46ec73505833a2ab04bb3ea0ccbfda3'},
 {file:'src/app/api/teacher/uniform-attendance/route.ts',allowed:['238f417e242606126486cb7067b1660a24ff8d79e72d2fc288e471b0e2ede9ea','bf31dd78e6fcc5cebf73715292deb9c8353d02a7a845b7434c0e8087f5b4efcc'],target:'9b0310d4d860b1f8edc14af417abcc8e5f65b4630ca64725c436f651d25eb5a9'}
];
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const backup=path.join(os.homedir(),'.ckw-sa-backups','SA-45-'+sha(root).slice(0,16));
const manifest=path.join(backup,'restore.json');
function die(s){throw Error(s)}
function filePath(name){
 if(!plan.some(p=>p.file===name))die('not allowed: '+name);
 const full=path.resolve(root,name);
 if(!full.startsWith(root+path.sep))die('unsafe path');
 let p=root;
 for(const section of name.split('/')){p=path.join(p,section);if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())die('symlink: '+name)}
 return full;
}
function read(name){return fs.readFileSync(filePath(name),'utf8')}
function write(name,value){
 const target=filePath(name);
 const temp=target+'.sa45-'+crypto.randomUUID();
 try{fs.writeFileSync(temp,value,{flag:'wx'});fs.renameSync(temp,target)}finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
}
function run(){
 if(!['--check','--apply','--verify','--rollback'].includes(mode))die('Use --check, --apply, --verify or --rollback');
 if(!fs.existsSync('package.json')||JSON.parse(fs.readFileSync('package.json','utf8')).name!=='student-activity-app')die('Wrong project: open student-activity-app root');
 if(mode==='--rollback'){
  if(!fs.existsSync(manifest))die('No SA-45 backup exists');
  const rows=JSON.parse(fs.readFileSync(manifest,'utf8'));
  for(const row of rows){const spec=plan.find(p=>p.file===row.file);if(!spec||sha(read(row.file))!==spec.target)die('STOP: changed since patch '+row.file)}
  for(const row of rows)write(row.file,row.original);
  fs.renameSync(manifest,manifest+'.restored-'+Date.now());
  console.log('ROLLED BACK SA-45',rows.length,'files');return;
 }
 const pending=[],problems=[];
 for(const spec of plan){
  const payload=path.join(__dirname,'patch-files',spec.file);
  if(!fs.existsSync(payload)){problems.push('Missing patch file: '+spec.file);continue;}
  const target=fs.readFileSync(payload,'utf8');
  if(sha(target)!==spec.target){problems.push('Corrupt patch file: '+spec.file);continue;}
  let current;
  try{current=read(spec.file)}catch{problems.push('Missing project source: '+spec.file);continue;}
  const digest=sha(current);
  if(digest===spec.target){console.log('OK',spec.file);continue;}
  if(spec.allowed.includes(digest)){pending.push({file:spec.file,original:current,target});console.log('READY',spec.file);continue;}
  problems.push('Changed source / unsupported version: '+spec.file+' ('+digest.slice(0,12)+')');
 }
 if(problems.length){for(const p of problems)console.error('STOP:',p);process.exitCode=2;return;}
 if(mode==='--check'){console.log(pending.length?'READY SA-45':'ALREADY INSTALLED SA-45');return;}
 if(mode==='--verify'){
  if(pending.length)die('SA-45 not installed: '+pending.map(p=>p.file).join(', '));
  console.log('VERIFIED SA-45',plan.length,'files');return;
 }
 if(!pending.length){console.log('ALREADY INSTALLED SA-45');return;}
 if(fs.existsSync(manifest))die('Existing backup: '+backup);
 fs.mkdirSync(backup,{recursive:true});
 const done=[];
 try{
  for(const p of pending){if(read(p.file)!==p.original)die('Changed during install: '+p.file);write(p.file,p.target);done.push(p)}
  for(const p of done){const expected=plan.find(x=>x.file===p.file).target;if(sha(read(p.file))!==expected)die('Verify failed: '+p.file)}
  fs.writeFileSync(manifest,JSON.stringify(done.map(p=>({file:p.file,original:p.original})),null,2),{flag:'wx'});
 }catch(e){for(const p of done.reverse())write(p.file,p.original);throw e}
 console.log('APPLIED SA-45',done.length,'files; backup '+backup);
}
try{run()}catch(e){console.error('STOP SA-45:',e.message);process.exitCode=1;}
