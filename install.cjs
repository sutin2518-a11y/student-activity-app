'use strict';
// Run from the project root. Insert only the two new menu links.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=p=>fs.readFileSync(p,'utf8');
const src='src/app/group-sports/officials/my/',page=src+'athletes/page.tsx';
const operations=[];
function plan(p,body){
 const before=fs.existsSync(p)?read(p):null;
 if(before===body)return;
 if(p===page&&before!==null)throw Error('STOP: existing custom page '+page);
 operations.push({p,before,body});
}
if(!fs.existsSync('package.json')||!fs.existsSync('src/lib/supabase.ts'))throw Error('Run from student-activity-app');
for(const p of [src+'page.tsx','src/components/group-sports/GroupSportsDashboard.tsx']){
 const old=read(p),dash=p.includes('GroupSportsDashboard');
 if(old.includes('href="/group-sports/officials/my/athletes"'))continue;
 const anchor='<Link prefetch={false} href="/group-sports/officials/my/personnel"';
 const pattern=dash?old.split(/\r?\n/).filter(l=>l.includes(anchor)&&l.includes('canRecordResults')):[anchor];
 if(pattern.length!==1||old.split(pattern[0]).length!==2)throw Error('STOP: menu differs '+p);
 const line=pattern[0];
 const link=dash?line.slice(0,line.indexOf('personnel">'))+'athletes">ลงทะเบียนนักกีฬาย้อนหลัง</Link>}'+(old.includes('\r\n')?'\r\n':'\n'):'<Link prefetch={false} href="/group-sports/officials/my/athletes" className="mr-2 mb-2 inline-flex rounded-xl bg-white px-4 py-3 text-sm font-bold !text-blue-900">ลงทะเบียนนักกีฬาย้อนหลัง</Link>';
 if(dash&&!line.includes('personnel">'))throw Error('STOP: menu markup differs');
 plan(p,old.replace(line,()=>link+line));
}
plan(page,read(path.join(__dirname,'athletes-page.tsx')));
if(operations.length){
 const dir=path.join(__dirname,'backup-'+Date.now()+'-'+crypto.randomBytes(3).toString('hex'));
 fs.mkdirSync(dir);
 for(const {p,before} of operations)if(before!==null){
 const dest=path.join(dir,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,before,{flag:'wx'});
 }
 for(const {p,body,before} of operations){
 fs.mkdirSync(path.dirname(p),{recursive:true});
 if(before!==null&&read(p)!==before)throw Error('File changed: '+p);
 fs.writeFileSync(p,body,{flag:before===null?'wx':'w'});
 }
 console.log('Backup:',dir);
}
console.log('GS_910_UI_READY',operations.length);
