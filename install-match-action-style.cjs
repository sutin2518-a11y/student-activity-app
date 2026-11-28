'use strict';
const fs=require('fs'),path=require('path'),os=require('os');
const root=process.cwd(),apply=process.argv.includes('--apply');
let ts;try{ts=require(require.resolve('typescript',{paths:[root]}));}catch{console.error('ERROR: TypeScript not found. Run npm ci in project first.');process.exit(1);}
const base='src/components/group-sports/';
// Same background as the existing blue certificate button. Only className is replaced.
const style='inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:border-[#10388d] hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-blue-300 disabled:bg-blue-300 disabled:opacity-60';
const specs=[
 ...['Basketball','Football','Futsal'].map(n=>({f:base+n+'Dashboard.tsx',rules:[{label:'แก้ไข / บันทึกผล',click:'setEditMatch'},{label:'กำหนดทีม / บันทึกผล',click:'setEditMatch',extra:'mt-3'},{label:'บันทึกโปรแกรม / ผล',form:'saveMatch'}]})),
 ...['Volleyball','Takraw'].map(n=>({f:base+n+'Dashboard.tsx',rules:[{label:'แก้ไข / บันทึกผล',click:'open'},{label:'ยืนยันบันทึก',form:'save'}]})),
 {f:base+'TableTennisDashboard.tsx',rules:[{label:'บันทึกผล',click:'openMatch'},{label:'บันทึก',form:'save'}]},
 {f:base+'PetanqueDashboard.tsx',rules:[{label:'บันทึกผล',click:'setEdit'},{label:'บันทึก',form:'save'}]},
 {f:base+'BoxingDashboard.tsx',rules:[{label:'บันทึกผล',click:'setEdit',extra:'mt-2'},{label:'บันทึก',form:'saveBout'}]},
 {f:base+'AthleticsDashboard.tsx',rules:[{label:'บันทึกผล',click:'setMode',clickText:"'result'"},{label:'บันทึก',form:'save'}]},
 {f:'src/app/group-sports/esports/page.tsx',rules:[{label:'บันทึกโปรแกรม / ผล',ancestor:'MatchCard',extra:'w-full'}]},
 {f:'src/app/group-sports/officials/my/page.tsx',rules:[{label:'บันทึกผล',click:'setEdit'},{label:'ยืนยันบันทึกผล',form:'saveFootball'}]},
];
function parse(s,f){const sf=ts.createSourceFile(f,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);if(sf.parseDiagnostics.length)throw Error('TSX parse failed: '+f);return sf;}
function nodes(n,p){const a=[];function walk(x){if(p(x))a.push(x);ts.forEachChild(x,walk);}walk(n);return a;}
function tag(n,sf){return ts.isJsxElement(n)?n.openingElement.tagName.getText(sf):'';}
function attr(n,k,sf){return n.openingElement.attributes.properties.find(x=>ts.isJsxAttribute(x)&&x.name.getText(sf)===k);}
function parent(n,p){for(let x=n.parent;x;x=x.parent)if(p(x))return x;return null;}
function norm(s){return s.replace(/\s+/g,' ').trim();}
function hasWord(s,w){return new RegExp('\\b'+w+'\\b').test(s);}
function labels(n,sf){const raw=norm(n.children.filter(ts.isJsxText).map(x=>x.getText(sf)).join(' '));const literal=n.children.flatMap(x=>ts.isJsxExpression(x)&&x.expression?nodes(x.expression,y=>ts.isStringLiteral(y)||ts.isNoSubstitutionTemplateLiteral(y)).map(y=>norm(y.text)):[]);return [raw,...literal];}
function patch(s,spec){const sf=parse(s,spec.f),buttons=nodes(sf,n=>tag(n,sf)==='button'),edits=[];
 for(const r of spec.rules){const hits=buttons.filter(n=>{if(!labels(n,sf).includes(r.label))return false;const click=attr(n,'onClick',sf)?.getText(sf)||'';
  if(r.click&&!hasWord(click,r.click))return false;if(r.clickText&&!click.includes(r.clickText)&&!click.includes(r.clickText.replace(/'/g,'"')))return false;
  if(r.form){const form=parent(n,x=>tag(x,sf)==='form');if(!form||!hasWord(attr(form,'onSubmit',sf)?.getText(sf)||'',r.form))return false;}
  if(r.ancestor&&!parent(n,x=>ts.isFunctionDeclaration(x)&&x.name?.text===r.ancestor))return false;
  return true;});
 if(hits.length!==1)throw Error(`${spec.f}: expected one '${r.label}', found ${hits.length}. No files changed.`);
 const a=attr(hits[0],'className',sf);if(!a?.initializer)throw Error('Missing className '+spec.f);
 const start=a.initializer.getStart(sf),end=a.initializer.end,text=JSON.stringify(style+(r.extra?' '+r.extra:''));
 if(s.slice(start,end)!==text)edits.push({start,end,text});
 }
 let out=s;for(const e of edits.sort((a,b)=>b.start-a.start))out=out.slice(0,e.start)+e.text+out.slice(e.end);
 parse(out,spec.f);return {out,count:edits.length};
}
try{if(!fs.existsSync(path.join(root,'package.json')))throw Error('Run from student-activity-app');
 const pending=[];let total=0;for(const spec of specs){const full=path.join(root,spec.f),old=fs.readFileSync(full,'utf8'),{out,count}=patch(old,spec);console.log(`${count?'READY':'UNCHANGED'} ${spec.f} (${count} buttons)`);if(count){pending.push({full,f:spec.f,old,out});total+=count;}}
 if(!apply){console.log(`CHECK READY - no files changed. ${total} buttons in ${pending.length} files.`);process.exit(0);}
 if(!pending.length){console.log('ALREADY APPLIED - no files changed.');process.exit(0);}
 for(const x of pending)if(fs.readFileSync(x.full,'utf8')!==x.old)throw Error('File changed during check: '+x.f);
 const backup=fs.mkdtempSync(path.join(os.tmpdir(),'sports-match-action-style-backup-'));for(const x of pending){const b=path.join(backup,x.f);fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(x.full,b);}
 const attempted=[];try{for(const x of pending){attempted.push(x);fs.writeFileSync(x.full,x.out,'utf8');}}catch(e){for(const x of attempted)fs.copyFileSync(path.join(backup,x.f),x.full);throw e;}
 console.log(`APPLIED ${total} buttons in ${pending.length} files. Backup: ${backup}`);
}catch(e){console.error('ERROR: '+e.message);process.exitCode=1;}
