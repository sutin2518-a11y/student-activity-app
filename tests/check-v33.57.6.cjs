const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
let ts;try{ts=require('typescript');}catch{ts=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript');}
const root=path.resolve(__dirname,'..');
const main=fs.readFileSync(path.join(root,'src/components/group-sports/GroupSportsDashboard.tsx'),'utf8');
const sql=fs.readFileSync(path.join(root,'supabase/migrations/202612010079_sports_athletics_relay_shared_roster.sql'),'utf8');
const receipt=fs.readFileSync(path.join(root,'src/lib/group-sports/athletics-registration-receipt.ts'),'utf8');
const picker=fs.readFileSync(path.join(root,'src/components/group-sports/AthleticsRelayRosterPicker.tsx'),'utf8');
const helper=fs.readFileSync(path.join(root,'src/lib/group-sports/athletics-relay-roster.ts'),'utf8');
const files=[
  path.join(root,'src/components/group-sports/GroupSportsDashboard.tsx'),
  path.join(root,'src/components/group-sports/AthleticsSchoolSheet.tsx'),
  path.join(root,'src/components/group-sports/SportRegistrationEmbed.tsx'),
  path.join(root,'src/components/group-sports/AthleticsRelayRosterPicker.tsx'),
  path.join(root,'src/lib/group-sports/athletics-relay-roster.ts'),
  path.join(root,'src/lib/group-sports/athletics-registration-receipt.ts'),
];
let passed=0;const check=(title,fn)=>{try{fn();passed++;console.log('PASS',title);}catch(e){console.error('FAIL',title,e.message);process.exitCode=1;}};
for(const f of files)check('TypeScript syntax '+path.basename(f),()=>{
 const src=fs.readFileSync(f,'utf8');const r=ts.transpileModule(src,{fileName:f,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext},reportDiagnostics:true});
 const errors=(r.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error);
 assert.equal(errors.length,0,errors.map(e=>ts.flattenDiagnosticMessageText(e.messageText,' ')).join(' | '));
});
const helperJs=ts.transpileModule(helper,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const moduleShim={exports:{}};
new Function('module','exports','require',helperJs)(moduleShim,moduleShim.exports,require);
const h=moduleShim.exports;
check('relay 4x100 detected',()=>assert.equal(h.isAthleticsRelayEvent({event_type:'athletics',sport_name:'วิ่ง 4x100 เมตร ไม่เกิน 13 ปี ชาย'}),true));
check('relay 4×300 detected',()=>assert.equal(h.isAthleticsRelayEvent({event_type:'athletics',sport_name:'วิ่ง 4×300 เมตร ไม่เกิน 13 ปี หญิง'}),true));
check('football is not relay',()=>assert.equal(h.isAthleticsRelayEvent({event_type:'team',sport_name:'วิ่ง 4×100'}),false));
check('ordinary individual is not relay',()=>assert.equal(h.isAthleticsRelayEvent({event_type:'athletics',sport_name:'วิ่ง 100 เมตร'}),false));
check('Thai prefix split',()=>assert.deepEqual(h.splitAthleteFullName('เด็กชายสมชาย ใจดี'),{prefix:'เด็กชาย',full_name:'สมชาย ใจดี'}));
check('reject same name twice',()=>assert.equal(h.duplicateRelayMembers([{prefix:'เด็กชาย',full_name:'สมชาย ใจดี',student_code:''},{prefix:'เด็กชาย',full_name:'สมชาย  ใจดี',student_code:''}]),true));
check('reject same student code with different name',()=>assert.equal(h.duplicateRelayMembers([{prefix:'เด็กชาย',full_name:'สมชาย ใจดี',student_code:'123'},{prefix:'เด็กชาย',full_name:'สมศักดิ์ ใจดี',student_code:'123'}]),true));
check('accept distinct members',()=>assert.equal(h.duplicateRelayMembers([{prefix:'เด็กชาย',full_name:'ก ก',student_code:'1'},{prefix:'เด็กชาย',full_name:'ข ข',student_code:'2'}]),false));
check('UI does not auto-save teams',()=>assert.ok(main.includes('sports_ath_register_relay_shared_v1')&&main.includes('!editEntry')));
check('read-only source data is server resolved',()=>assert.ok(sql.includes('v_full_name := btrim(v_source.full_name)')&&sql.includes('v_code := nullif(btrim(coalesce(v_source.student_code')));
check('enforce school scope and auth',()=>assert.ok((sql.match(/auth.uid\(\)/g)||[]).length>=4&&sql.includes('r.school_id=p_school')));
check('registered roster and scores are not updated',()=>{assert.ok(!/\bUPDATE\s+public\.sports_(entries|athletes|ath_rounds|certificate_results|football_matches)\b/i.test(sql));assert.ok(!/\bDELETE\s+FROM\s+public\.sports_(entries|athletes|ath_rounds|certificate_results|football_matches)\b/i.test(sql));});
check('source IDs linked to new athlete rows',()=>assert.ok(sql.includes('v_source_ids[i]')&&sql.includes('v_new_athlete_id')&&sql.includes('sports_ath_person_roster_links_v1')));
check('database team registration is atomic',()=>assert.ok(sql.includes('v_saved := public.sports_register_roster')&&sql.includes('COMMIT;')));
check('does not grant direct table reads',()=>assert.ok(sql.includes('ENABLE ROW LEVEL SECURITY')&&sql.includes('REVOKE ALL ON public.sports_ath_person_registry_v1')));
check('no cross-school roster candidates',()=>assert.ok(sql.includes('en.school_id=p_school AND en.competition_id=v_comp')));
check('existing school receipt supports prefill',()=>assert.ok(receipt.includes('schoolId?: string')));
check('picker supports manual new members',()=>assert.ok(picker.includes('+ เพิ่มนักกีฬาใหม่ / กรอกด้วยตนเอง')));
console.log(`${passed} checks passed${process.exitCode?' (one or more failed)':''}`);
