'use strict';
const fs=require('fs'),crypto=require('crypto');
const p='src/components/group-sports/SportsAdminFullControl.tsx';
const text=fs.readFileSync(p,'utf8');
const expected='755a6505c6b9d66cc23f4390458e47fe8271ae579bc678e9f8624d029a071a08';
const hash=crypto.createHash('sha256').update(text).digest('hex');
const checks=[
 ['source checksum',hash===expected],
 ['admin auth retained',text.includes('sports_stage3_admin')],
 ['existing safe coach correction retained',text.includes('sports_admin_correct_coaches_916')],
 ['correction mapping manual',text.includes('— เลือกครูจากใบสมัครล่าสุด —')],
 ['snapshot read RPC',text.includes('sports_admin_coach_cert_status_9162')],
 ['atomic reissue RPC',text.includes('sports_admin_reconcile_coach_certs_9162')],
 ['updated_at concurrency guard',text.includes('p_expected_updated_at:result.updated_at')],
 ['explicit confirmation',text.includes('เลขทะเบียนของแต่ละฉบับคงเดิม')],
 ['read only before user click',text.includes("onClick={()=>void load()}" )],
 ['new QR with same official number',text.includes('ยกเลิก QR เก่า')],
 ['existing athlete edit preserved',text.includes('sports_admin_correct_recipient_916')],
 ['no direct client certificate table write',!text.includes('supabase.from("sports_certificates_issued").update(')],
];
for(const [label,pass] of checks)console.log(pass?'PASS':'FAIL',label);
if(checks.some(x=>!x[1]))process.exitCode=1;
else console.log(`GS9162_TEST_OK ${checks.length} static checks passed. Requires live end-to-end test.`);
