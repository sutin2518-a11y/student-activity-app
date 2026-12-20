'use strict';
const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const root=process.cwd();
const base=__dirname;
const version='SA42.1';
const backupDir=path.join(root,'.sa42-backups',version);
const files=[
  ['src/app/teacher/uniform/page.tsx','7d5c9937e4d4cb02fbfe138133356975dae4c088814f20bb52932b11ae141bf9'],
  ['src/app/api/teacher/uniform-attendance/route.ts',null],
  ['sql/SA42/01-SA42-Attendance-Apply.sql',null],
];
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const action=process.argv.includes('--undo')?'undo':process.argv.includes('--apply')?'apply':'check';
function fail(text){console.error('SA42_STOP:',text);process.exit(1)}
if(!fs.existsSync(path.join(root,'package.json'))||JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).name!=='student-activity-app')fail('Open the student-activity-app project folder first');
if(root!==base){const source=path.join(base,'patch-files');if(!fs.existsSync(source))fail('Please extract the whole patch ZIP into project root');}
const target=p=>path.join(root,p.replace(/\//g,path.sep));
const proposed=p=>path.join(base,'patch-files',p.replace(/\//g,path.sep));
if(action==='undo'){
  const manifest=path.join(backupDir,'manifest.json');if(!fs.existsSync(manifest))fail('Missing backup; not making changes');
  const saved=JSON.parse(fs.readFileSync(manifest,'utf8'));
  for(const item of saved){
    const dst=target(item.file),installed=proposed(item.file);
    if(!fs.existsSync(dst)||hash(dst)!==hash(installed))fail('Changed since installation: '+item.file);
  }
  for(const item of saved){
    const dst=target(item.file);
    if(item.existed)fs.copyFileSync(path.join(backupDir,item.file),dst);
    else fs.rmSync(dst,{force:true});
  }
  fs.rmSync(manifest,{force:true});
  console.log('SA42_UNDONE',saved.length,'files restored');process.exit(0);
}
if(fs.existsSync(path.join(backupDir,'manifest.json')))fail('Patch already installed or backup exists. Use --undo before reinstalling.');
for(const [file,expected] of files){
  const dst=target(file),patch=proposed(file);
  if(!fs.existsSync(patch))fail('Missing patch file: '+file);
  if(expected){if(!fs.existsSync(dst)||hash(dst)!==expected)fail('Local file differs from verified baseline: '+file+'; no files modified');}
  else if(fs.existsSync(dst))fail('File already exists: '+file+'; no files modified');
}
if(action==='check'){
  console.log('SA42_CHECK_OK',files.length,'files ready');process.exit(0);
}
const saved=[];
try{
  for(const [file] of files){
    const dst=target(file),existed=fs.existsSync(dst);
    if(existed){
      const old=path.join(backupDir,file);fs.mkdirSync(path.dirname(old),{recursive:true});fs.copyFileSync(dst,old);
    }
    saved.push({file,existed});
  }
  fs.mkdirSync(backupDir,{recursive:true});
  fs.writeFileSync(path.join(backupDir,'manifest.json'),JSON.stringify(saved,null,2));
  for(const [file] of files){
    const dst=target(file);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(proposed(file),dst);
  }
  console.log('SA42_READY',files.length,'files installed');
}catch(err){
  for(const item of saved){
    const dst=target(item.file),old=path.join(backupDir,item.file);
    if(item.existed&&fs.existsSync(old))fs.copyFileSync(old,dst);
    else if(!item.existed)fs.rmSync(dst,{force:true});
  }
  fail('Installation failed and original files were restored: '+String(err));
}
