const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const source=fs.readFileSync(path.resolve(__dirname,'../src/app/admin/club-attendance/page.tsx'),'utf8');
const compiled=ts.transpileModule(source,{fileName:'page.tsx',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});
assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
let state=[],cursor=0,effects=[],refs=[],refCursor=0,allowClock=false,reads=0;
const React={useState(initial){const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return [state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}];},useRef(initial){const i=refCursor++;return refs[i]??(refs[i]={current:initial});},useEffect(fn){effects.push(fn);}};
const RealDate=Date;
class GuardedDate extends RealDate{constructor(...args){if(!args.length){assert.ok(allowClock,'Current time read during prerender or render');reads++;super('2026-12-16T17:30:00Z');}else super(...args);}}
const element=(type,props)=>({type,props});
const mocks={'react':React,'react/jsx-runtime':{jsx:element,jsxs:element},'next/link':()=>null,'@/lib/supabase':{supabase:{auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};},getSession(){throw new Error('No session request expected before user action');}}}}};
const mod={exports:{}};
new Function('require','module','exports','Date',compiled.outputText)(id=>{assert.ok(id in mocks,id);return mocks[id];},mod,mod.exports,GuardedDate);
function render(){cursor=0;refCursor=0;effects=[];return mod.exports.default();}
function find(node,predicate){if(Array.isArray(node)){for(const child of node){const match=find(child,predicate);if(match)return match;}return;}if(!node||typeof node!=='object')return;if(predicate(node))return node;return find(node.props?.children,predicate);}
const before=render();const first=find(before,n=>n.type==='input'&&n.props.type==='date');assert.equal(first.props.value,'');assert.equal(first.props.disabled,true);assert.equal(reads,0);assert.equal(find(before,n=>n.type==='button').props.disabled,true);
allowClock=true;for(const effect of effects)effect();allowClock=false;
const after=render();const field=find(after,n=>n.type==='input'&&n.props.type==='date');assert.equal(field.props.value,'2026-12-17');assert.equal(field.props.max,'2026-12-17');assert.equal(field.props.disabled,false);assert.equal(reads,1);assert.equal(find(after,n=>n.type==='button').props.disabled,false);
field.props.onChange({target:{value:'2026-12-15'}});const selected=render();assert.equal(find(selected,n=>n.type==='input'&&n.props.type==='date').props.value,'2026-12-15');assert.equal(reads,1);
console.log('PASS_SA39C_HOTFIX2_PRERENDER_DATE_MOCK');
