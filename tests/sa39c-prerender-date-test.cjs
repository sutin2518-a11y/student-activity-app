const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function compile(p){const result=ts.transpileModule(fs.readFileSync(path.join(root,p),'utf8'),{fileName:p,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return result.outputText;}
let state=[],cursor=0,effects=[],refs=[],refCursor=0,allowClock=false,reads=0,authCallback,session=null,requests=[],timers=[];
const React={useState(initial){const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return [state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}];},useRef(initial){const i=refCursor++;return refs[i]??(refs[i]={current:initial});},useEffect(fn){effects.push(fn);}};
const RealDate=Date;
class GuardedDate extends RealDate{constructor(...args){if(!args.length){assert.ok(allowClock,'Current time read during prerender or render');reads++;super('2026-12-16T17:30:00Z');}else super(...args);}}
const element=(type,props)=>({type,props});
const mocks={'@/components/sa/ClubChoicePicker':{SearchableSelect:()=>null},'react':React,'react/jsx-runtime':{jsx:element,jsxs:element},'next/link':()=>null,'@/lib/supabase':{supabase:{auth:{onAuthStateChange(fn){authCallback=fn;return {data:{subscription:{unsubscribe(){}}}};},async getSession(){assert.ok(session,'No session request expected without auth');return {data:{session},error:null};}}}}};
async function fetchMock(url,opts){const p=new URL(url,'https://example.invalid').searchParams;requests.push(Object.fromEntries(p));assert.equal(opts.headers.Authorization,'Bearer token');assert.equal(opts.cache,'no-store');return {ok:true,json:async()=>({year:'2569',start:p.get('from'),end:p.get('to'),dates:[],items:[],excludedGroups:0,unmatchedSessions:0})};}
function load(p){const mod={exports:{}};new Function('require','module','exports','Date','fetch','setTimeout',compile(p))(id=>{assert.ok(id in mocks,id);return mocks[id];},mod,mod.exports,GuardedDate,fetchMock,fn=>{timers.push(fn);});return mod.exports;}
const monitor=load('src/app/club-monitor/page.tsx');mocks['../../club-monitor/page']=monitor;
const wrapper=load('src/app/admin/club-attendance/page.tsx');
function find(node,predicate){if(Array.isArray(node)){for(const child of node){const match=find(child,predicate);if(match)return match;}return;}if(!node||typeof node!=='object')return;if(predicate(node))return node;return find(node.props?.children,predicate);}
assert.ok(find(wrapper.default(),n=>n.type===monitor.default),'Admin must use shared monitor');
function render(){cursor=0;refCursor=0;effects=[];return monitor.default();}
function dateFields(tree){return ['เริ่มวันที่','ถึงวันที่'].map(label=>find(find(tree,n=>n.type==='label'&&Array.isArray(n.props.children)&&n.props.children[0]===label),n=>n.type==='input'&&n.props.type==='date'));}
function refreshButton(tree){return find(tree,n=>n.type==='button'&&n.props.children==='แสดงผล / รีเฟรช');}
async function settle(){for(let i=0;i<12;i++)await Promise.resolve();}
(async()=>{
 const before=render();assert.deepEqual(dateFields(before).map(n=>n.props.value),['','']);assert.equal(refreshButton(before).props.disabled,true);assert.equal(reads,0);assert.equal(requests.length,0);
 allowClock=true;for(const effect of effects)effect();allowClock=false;
 const after=render();assert.deepEqual(dateFields(after).map(n=>n.props.value),['2026-12-14','2026-12-17']);assert.equal(dateFields(after)[0].props.max,'2026-12-17');assert.equal(reads,1);assert.equal(requests.length,0);
 session={user:{id:'u'},access_token:'token'};authCallback('INITIAL_SESSION',session);assert.equal(requests.length,0);assert.equal(timers.length,1);timers.shift()();await settle();assert.deepEqual(requests,[{mode:'monitor-report',from:'2026-12-14',to:'2026-12-17',weekday:'all'}]);
 let tree=render();dateFields(tree)[0].props.onChange({target:{value:'2026-12-15'}});tree=render();assert.equal(dateFields(tree)[0].props.value,'2026-12-15');assert.equal(requests.length,1);refreshButton(tree).props.onClick();await settle();assert.equal(requests[1].from,'2026-12-15');assert.equal(requests[1].to,'2026-12-17');assert.equal(reads,1);
 session=null;authCallback('SIGNED_OUT',null);tree=render();assert.ok(find(tree,n=>n.props?.role==='alert'));assert.equal(requests.length,2);
 console.log('PASS_SA39C_SHARED_MONITOR_PRERENDER_DATE_MOCK');
})().catch(e=>{console.error(e);process.exitCode=1;});
