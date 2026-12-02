const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const ts=require('typescript');
const source=fs.readFileSync(path.resolve(__dirname,'../src/components/group-sports/GroupSportsDashboard.tsx'),'utf8');
const checks=[];
function check(name,fn){fn();checks.push(name);console.log('PASS: '+name);}
check('TSX syntax',()=>{
 const r=ts.transpileModule(source,{fileName:'GroupSportsDashboard.tsx',compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext},reportDiagnostics:true});
 assert.equal((r.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
});
check('registration tabs; no initial search (extended by v33.57.12)',()=>{
 assert(source.includes('const lazyAthEntries=tab==="entries"'));
 assert(source.includes('useState<{school:string;event:string;sport:RegistrationSport|null}|null>(null)'));
 assert(source.includes('(!lazyAthEntries || (canManageSchool && !!athAppliedSearch))'));
 assert(source.includes('if (!requestedEntryKey || loading)'));
});
const block=source.slice(source.indexOf('  const normalizeSchoolSearch='),source.indexOf('  useEffect(()=>{setAthAppliedSearch(null);'));
assert(block.includes('const athEventIds='));
const js=ts.transpileModule(block+'\nreturn {schoolIds:athSchoolIds,eventIds:athEventIds};',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
const compute=new Function('athAppliedSearch','entrySchools','events','competition','eventRegistrationSport',js);
const schools=[{id:'a',name:'โรงเรียนฝายกวางวิทยาคม'},{id:'b',name:'โรงเรียนภูซางวิทยาคม'}];
const events=[{id:'101',competition_id:'c',sport:'athletics'},{id:'102',competition_id:'c',sport:'athletics'},{id:'f',competition_id:'c',sport:'football'},{id:'old',competition_id:'old',sport:'athletics'}];
function plan(search,allowed=schools){return compute(search?{...search,sport:"athletics"}:null,allowed,events,{id:'c'},e=>e.sport);}
check('no search returns no IDs',()=>assert.deepEqual(plan(null),{schoolIds:'',eventIds:''}));
check('event-only search is restricted to allowed schools and selected event',()=>assert.deepEqual(plan({school:'',event:'101'}),{schoolIds:'a,b',eventIds:'101'}));
check('partial school search handles whitespace',()=>assert.deepEqual(plan({school:' ฝาย กวาง ',event:''}),{schoolIds:'a',eventIds:'101,102'}));
check('combined filters and competition scope',()=>assert.deepEqual(plan({school:'ภูซาง',event:'102'}),{schoolIds:'b',eventIds:'102'}));
check('school account cannot expand beyond its allowed schools',()=>assert.equal(plan({school:'ภูซาง',event:'101'},[schools[0]]).schoolIds,''));
check('unknown school or non-athletics event has no fallback',()=>{assert.equal(plan({school:'ไม่พบ',event:''}).schoolIds,'');assert.equal(plan({school:'',event:'f'}).eventIds,'');assert(source.includes('if(lazyAthEntries && (!athSchoolIds || !athEventIds))'));});
check('database filtering precedes paging; counts only matched entry IDs',()=>{assert(source.includes('query=query.in("school_id",athSchoolIds.split(",")).in("event_id",athEventIds.split(","))'));assert(source.includes('const ids=entryRows.map(e=>e.id)'));assert(source.includes('.in("entry_id",ids.slice(i,i+100))'));});
check('clearing or editing filters hides rows and aborts stale requests',()=>{assert(source.includes('setAthAppliedSearch(null);setAthSearchPage(1)'));assert(source.includes('controller.abort()'));assert(source.includes('if(!athAppliedSearch || entryWaiting || entryLoadError'));});
check('form remains accessible during search and failure',()=>assert(source.includes('entryWaiting && !lazyAthEntries ? entryLoadPanel : !canManageSchool')));
check('audit uses independent full-school read only on demand',()=>{const a=source.slice(source.indexOf('async function auditRegistration'),source.indexOf('async function printFilteredRosters'));assert(a.includes('if(lazyAthEntries && !isDemo)'));assert(a.includes('.eq("competition_id",competition.id).eq("school_id",schoolId)'));assert(a.includes('const byId=new Map(candidates.map'));});
check('existing write and print actions retained',()=>{for(const name of ['sports_register_roster','sports_ath_register_relay_shared_v1','sports_school_edit_roster_v1','sports_admin_move_athletics_entry','sports_roster_details','SchoolLateRosterAppend','/group-sports/print?entry='])assert(source.includes(name),name);});
check('results paginated at 15 and count is not a total competition count',()=>{assert(source.includes('const athPageSize=15'));assert(source.includes('registrationRows.slice((athCurrentPage-1)*athPageSize,athCurrentPage*athPageSize)'));assert(source.includes('ยังไม่ได้ค้นหา · ใบสมัครเดิมยังอยู่ครบ'));});
console.log(`${checks.length}/${checks.length} checks passed (static and pure filter logic; not a live database/browser test).`);
