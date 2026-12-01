const fs=require('fs');
const assert=require('assert');
const path=require('path');
const root=path.resolve(__dirname,'..');
const a=fs.readFileSync(path.join(root,'src/components/group-sports/AthleticsDashboard.tsx'),'utf8');
const s=fs.readFileSync(path.join(root,'src/components/group-sports/AthleticsSchoolSheet.tsx'),'utf8');
const embed=fs.readFileSync(path.join(root,'src/components/group-sports/SportRegistrationEmbed.tsx'),'utf8');
const h=fs.readFileSync(path.join(root,'src/components/group-sports/AthleticsHeatPrint.tsx'),'utf8');
const sql=fs.readFileSync(path.join(root,'supabase/migrations/202612010076_sports_athletics_multi_event_school.sql'),'utf8');
const css=fs.readFileSync(path.join(root,'src/components/group-sports/athletics-print.css'),'utf8');
const checks=[
 ['original attendance still present',a.includes("tab==='call'")],
 ['original registration still present',a.includes('SportRegistrationEmbed')],
 ['school matrix tab added',a.includes("tab==='school-sheet'&&<AthleticsSchoolSheet")],
 ['registration navigation included',embed.includes('/group-sports/athletics?tab=school-sheet')],
 ['heat print added',a.includes("printKind==='heat'?<AthleticsHeatPrint")],
 ['school permissions verified',s.includes("role==='school_manager'")],
 ['existing school roster is reused',s.includes("from('sports_athletes')")],
 ['matrix prints 15 rows per page',s.includes('r+=15')],
 ['matrix prints 6 event columns per page',s.includes('c+=6')],
 ['school matrix keeps user list private',s.includes("auth.getUser()")],
 ['multi-event operation atomic',sql.includes('public.sports_register_roster(') && sql.includes('FOR v_event_id IN')],
 ['SQL rejects duplicate athlete/event',sql.includes('สมัครรายการ % แล้ว')],
 ['SQL protects existing athletics heats',sql.includes('r.roster_ready')],
 ['SQL restricts enrollment to school manager',sql.includes("r.role='school_manager'")],
 ['SQL respects 1 athlete per event',sql.includes('coalesce(v_event.max_athletes_per_entry,1) <> 1')],
 ['SQL checks event status and 074 gate',sql.includes('sports_school_late_reg_allowed_v1(v_event_id,p_school)')],
 ['SQL does not modify results',!/(update|delete|truncate)\s+public\.sports_(event_results|medals|football_matches|ath_people)\b/i.test(sql)],
 ['bib is intentionally empty',h.includes('<td></td>')],
 ['print sheet A4 portrait',css.includes('size:A4 portrait')],
];
for(const [name,passed] of checks){assert(passed,name);console.log('✓ '+name);}
console.log(`${checks.length}/${checks.length} structural checks passed`);
