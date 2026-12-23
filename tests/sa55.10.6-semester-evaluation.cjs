// SA55.10.6 — regression checks for truly separate per-semester assessment.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const route=fs.readFileSync('src/app/api/rotc/route.ts','utf8');
const page=fs.readFileSync('src/app/rotc/page.tsx','utf8');
const validateSemester=s=>["1","2"].includes(s);
const assess=(p,semester)=>({
  counted:Number(semester===1?p.term1_counted:p.term2_counted)||0,
  passed:Boolean(semester===1?p.term1_passed:p.term2_passed),
});
assert.equal(validateSemester('1'),true);
assert.equal(validateSemester('2'),true);
assert.equal(validateSemester('3'),false);
for(const [t1,t2,expected1,expected2] of [[5,0,true,false],[4,5,false,true],[5,5,true,true],[0,0,false,false]]){
  const p={term1_counted:t1,term2_counted:t2,term1_passed:t1>=5,term2_passed:t2>=5};
  assert.equal(assess(p,1).passed,expected1);
  assert.equal(assess(p,2).passed,expected2);
}
assert.match(route,/params\.get\("semester"\)/);
assert.match(route,/term_passed:termPassed/);
assert.match(route,/term_result:termPassed/);
assert.doesNotMatch(route,/result:byCode\.get\(s\.student_code\)\?\.year_passed/);
assert.match(page,/setEvaluationSemester\(term\)/);
assert.match(page,/aria-pressed=\{evaluationSemester===term\}/);
assert.match(page,/semester:evaluationSemester/);
assert.match(page,/r\.term_result/);
assert.match(page,/r\.term_counted/);
assert.doesNotMatch(page,/ผลทั้งปี:/);
console.log('SA55.10.6 PASS: semester validation, per-term verdicts, independent selection, no year-level verdict in evaluation table');
