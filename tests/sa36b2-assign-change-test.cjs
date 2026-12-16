const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function read(f){return fs.readFileSync(path.join(root,f),'utf8');}
function compile(f){const r=ts.transpileModule(read(f),{fileName:f,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,f);return r.outputText;}
const mod={exports:{}};new Function('require','module','exports',compile('src/lib/sa-uniform-students.ts'))(require,mod,mod.exports);const {reconcileStudents,operationChoices}=mod.exports;
const m=(id,grade='ม.1')=>({id,student_id_card:String(30000+id),full_name:`test${id}`,grade_level:grade,classroom:'1',no:id,is_active:true});
const r=(id,mid,activity='ลูกเสือ',grade='ม.1',extra={})=>({id,student_id_card:String(30000+mid),activity_name:activity,grade_level:grade,classroom:'1',level_1:'กลุ่ม 1',level_2:'กอง 1',level_3:'หมู่ 1',...extra});
const {students,units}=reconcileStudents([m(1),m(2),m(3),m(4),m(5),m(6),m(7,'ม.2'),m(8),m(9)],[r('a',1),r('b',2,'เนตรนารี'),r('c',4),r('d',4,'ยุวกาชาด'),r('e',5,'ลูกเสือ','ม.1',{evaluation_result:'ผ'}),r('f',6,'ลูกเสือ','ม.1',{attendance:{'2026-06-01':'มา'}}),r('g',7,'ลูกเสือ','ม.2'),r('h',8,'ลูกเสือ','ม.1',{total_present:2}),r('i',9,'ลูกเสือ','ม.1',{level_3:'หมู่ 2'})]);
const by=id=>students.find(s=>s.id===String(id));
assert.equal(by(3).status,'MISSING');assert.equal(by(4).status,'MULTIPLE');assert.equal(by(4).scopes.length,2);
assert.equal(operationChoices('assign',[by(3)],units).length,3);
assert.equal(operationChoices('assign',[by(1)],units).length,0);
assert.equal(operationChoices('assign',[by(3),by(7)],units).length,0);
assert.equal(operationChoices('change',[by(1)],units).length,1);
assert.equal(operationChoices('change',[by(1)],units)[0].activity,'เนตรนารี');
for(const id of [3,4,5,6,8])assert.equal(operationChoices('change',[by(id)],units).length,0);
assert.equal(operationChoices('move',[by(1)],units).length,1);
assert.equal(operationChoices('move',[by(3)],units).length,0);
for(const f of ['src/app/admin/uniform/UniformStudentRegistry.tsx','src/app/admin/uniform/UniformRegistryClient.tsx','src/app/api/admin/uniform/students/route.ts'])compile(f);
const sql=read('sql act/SA-36B.2-assign-change-apply.sql'),test=read('sql act/SA-36B.2-assign-change-rollback-test.sql');
assert.match(sql,/LOCK TABLE public\.attendance_records IN SHARE MODE/);assert.match(sql,/SA36B2_HISTORY/);assert.match(sql,/SA36B2_STALE/);assert.match(sql,/SA36B2_AMBIGUOUS/);assert.match(sql,/INSERT INTO public\.uniform_activities/);assert.match(sql,/UPDATE public\.uniform_activities u SET activity_name=a,level_1=l1,level_2=l2,level_3=l3/);assert.doesNotMatch(sql,/DELETE FROM|UPDATE public\.attendance_records|INSERT INTO public\.attendance_records|UPDATE public\.student_database/);assert.match(sql,/REVOKE ALL ON FUNCTION.*FROM PUBLIC,anon,authenticated/);assert.match(sql,/GRANT EXECUTE .* TO service_role/);assert.match(test,/PASS_ASSIGN_CHANGE_ROLLED_BACK/);assert.match(test,/SA36B2_TEST_SENTINEL/);assert.match(test,/ROLLBACK;\s*$/);assert.match(sql,/COMMIT;\s*$/);
console.log('PASS_SA36B2_ASSIGN_CHANGE_MOCK');
