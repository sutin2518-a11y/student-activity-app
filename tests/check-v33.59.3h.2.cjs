const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const path='src/components/group-sports/SchoolSubmissionsContent.tsx';
const ui=fs.readFileSync(path,'utf8');
const sql=fs.readFileSync('supabase/migrations/202612040105_sports_opening_school_reopen.sql','utf8');
const api=fs.readFileSync('src/app/api/group-sports/opening-management/route.ts','utf8');
let n=0;
const test=async(name,fn)=>{await fn();n++;console.log('PASS '+name)};
const compile=(s,f)=>ts.transpileModule(s,{fileName:f,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
const block=ui.slice(ui.indexOf('  async function cancelOwnSubmission()'),ui.indexOf('  async function download('));
const visibility=ui.match(/const canCancelOwn = ([\s\S]+?);/)[1];
const isVisible=new Function('schoolAccount','reviewer','selectedSchool','row','return '+visibility);
function simulate(overrides={}){
 const calls=[],events=[];
 const args={busy:false,loading:false,competition:{id:'comp'},selectedSchool:{school_id:'school-A',school_name:'A'},row:{revision:4},canCancelOwn:true,
 sportsConfirm:async()=>true,setBusy:v=>events.push(['busy',v]),setError:v=>events.push(['error',v]),setNotice:v=>events.push(['notice',v]),setFile:v=>events.push(['file',v]),setFileKey:fn=>events.push(['key',fn(1)]),load:async()=>events.push(['load']),displayError:e=>e.message,
 supabase:{rpc:async(name,params)=>{calls.push({name,params});return {data:{status:'returned'},error:null}}},...overrides};
 const run=new Function(...Object.keys(args),block+'\nreturn cancelOwnSubmission();');
 return {run:()=>run(...Object.values(args)),calls,events};
}
(async()=>{
 await test('TSX syntax',()=>assert.deepEqual((compile(ui,path).diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error),[]));
 await test('school UI only for active submitted/accepted document states',()=>{for(const status of ['submitted','accepted'])assert.equal(isVisible(true,false,{}, {word_path:'x',status}),true);for(const status of ['returned','not_submitted'])assert.equal(isVisible(true,false,{}, {word_path:'x',status}),false);assert.equal(isVisible(false,false,{}, {word_path:'x',status:'accepted'}),false);assert.equal(isVisible(true,true,{}, {word_path:'x',status:'accepted'}),false);assert.equal(isVisible(true,false,{}, {word_path:null,status:'accepted'}),false);});
 await test('cancel sends current school/revision and refreshes',async()=>{const s=simulate();await s.run();assert.deepEqual(s.calls,[{name:'sports_opening_school_reopen_v1',params:{p_comp:'comp',p_school:'school-A',p_revision:4}}]);assert(s.events.some(e=>e[0]==='load'));assert(s.events.some(e=>e[0]==='file'&&e[1]===null));assert.deepEqual(s.events.at(-1),['busy',false]);});
 await test('declined confirmation and unavailable states do not call RPC',async()=>{for(const o of [{sportsConfirm:async()=>false},{busy:true},{loading:true},{canCancelOwn:false},{row:null}]){const s=simulate(o);await s.run();assert.equal(s.calls.length,0);}});
 await test('RPC error does not show success or clear selected file',async()=>{const s=simulate({supabase:{rpc:async()=>({error:{message:'denied'}})}});await s.run();assert(s.events.some(e=>e[0]==='error'&&e[1].includes('denied')));assert(!s.events.some(e=>e[0]==='load'||e[0]==='file'));assert.deepEqual(s.events.at(-1),['busy',false]);});
 await test('SQL checks real active school account and role before mutation',()=>{for(const v of ['auth.uid() is null','sa.user_id=auth.uid()','sa.is_active','sa.competition_id=p_comp','sa.school_id=p_school','r.user_id=sa.user_id and r.school_id=sa.school_id','r.is_active','r.role=\'school_manager\'','r.competition_id=p_comp or r.competition_id is null','cs.school_id=sa.school_id','c.slug=\'phayao-secondary-group-sports-2569\'','42501'])assert(sql.includes(v),v);assert(sql.indexOf('42501')<sql.indexOf('update public.sports_school_submissions'));});
 await test('SQL checks status, document path, revision, locks and count',()=>{for(const v of ["s.status in ('submitted','accepted')","s.word_path like (p_comp::text||'/'||p_school::text||'/%.docx')",'s.revision=p_revision','for update','s.status::text=v_old','v_count<>1','40001'])assert(sql.includes(v),v);});
 await test('only submission state/note changes; no file deletion',()=>{assert.equal((sql.match(/update public\.sports_school_submissions[^;]+;/g)||[]).length,1);assert(sql.includes("set status='returned', review_note=v_note"));assert(!/\b(delete from|truncate|drop table)\b/i.test(sql));assert(sql.includes('sports_opening_review_audit'));assert(sql.includes("values(p_comp,p_school,p_revision,v_old,'returned',v_note,auth.uid())"));});
 await test('authenticated only, fixed search path',()=>{assert(sql.includes("security definer set search_path = ''"));assert(sql.includes('from public, anon, authenticated'));assert(sql.includes('to authenticated;'));});
 await test('old upload flow and ZIP filtering remain',()=>{assert(ui.includes('supabase.rpc("sports_submit_school_info"'));assert(ui.includes('p_expected_revision: row?.revision || 0'));assert(ui.includes('row?.status === "returned" && !file'));assert(ui.includes('row?.status === "accepted"'));assert(api.includes("r.has_word&&(r.status==='submitted'||r.status==='accepted')"));assert.equal((api.match(/rows\.filter\(readyWord\)/g)||[]).length,2);});
 console.log(`${n}/${n} checks passed`);
})().catch(e=>{console.error(e);process.exitCode=1});
