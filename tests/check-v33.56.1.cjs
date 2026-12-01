const fs=require('node:fs');
const assert=require('node:assert/strict');
const ts=require('typescript');
const sqlNew=fs.readFileSync('supabase/migrations/202612010075_sports_school_append_roster.sql','utf8');
const sqlOld=fs.readFileSync('supabase/migrations/202612010074_sports_school_late_registration.sql','utf8');
assert(sqlOld.includes('sports_school_late_reg_allowed_v1'));
assert(sqlOld.includes('BEGIN;')&&sqlOld.includes('COMMIT;'));
assert(sqlNew.includes('sports_school_append_roster_v1'));
assert(sqlNew.includes("r.role='school_manager'"));
assert(sqlNew.includes('FOR UPDATE'));
assert(sqlNew.includes('v_new+v_count>v_max'));
assert(sqlNew.includes('sports_school_roster_addition_audit_v1'));
assert(!/\b(?:delete|update)\s+(?:from\s+)?public\.sports_(?:athletes|entries|football_matches|certificate_results|football_player_details)\b/i.test(sqlNew),'must be insert-only for existing registration data');
const files=['SchoolLateRosterAppend','GroupSportsDashboard','FootballDashboard','FutsalDashboard','BasketballDashboard','VolleyballRegistration','TakrawRegistration','TableTennisRegistration'];
for(const n of files){
 const f=`src/components/group-sports/${n}.tsx`,code=fs.readFileSync(f,'utf8');
 const source=ts.createSourceFile(f,code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(source.parseDiagnostics.length,0,n+': '+source.parseDiagnostics.map(d=>d.messageText).join(','));
 if(n!=='SchoolLateRosterAppend') assert(code.includes('SchoolLateRosterAppend'),n);
}
const c=fs.readFileSync('src/components/group-sports/SchoolLateRosterAppend.tsx','utf8');
assert(c.includes('sports_school_append_roster_v1'));
assert(!c.includes('sports_school_edit_team_v1'));
assert(!c.includes('delete('));
console.log('v33.56.1 static checks passed: 8 TSX, append-only SQL, original SQL 074 present.');
