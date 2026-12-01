const fs=require('fs');
const path=require('path');
const cp=require('child_process');
const ts=require(require.resolve('typescript',{paths:[process.cwd(),cp.execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim()]}));
const base=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(base,'src/components/group-sports/AthleticsDashboard.tsx'),'utf8');
const sql=fs.readFileSync(path.join(base,'supabase/migrations/202612010080_sports_ath_auto_checkin_from_registration.sql'),'utf8');
const parsed=ts.createSourceFile('AthleticsDashboard.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const tests=[
 ['TypeScript JSX parser',parsed.parseDiagnostics.length===0],
 ['manual prepare button removed',!source.includes('จัดรายชื่อจากทะเบียน')],
 ['automatic reconciliation on call/field/print',source.includes("['call','field','print'].includes(tab)")],
 ['roster sync RPC used',source.includes("sports_ath_sync_registered_v1")],
 ['independent counters RPC',source.includes("sports_ath_registered_counts_v1")],
 ['three statuses shown', ['สมัครแล้ว','จัดเข้ารอบแล้ว','รายงานตัวแล้ว'].every(x=>source.includes(x))],
 ['manual additional sync offered',source.includes('ซิงก์รายชื่อเพิ่มเติม')],
 ['server only refreshes unchecked waiting roster',sql.includes("IF rr.state='waiting' THEN")&&sql.includes("p.attendance='pending' AND p.checked_at IS NULL")],
 ['server ignores closed/finished rounds',sql.includes("rr.state IN ('closed','finished')")],
 ['server includes submitted and approved',sql.includes("e.status IN ('approved','submitted')")],
 ['server protects final qualifier flow',sql.includes("q.phase='qualifying' AND q.state='finished'")],
 ['server checks call or field permission',sql.includes("sports_ath_access(rr.event_id,'call') OR public.sports_ath_access(rr.event_id,'field')")],
 ['server uses immutable unique key',sql.includes('ON CONFLICT(session_id,entry_id) DO NOTHING')],
  ["server does not touch match result tables",!/(UPDATE|DELETE\s+FROM)\s+public\.(sports_match_results|sports_event_results|sports_certificate_placements)/i.test(sql)],
 ['transaction and guards',sql.includes('BEGIN;')&&sql.includes('COMMIT;')&&sql.includes('STOP:')],
];
let bad=0;
for(const [name,okay] of tests){console.log(`${okay?'PASS':'FAIL'} ${name}`);if(!okay)bad++;}
if(bad)process.exit(1);
console.log(`PASS ${tests.length}/${tests.length} static checks — database execution not tested`);
