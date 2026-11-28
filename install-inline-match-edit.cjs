'use strict';
const fs=require('fs'),path=require('path'),os=require('os');
const root=process.cwd(),apply=process.argv.includes('--apply');
let ts;try{ts=require(require.resolve('typescript',{paths:[root]}));}catch{console.error('ERROR: TypeScript not installed. Run npm ci in the project first.');process.exit(1);}
const base='src/components/group-sports/';
const specs=[
 ...['Basketball','Football','Futsal'].map(n=>({n,handler:'saveMatch',state:'editMatch',item:'m',tag:'tr',list:'eventMatches',cols:7})),
 ...['Volleyball','Takraw','TableTennis'].map(n=>({n,handler:'save',state:'edit',item:'m',tag:'tr',list:'eventMatches',cols:'{canScore?6:5}'})),
 {n:'Petanque',handler:'save',state:'edit',item:'m',tag:'tr',list:'listed',cols:'{canScore?6:5}'},
 {n:'Boxing',handler:'saveBout',state:'edit',item:'b',tag:'article',list:'bouts'},
 {n:'Athletics',handler:'save',state:'edit',item:'p',tag:'tr',list:'filtered',cols:"{tab==='print'?7:6}"},
];
const marker='inline-match-editor-v1';
function parse(s,f){const sf=ts.createSourceFile(f,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);if(sf.parseDiagnostics.length)throw Error('TSX parse: '+sf.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; '));return sf;}
function nodes(sf,pred){const found=[];function walk(n){if(pred(n))found.push(n);ts.forEachChild(n,walk);}walk(sf);return found;}
function one(a,label){if(a.length!==1)throw Error('Expected one '+label+', found '+a.length);return a[0];}
function parent(n,p){for(let a=n.parent;a;a=a.parent)if(p(a))return a;return null;}
const tag=(n,sf)=>ts.isJsxElement(n)?n.openingElement.tagName.getText(sf):'';
function attr(n,name,sf){return n.openingElement.attributes.properties.find(a=>ts.isJsxAttribute(a)&&a.name.getText(sf)===name);}
function mapFor(n,sf){return parent(n,a=>ts.isCallExpression(a)&&ts.isPropertyAccessExpression(a.expression)&&a.expression.name.text==='map');}
function patch(s,f,c){const sf=parse(s,f);const forms=nodes(sf,n=>tag(n,sf)==='form'&&new RegExp('\\b'+c.handler+'\\b').test(attr(n,'onSubmit',sf)?.getText(sf)||''));const form=one(forms,'score form '+c.handler);
 if(s.includes(marker)){const map=mapFor(form,sf);if(!map||!map.expression.expression.getText(sf).startsWith(c.list)||!form.parent)throw Error('Existing marker but inline form not found');return s;}
 // Reject unexpected variations rather than overwriting newer work.
 if(mapFor(form,sf))throw Error('Form already inside a list; inspect manually');
 const guard=parent(form,n=>ts.isJsxExpression(n));if(!guard||!guard.expression||!ts.isBinaryExpression(guard.expression)||guard.expression.operatorToken.kind!==ts.SyntaxKind.AmpersandAmpersandToken||guard.expression.right!==form||!new RegExp('\\b'+c.state+'\\b').test(guard.expression.left.getText(sf)))throw Error('Unexpected form guard');
 const row=one(nodes(sf,n=>{if(tag(n,sf)!==c.tag)return false;const k=attr(n,'key',sf);if(k?.initializer?.expression?.getText(sf)!==c.item+'.id')return false;const a=mapFor(n,sf);return !!a&&a.expression.expression.getText(sf).startsWith(c.list)&&a.arguments.some(fn=>ts.isArrowFunction(fn)&&fn.parameters[0]?.name.getText(sf)===c.item&&fn.body===n);}), 'target '+c.tag+' in '+c.list);
 const raw=row.getText(sf),old=guard.getText(sf),condition=guard.expression.getText(sf),formText=form.getText(sf),permission=guard.expression.left.getText(sf);
 // Preserve original permission guard and form verbatim. Match ID is an extra UI condition only.
 const content=`{${c.state}?.id===${c.item}.id&&(${condition})}`;
 let replacement;
 if(c.tag==='tr'){
   const cols=typeof c.cols==='number'?`{${c.cols}}`:c.cols;
   replacement=`<InlineMatchFragment key={${c.item}.id}>${raw}{${c.state}?.id===${c.item}.id&&(${permission})&&<tr className="bg-blue-50/40"><td colSpan=${cols} className="p-2 sm:p-3">{/* ${marker} */}${formText}</td></tr>}</InlineMatchFragment>`;
 }else{
   const at=row.closingElement.getStart(sf)-row.getStart(sf);
   replacement=raw.slice(0,at)+`{/* ${marker} */}${content}`+raw.slice(at);
 }
 const changes=[{start:row.getStart(sf),end:row.end,text:replacement},{start:guard.getStart(sf),end:guard.end,text:''}];
 if(c.tag==='tr'){
   if(/\bInlineMatchFragment\b/.test(s))throw Error('Fragment alias already in use');
   const imp=sf.statements.find(ts.isImportDeclaration);if(!imp)throw Error('Import not found');changes.push({start:imp.getStart(sf),end:imp.getStart(sf),text:'import { Fragment as InlineMatchFragment } from "react";'+(s.includes('\r\n')?'\r\n':'\n')});
 }
 let out=s;for(const x of changes.sort((a,b)=>b.start-a.start))out=out.slice(0,x.start)+x.text+out.slice(x.end);
 const next=parse(out,f),moved=one(nodes(next,n=>tag(n,next)==='form'&&new RegExp('\\b'+c.handler+'\\b').test(attr(n,'onSubmit',next)?.getText(next)||'')),'moved form');
 if(moved.getText(next)!==formText||!mapFor(moved,next)||out.split(old).length>2)throw Error('Form verification failed');
 // For table rows, preserve existing header/body cells; do not introduce a form directly under tbody.
 if(c.tag==='tr'&&!parent(moved,n=>tag(n,next)==='td'))throw Error('Table form missing cell');
 return out;
}
try{
 if(!fs.existsSync(path.join(root,'package.json')))throw Error('Run from student-activity-app');
 const changes=[];for(const c of specs){const f=base+c.n+'Dashboard.tsx',full=path.join(root,f),old=fs.readFileSync(full,'utf8'),next=patch(old,f,c);changes.push({f,full,old,next});console.log((old===next?'UNCHANGED ':'READY ')+f);}
 // RoV group/knockout already uses MatchCard with the form inside each match article.
 const rov='src/app/group-sports/esports/page.tsx',r=fs.readFileSync(path.join(root,rov),'utf8'),rf=parse(r,rov);
 const card=one(nodes(rf,n=>ts.isFunctionDeclaration(n)&&n.name?.text==='MatchCard'),'RoV MatchCard');
 if(!nodes(card,n=>tag(n,rf)==='form'&&!!parent(n,a=>tag(a,rf)==='article')).length)throw Error('RoV MatchCard is different; inspect manually');
 console.log('UNCHANGED '+rov+' (already inline)');
 if(!apply){console.log('CHECK READY - no files changed.');process.exit(0);}
 const pending=changes.filter(x=>x.old!==x.next);if(!pending.length){console.log('ALREADY APPLIED - no files changed.');process.exit(0);}
 for(const x of pending)if(fs.readFileSync(x.full,'utf8')!==x.old)throw Error('File changed during check: '+x.f);
 const backup=fs.mkdtempSync(path.join(os.tmpdir(),'sports-inline-edit-backup-'));
 for(const x of pending){const b=path.join(backup,x.f);fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(x.full,b);}
 const attempted=[];try{for(const x of pending){attempted.push(x);fs.writeFileSync(x.full,x.next,'utf8');}}catch(e){for(const x of attempted)fs.copyFileSync(path.join(backup,x.f),x.full);throw e;}
 console.log('APPLIED '+pending.length+' files. Backup: '+backup);
}catch(e){console.error('ERROR: '+e.message);process.exitCode=1;}
