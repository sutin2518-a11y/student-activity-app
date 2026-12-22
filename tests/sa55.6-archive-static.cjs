const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
let ts;
try { ts = require('typescript'); } catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript'); }
const base = path.resolve(__dirname, '..');
const ui = fs.readFileSync(path.join(base,'src/app/rotc/page.tsx'),'utf8');
const api = fs.readFileSync(path.join(base,'src/app/api/rotc/route.ts'),'utf8');
const sql = fs.readFileSync(path.join(base,'sql/SA55/07-archive-announcements.sql'),'utf8');
for(const [name,source,kind] of [['UI',ui,ts.ScriptKind.TSX],['API',api,ts.ScriptKind.TS]]){
  const parsed=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,kind);
  assert.equal(parsed.parseDiagnostics.length,0,`${name}: ${parsed.parseDiagnostics.map(d=>d.messageText)}`);
  console.log(`${name}: TypeScript syntax OK`);
}
assert.match(api,/\.order\("created_at",\{ascending:false\}\)\.order\("activity_date",\{ascending:false\}\)/);
assert.match(api,/action==="setActivityArchived"/);
const start = api.indexOf('if(action==="setActivityArchived")');
const end = api.indexOf('if(action==="deleteActivity")');
const archiver = api.slice(start,end);
assert.ok(start>=0 && end>start);
assert.match(archiver,/requireTeacher\(actor,prev\.company\)/);
assert.match(archiver,/prev\.created_by!==actor\.email/);
assert.match(archiver,/prev\.status!=="CLOSED"/);
assert.match(archiver,/archived_at:body\.archived\?new Date\(\)\.toISOString\(\):null/);
assert.doesNotMatch(archiver,/\.delete\(/);
assert.match(api,/\.is\("archived_at",null\)/);
assert.match(ui,/setShowActivityHistory/);
assert.match(ui,/ดูทุกกิจกรรม \/ ประวัติ/);
assert.match(ui,/ซ่อนจากรายการหลัก/);
assert.match(ui,/แสดงอีกครั้ง/);
assert.match(ui,/!act\.archived_at/);
assert.match(sql,/add column if not exists archived_at timestamptz/);
// One batch import uses transaction-time now() for every created_at; date is the deterministic secondary sort.
const simulated = [
  {title:'กิจกรรมเก่า',created_at:'2026-12-22T03:00:00Z',activity_date:'2026-01-01',archived_at:'2026-12-23T00:00:00Z'},
  {title:'กิจกรรมใหม่',created_at:'2026-12-22T03:00:00Z',activity_date:'2026-09-01',archived_at:null},
  {title:'กิจกรรมใหม่ล่าสุด',created_at:'2026-12-23T03:00:00Z',activity_date:'2026-08-01',archived_at:null},
];
const sorted=[...simulated].sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.activity_date.localeCompare(a.activity_date));
assert.deepEqual(sorted.map(r=>r.title),['กิจกรรมใหม่ล่าสุด','กิจกรรมใหม่','กิจกรรมเก่า']);
assert.equal(sorted.filter(r=>!r.archived_at).length,2);
assert.equal(sorted.length,3);
console.log('SA55.6 static and ordering/archive behavior checks PASS');
