const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function compile(p){const r=ts.transpileModule(fs.readFileSync(path.join(root,p),'utf8'),{fileName:p,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;}
let state=[],cursor=0;
const React={useId:()=>':test:',useState(initial){const i=cursor++;if(!(i in state))state[i]=initial;return [state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}];}};
const element=(type,props)=>({type,props});const mocks={react:React,'react/jsx-runtime':{jsx:element,jsxs:element},'@/lib/sa-club-request-client':{choiceKey:c=>JSON.stringify([c.order_no,c.source_title])}};
const mod={exports:{}};new Function('require','module','exports',compile('src/components/sa/ClubChoicePicker.tsx'))(id=>{assert.ok(id in mocks,id);return mocks[id];},mod,mod.exports);
const Picker=mod.exports.SearchableClubPicker;
function all(node,predicate,out=[]){if(Array.isArray(node)){for(const child of node)all(child,predicate,out);}else if(node&&typeof node==='object'){if(predicate(node))out.push(node);all(node.props?.children,predicate,out);}return out;}
const items=[{id:'a',name:'ชุมนุม A',source:'กลุ่ม 1',no:'1'},{id:'b',name:'ชุมนุม A',source:'กลุ่ม 2',no:'1'},{id:'c',name:'ชุมนุม B',source:'กลุ่ม 3',no:'2'}];let chosen=items[0],changes=[],allowChange=true;
function render(disabled=false){cursor=0;return Picker({items,value:chosen,onChange:c=>{changes.push(c);if(allowChange)chosen=c;},getKey:c=>c.id,getLabel:c=>`${c.name} · ${c.source}`,getSearchText:c=>c.no,allowClear:false,clearOnType:false,disabled});}
function input(tree){return all(tree,n=>n.type==='input')[0];}function options(tree){return all(tree,n=>n.props?.role==='option');}
let tree=render();assert.equal(input(tree).props.value,'ชุมนุม A · กลุ่ม 1');input(tree).props.onFocus();tree=render();assert.equal(options(tree).length,3);
input(tree).props.onChange({target:{value:'กลุ่ม 2'}});tree=render();assert.equal(options(tree).length,1);assert.equal(changes.length,0);assert.equal(chosen.id,'a');
allowChange=false;options(tree)[0].props.onClick();tree=render();assert.equal(chosen.id,'a');assert.equal(input(tree).props.value,'ชุมนุม A · กลุ่ม 1');
allowChange=true;input(tree).props.onFocus();tree=render();input(tree).props.onChange({target:{value:'กลุ่ม 2'}});tree=render();input(tree).props.onKeyDown({key:'Enter',preventDefault(){}});tree=render();assert.equal(chosen.id,'b');assert.equal(input(tree).props.value,'ชุมนุม A · กลุ่ม 2');assert.equal(options(tree).length,0);
assert.equal(input(render(true)).props.disabled,true);
const teacher=fs.readFileSync(path.join(root,'src/app/teacher/club/page.tsx'),'utf8');const layout=fs.readFileSync(path.join(root,'src/app/admin/layout.tsx'),'utf8');
for(const p of ['src/app/teacher/club/page.tsx','src/app/admin/layout.tsx','src/app/admin/students/page.tsx','src/app/student/club/page.tsx'])compile(p);
assert.match(teacher,/SearchableClubPicker<ClubAccessItem>/);assert.match(teacher,/clearOnType=\{false\}/);assert.match(teacher,/c\.id!==selected\?\.id&&canLeave\(\)/);assert.match(teacher,/if\(i\.items\.length===1\)/);assert.doesNotMatch(teacher,/<select id="club-choice"/);
for(const href of ['/admin/club-health','/admin/club-attendance','/admin/club-evaluation','/admin/clubs','/admin/club-requests'])assert.equal(layout.split(`href: "${href}"`).length-1,1,href);
console.log('PASS_SA40A_CLUB_PICKER_AND_NAV_MOCK');
