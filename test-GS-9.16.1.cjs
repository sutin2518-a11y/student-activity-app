"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const here=__dirname;
const sql=fs.readFileSync(path.join(here,"GS-9.16.1-01-Admin-Recipient-Reissue.sql"),"utf8");
const ui=fs.readFileSync(path.join(here,"patch-files","SportsAdminFullControl.tsx"),"utf8");
const tests=[
 ["admin-only post-result correction",/public\.sports_stage3_admin\(en\.competition_id\).*TRUE/s.test(sql)],
 ["one transaction for multiple coaches",/public\.sports_admin_correct_coaches_916\(/.test(sql) && /receipt:=public\.sports_admin_correct_recipient_916\(/.test(sql)],
 ["old coach identity rechecked before writes",/old_name IS DISTINCT FROM btrim\(ch->>'old_name'\)/.test(sql)],
 ["requires registration freshness",/en\.updated_at IS DISTINCT FROM p_expected_updated_at/.test(sql)],
 ["old certificate QR revoked",/is_active=false,revoked_at=now_at/.test(sql)],
 ["replacement certificate inserted",/INSERT INTO public\.sports_certificates_issued\(/.test(sql)],
 ["serial stays the same",/UPDATE public\.sports_cert_official_numbers SET certificate_id=new_doc/.test(sql)],
 ["central-number claim moved",/UPDATE public\.sports_cert_number_claims_594l8b c SET owner_id=NEW\.certificate_id/.test(sql)],
 ["audit transfer",/gs_admin_916\.number_transfers/.test(sql)],
 ["closed roster handled by coach-specific RPC",/if\(detail\.gs916_settled\)\{await saveSettledCoachChanges\(\);return;\}/.test(ui)],
 ["red button enabled for settled coach edits",!/reason\.trim\(\)\.length<8\|\|!!detail\.gs916_settled/.test(ui)],
 ["new confirm describes reuse",/เลขทะเบียนเดิม/.test(ui)],
 ["distinct business paths",/sports_admin_update_registration/.test(ui)&&/sports_admin_correct_coaches_916/.test(ui)],
 ["SweetAlert successes and errors",/registrationAlert\.success/.test(ui)&&/registrationAlert\.failure/.test(ui)],
 ["no results/medal table writes",!/\b(?:UPDATE|DELETE FROM|INSERT INTO)\s+public\.sports_(?:medals|matches|match_results|certificate_placements|event_results|ath_people|ath_field_attempts)\b/i.test(sql)],
 ["save expected timestamp",/p_expected_updated_at:detail\.updated_at/.test(ui)],
];
for(const [name,ok] of tests){assert.ok(ok,name);console.log("PASS",name);}
let ts;
try{ts=require("typescript");}catch { ts=null; }
if(ts){
  const out=ts.transpileModule(ui,{fileName:"SportsAdminFullControl.tsx",reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
  assert.equal(out.diagnostics.length,0,"TypeScript syntax error");console.log("PASS TypeScript/JSX transpilation");
}
console.log(`GS9161_STATIC_PASS ${tests.length} checks (not a live Supabase test)`);
