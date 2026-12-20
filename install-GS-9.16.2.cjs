'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const root=process.cwd();
const target=path.join(root,'src','components','group-sports','SportsAdminFullControl.tsx');
const payload=path.join(__dirname,'patch-files','SportsAdminFullControl.tsx');
const backupRoot=path.join(root,'.gs9162-backups');
const expectedBefore='4f8df8f440d41cf2d20d2c96e4b20b31718ee84581caa02c5944257a839ccf0e'; // GS 9.16.1
const expectedAfter='755a6505c6b9d66cc23f4390458e47fe8271ae579bc678e9f8624d029a071a08';
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const mode=process.argv[2]||'--check';
try{
  if(!fs.existsSync(payload)||sha(payload)!==expectedAfter)throw Error('STOP: patch file checksum mismatch');
  if(!fs.existsSync(target))throw Error('STOP: current admin page file not found');
  const current=sha(target);
  if(mode==='--check'){
    if(current===expectedAfter)console.log('GS9162_ALREADY_INSTALLED');
    else if(current===expectedBefore)console.log('GS9162_CHECK_OK 1 file to update');
    else throw Error('STOP: source is not verified GS9.16.1; do not overwrite any new edits');
  }else if(mode==='--apply'){
    if(current===expectedAfter){console.log('GS9162_ALREADY_INSTALLED');process.exit(0);}
    if(current!==expectedBefore)throw Error('STOP: original source differs from GS9.16.1; no changes made');
    fs.mkdirSync(backupRoot,{recursive:true});
    const folder='backup-'+new Date().toISOString().replace(/[:.]/g,'-');
    const loc=path.join(backupRoot,folder);fs.mkdirSync(loc,{recursive:true});
    const original=path.join(loc,'SportsAdminFullControl.tsx');
    fs.copyFileSync(target,original);
    fs.writeFileSync(path.join(backupRoot,'latest.json'),JSON.stringify({folder,before:expectedBefore,after:expectedAfter},null,2));
    fs.copyFileSync(payload,target);
    if(sha(target)!==expectedAfter){fs.copyFileSync(original,target);throw Error('STOP: copy verification failed; source restored');}
    console.log('GS9162_READY 1 file updated');console.log('Backup:',loc);
  }else if(mode==='--undo'){
    const marker=path.join(backupRoot,'latest.json');
    if(!fs.existsSync(marker))throw Error('STOP: undo backup marker missing');
    const info=JSON.parse(fs.readFileSync(marker,'utf8'));
    const original=path.join(backupRoot,info.folder,'SportsAdminFullControl.tsx');
    if(!fs.existsSync(original)||sha(original)!==expectedBefore||current!==expectedAfter)
      throw Error('STOP: backup or edited source changed, refusing to overwrite');
    fs.copyFileSync(original,target);console.log('GS9162_UNDO_OK previous source restored');
  }else throw Error('Use --check / --apply / --undo');
}catch(e){console.error(e.message);process.exitCode=1;}
