// Run from project root: node tests/check-v33.57.4.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = path.join(process.cwd(), 'src/components/group-sports');
const dashboard = fs.readFileSync(path.join(base, 'AthleticsDashboard.tsx'), 'utf8');
const embed = fs.readFileSync(path.join(base, 'SportRegistrationEmbed.tsx'), 'utf8');
const sheet = fs.readFileSync(path.join(base, 'AthleticsSchoolSheet.tsx'), 'utf8');
const checks = [
  ['No duplicate top-level school-sheet menu', () => assert.ok(!dashboard.includes("['school-sheet','ลงหลายรายการ / ใบแยกประเภท']"))],
  ['Single top-level athletics registration menu retained', () => assert.ok(dashboard.includes("['registration','ลงทะเบียนนักกีฬา']"))],
  ['Legacy school-sheet URL enters nested panel', () => assert.ok(dashboard.includes("setRegistrationView(requested==='school-sheet'?'multi':'single')"))],
  ['Both screens use one registration tab', () => assert.ok(dashboard.includes("tab==='registration'&& (registrationView==='single'"))],
  ['Nested button changes React state', () => assert.ok(dashboard.includes("onOpenAthleticsSheet={()=>setRegistrationView('multi')}"))],
  ['Returning from sheet changes React state', () => assert.ok(dashboard.includes("onOpenStandardRegistration={()=>setRegistrationView('single')}"))],
  ['Registration banner button uses callback', () => assert.ok(embed.includes('onClick={onOpenAthleticsSheet}'))],
  ['Sheet has return button', () => assert.ok(sheet.includes('← กลับลงทะเบียนนักกีฬา (รายการเดียว / วิ่งผลัด)'))],
  ['Relay form button returns to registration', () => assert.ok(sheet.includes('onClick={onOpenStandardRegistration}'))],
  ['Registration iframe retained', () => assert.ok(embed.includes('<iframe'))],
  ['School sheet form and print retained', () => {assert.ok(sheet.includes('onSubmit={submit}'));assert.ok(sheet.includes('printPages.map(page=>'));}],
];
checks.forEach(([name,fn])=>{fn();console.log('PASS',name)});
console.log(`Passed ${checks.length}/${checks.length} checks`);
