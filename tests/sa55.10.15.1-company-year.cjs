// SA55.10.15.1: school-specific ROTC company/year audience rules
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=process.cwd();
const api=fs.readFileSync(path.join(root,'src/app/api/rotc/route.ts'),'utf8');
const ui=fs.readFileSync(path.join(root,'src/app/rotc/page.tsx'),'utf8');
const sql=fs.readFileSync(path.join(root,'sql/SA55/25-sa551015-year-audience.sql'),'utf8');
const body=/function allowedActivity\(a:any,student:any\):boolean \{([\s\S]*?)\n\}/.exec(api);
assert.ok(body,'Cannot find eligibility function in API');
const eligible=new Function('a','student',body[1]);
const announcement=(year,company='ทุกกองร้อย')=>({audience_type:'YEAR',audience_year:year,
  company,audience_company:company==='ทุกกองร้อย'?null:company});
const student=(year,company)=>({training_year:year,company,student_code:'12345',platoon:'1',squad:'1'});
let checks=0;
for(const year of [1,2,3]){
  for(const company of ['1','2','3','4']){
    const expected=company===String(year)||company==='4';
    assert.equal(eligible(announcement(year),student(year,company)),expected,
      `All-years advertisement: year ${year} should ${expected?'include':'exclude'} company ${company}`);checks++;
    assert.equal(eligible(announcement(year,company),student(year,company)),expected,
      `Company-targeted advertisement: year ${year}, company ${company}`);checks++;
    assert.equal(eligible(announcement(year),student(year===1?2:1,company)),false,
      `Wrong training year must not be eligible even in company 4`);checks++;
  }
}
for(const year of [1,2,3]){
  assert.equal(eligible(announcement(year),student(null,'4')),false);checks++;
  assert.equal(eligible(announcement(year),student(0,'4')),false);checks++;
}
assert.equal(eligible({audience_type:'ALL',company:'ทุกกองร้อย'},student(3,'4')),true);checks++;
assert.equal(eligible({audience_type:'COMPANY',company:'4',audience_company:'4'},student(2,'4')),true);checks++;
for(const token of [
  '[String(a.audience_year),"4"].includes(String(student.company))',
  '![String(targetYear),"4"].includes(targetCompany)',
  'else q=q.in("company",[String(targetYear),"4"])',
])assert.ok(api.includes(token),`Missing server guard: ${token}`);
for(const token of [
  '[String(nextYear),"4"]','[String(editingActivity.audience_year),"4"]',
  'กองร้อย 1=ชายปี 1, 2=ชายปี 2, 3=ชายปี 3, 4=หญิงคละปี 1–3',
  'boot.company===String(y)',
])assert.ok(ui.includes(token),`Missing UI restriction: ${token}`);
for(const token of [
  "p_student.company IN (p_activity.audience_year::text,'4')",
  "v_new.company NOT IN (v_new.audience_year::text,'4')",
  "v.pre_status<>'REJECTED'",
])assert.ok(sql.includes(token),`Missing SQL restriction: ${token}`);
console.log(`SA55.10.15.1 company/year mapping: ${checks} eligibility cases + UI/API/SQL guards PASSED`);
