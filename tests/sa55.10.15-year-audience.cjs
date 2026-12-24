const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=process.cwd();
const api=fs.readFileSync(path.join(root,'src/app/api/rotc/route.ts'),'utf8');
const ui=fs.readFileSync(path.join(root,'src/app/rotc/page.tsx'),'utf8');
const sql=fs.readFileSync(path.join(root,'sql/SA55/25-sa551015-year-audience.sql'),'utf8');
const match=/function allowedActivity\(a:any,student:any\):boolean \{([\s\S]*?)\n\}/.exec(api);
assert.ok(match,'Missing API audience guard');
const allowedActivity=new Function('a','student',match[1]);
const make=(company,training_year,student_code='12345')=>({company,training_year,student_code,platoon:'1',squad:'1'});
const year=(training_year,company='ทุกกองร้อย')=>({audience_type:'YEAR',audience_year:training_year,
  audience_company:company==='ทุกกองร้อย'?null:company,company});
// Year 1 across all companies: boys company 1 AND women company 4; excludes company 4 year 2/3.
assert.equal(allowedActivity(year(1),make('1',1)),true);
assert.equal(allowedActivity(year(1),make('4',1)),true);
assert.equal(allowedActivity(year(1),make('4',2)),false);
assert.equal(allowedActivity(year(1),make('4',3)),false);
assert.equal(allowedActivity(year(1),make('2',2)),false);
// Company 4 + year 1: female year1 only.
assert.equal(allowedActivity(year(1,'4'),make('4',1)),true);
assert.equal(allowedActivity(year(1,'4'),make('1',1)),false);
assert.equal(allowedActivity(year(1,'4'),make('4',2)),false);
// Year 2 across all companies (company 2 and company 4), with older modes unaffected.
assert.equal(allowedActivity(year(2),make('2',2)),true);
assert.equal(allowedActivity(year(2),make('4',2)),true);
assert.equal(allowedActivity({audience_type:'ALL',company:'ทุกกองร้อย'},make('4',3)),true);
assert.equal(allowedActivity({audience_type:'COMPANY',company:'4',audience_company:'4'},make('4',3)),true);
assert.equal(allowedActivity({audience_type:'COMPANY',company:'4',audience_company:'4'},make('1',1)),false);
// Missing/incorrect grade must never be treated as eligible for a year-filtered announcement.
assert.equal(allowedActivity(year(1),make('4',null)),false);
assert.equal(allowedActivity(year(1),make('4',0)),false);
// Guards on save; supplier SQL checks same year for atomic signup.
for(const pattern of ['const targetYear=audience===\"YEAR\"','eq(\"training_year\",targetYear)','requireTeacher(actor,targetCompany)','audience_year:targetYear'])
  assert.ok(api.includes(pattern),'Missing server save guard: '+pattern);
for(const pattern of ["WHEN 'YEAR' THEN p_student.training_year=p_activity.audience_year", "v_new.audience_type='YEAR'", "v.pre_status<>'REJECTED'", "audience_year=v_new.audience_year"])
  assert.ok(sql.includes(pattern),'Missing SQL guard: '+pattern);
for(const pattern of ['<option value="YEAR">','ชั้นปี นศท. ที่รับประกาศ','รวมกองร้อย 4'])
  assert.ok(ui.includes(pattern),'Missing UI field: '+pattern);
console.log('SA55.10.15 year audience: 15 eligibility cases and API/SQL/UI consistency checks PASSED');
