'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const sql=fs.readFileSync(path.join(root,'supabase/migrations/202612010083_sports_ath_individual_reserve.sql'),'utf8');
const ui=fs.readFileSync(path.join(root,'src/components/group-sports/AthleticsDashboard.tsx'),'utf8');
for(const needle of ["sports_ath_primary_v1", "p_roster->1->>'position'='2'", "ON CONFLICT(session_id,entry_id) DO NOTHING", "p_payload->>'competitor_id'", "previous_competitor", "replacement_reason", "p.received_at IS NOT NULL", "p.result_status IS NOT NULL", "r.phase='final'", "sports_ath_certificate_athlete_v1(p_event,en.id,a.id,p_kind)", "sports_ath_session_roster_v1(q.session_id,e.id)", "sports_ath_session_roster_v1(p_session,per.entry_id)", "p.roster IS DISTINCT FROM public.sports_ath_session_roster_v1(p_session,p.entry_id)", "STOP: function differs from supplied baseline", "entry_name=excluded.entry_name", "'main',v_main,'reserve',v_reserve"]) assert.ok(sql.includes(needle),needle);
for(const needle of ['registered_roster','name="competitor_id" type="radio"','replacement_reason','นักกีฬาตัวสำรอง (ไม่นับเป็นผู้แข่งขันเพิ่ม)','sportsConfirm','AthleticsLaneImport','sports_ath_save_field_attempts_v1','registrationCounts.eligible-registrationCounts.assigned']) assert.ok(ui.includes(needle),needle);
assert.ok(sql.trim().endsWith('COMMIT;'));assert.ok(!/\b(?:TRUNCATE|DROP TABLE)\b/i.test(sql));
console.log('PASS: static integration checks for one active individual, reserve substitution, audit, qualification, lane import, field results and certificates. Not a database execution test.');
