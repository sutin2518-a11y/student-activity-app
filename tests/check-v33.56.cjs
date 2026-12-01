const fs=require('fs');
const assert=require('assert');
const p='supabase/migrations/202612010074_sports_school_late_registration.sql';
const s=fs.readFileSync(p,'utf8');
const manifest=JSON.parse(s.match(/\$manifest\$([\s\S]*?)\$manifest\$::jsonb/)[1]);
assert.strictEqual(manifest.length,9);
assert.strictEqual(manifest.reduce((n,s)=>n+s.replacements.length,0),16);
assert(s.includes('sports_school_late_reg_allowed_v1'));
assert(s.includes('school_manager'));
assert(s.includes('BEGIN;')&&s.includes('COMMIT;'));
for(const r of manifest){ assert(r.replacements.length); for(const rep of r.replacements){assert(rep.new.includes('sports_school_late_reg_allowed_v1'));assert(rep.count>0)}}
for(const name of ['GroupSportsDashboard','FootballDashboard','BasketballDashboard','FutsalDashboard','VolleyballRegistration','TakrawRegistration','TableTennisRegistration']){
 const t=fs.readFileSync('src/components/group-sports/'+name+'.tsx','utf8');
 assert(t.includes('scheduled')&&t.includes('closed'),name);
}
console.log('v33.56 checks passed: 9 RPCs / 16 guard rules, 7 TSX files.');
