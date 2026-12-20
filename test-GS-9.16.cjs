'use strict';
// Structural tests only. Real DB behavior must be verified with an authorized account.
const fs=require('node:fs');const assert=require('node:assert/strict');const path=require('node:path');
const f=fs.readFileSync(path.join(__dirname,'patch-files','SportsAdminFullControl.tsx'),'utf8');
const sql=fs.readFileSync(path.join(__dirname,'GS-9.16-01-Admin-Recipient-Reissue.sql'),'utf8');
const checks=[
 ['admin-only RPC',/public\.sports_stage3_admin\(en\.competition_id\).*TRUE/s.test(sql)],
 ['supports athlete/coach',/p_type NOT IN \('athlete','coach'\)/.test(sql)],
 ['uses actual existing athlete row',/UPDATE public\.sports_athletes SET full_name=new_name/.test(sql)],
 ['cancels old QR',/revoked_at=now_at,revoked_by=auth\.uid\(\)/.test(sql)],
 ['new certificate identity',/RETURNING id INTO new_doc/.test(sql)],
 ['number reuse',/UPDATE public\.sports_cert_official_numbers SET certificate_id=new_doc/.test(sql)],
 ['central claim reassignment',/UPDATE public\.sports_cert_number_claims_594l8b c SET owner_id=NEW\.certificate_id/.test(sql)],
 ['prior/next certificates linked',/replaced_by=new_doc,replacement_reason=reason/.test(sql)],
 ['transfer audit',/gs_admin_916\.number_transfers/.test(sql)],
 ['admin confirmation',/await sportsConfirm\(msg\)/.test(f)],
 ['SweetAlert result',/registrationAlert\.success/.test(f)],
 ['legacy full replacement blocked for settled events',/reason\.trim\(\)\.length<8\|\|!!detail\.gs916_settled/.test(f)],
 ['no scores/placements writes',!/\b(?:UPDATE|DELETE FROM|INSERT INTO)\s+public\.sports_(?:medals|matches|match_results|certificate_placements|event_results|ath_people|ath_field_attempts)\b/i.test(sql)],
 ];
for(const [name,ok] of checks) {assert.ok(ok,name);console.log('PASS',name);}
console.log(`GS916_TEST_PASS ${checks.length} static checks — no live database tests`);
