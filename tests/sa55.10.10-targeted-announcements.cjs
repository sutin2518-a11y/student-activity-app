// SA55.10.10 automated smoke tests; no live Supabase/production writes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const server=fs.readFileSync(path.join(root,'src/app/api/rotc/route.ts'),'utf8');
const ui=fs.readFileSync(path.join(root,'src/app/rotc/page.tsx'),'utf8');
const sql=fs.readFileSync(path.join(root,'sql/SA55/18-sa55110-targeted-activities.sql'),'utf8');
for(const type of ['ALL','COMPANY','PLATOON','SQUAD','INDIVIDUAL']){
 assert(server.includes(`"${type}"`),`${type} server validation missing`);
 assert(ui.includes(`value="${type}"`),`${type} UI choice missing`);
 assert(sql.includes(`'${type}'`),`${type} SQL rule missing`);
}
// Evaluate the actual server audience helper, not a separately rewritten copy.
const tree=ts.createSourceFile('route.ts',server,ts.ScriptTarget.ES2022,true);
const fn=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='allowedActivity');
assert(fn,'server eligibility function not found');
const js=ts.transpileModule(fn.getText(tree),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const allowed=vm.runInNewContext(`${js}\nallowedActivity`);
const student={student_code:'32556',company:'4',platoon:'2',squad:'3'};
const activity={company:'ทุกกองร้อย',audience_type:'ALL'};
assert.equal(allowed(activity,student),true);
assert.equal(allowed({...activity,audience_type:'COMPANY',audience_company:'4'},student),true);
assert.equal(allowed({...activity,audience_type:'COMPANY',audience_company:'2'},student),false);
assert.equal(allowed({...activity,audience_type:'PLATOON',audience_company:'4',audience_platoon:'2'},student),true);
assert.equal(allowed({...activity,audience_type:'PLATOON',audience_company:'4',audience_platoon:'1'},student),false);
assert.equal(allowed({...activity,audience_type:'SQUAD',audience_company:'4',audience_platoon:'2',audience_squad:'3'},student),true);
assert.equal(allowed({...activity,audience_type:'SQUAD',audience_company:'4',audience_platoon:'2',audience_squad:'1'},student),false);
assert.equal(allowed({...activity,audience_type:'INDIVIDUAL',audience_student_codes:['32556']},student),true);
assert.equal(allowed({...activity,audience_type:'INDIVIDUAL',audience_student_codes:['11111']},student),false);
assert.equal(allowed({...activity,audience_type:'ALL',company:'2'},student),false);
assert(server.includes('allowedActivity(a,actor.student)'),'server student visibility missing');
assert(server.includes('actor.role==="student" ||'),'recipient privacy redaction missing');
assert(server.includes('view==="audienceOptions"'),'server teacher-scoped audience options missing');
assert(server.includes('.in("student_code",requestedCodes)'),'server target roster verification missing');
assert(sql.includes('sa_rotc_activity_is_eligible(v_activity,v_student)'),'SQL atomic signup eligibility missing');
assert(sql.includes('FOR UPDATE'),'SQL activity edit must use transaction row lock');
assert(sql.includes("pre_status='PENDING' AND post_status='NOT_SUBMITTED'"),'Reviewed student history must stay immutable');
assert(sql.includes('sa_rotc_activity_change_audit'),'Announcement edit audit missing');
assert(sql.includes('REVOKE ALL ON FUNCTION public.sa_rotc_signup'),'Signup should not be callable directly');
assert(ui.includes('เลือกรายชื่อนักเรียนเป็นรายคน'),'Recipient selection UI missing');
console.log('SA55.10.10: 10 eligibility cases and targeting/security source checks passed.');
