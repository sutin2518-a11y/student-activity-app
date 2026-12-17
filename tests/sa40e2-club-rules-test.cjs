const fs=require('node:fs'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const proposals=JSON.parse(read('src/app/api/admin/club-rules/review-data.json'));
assert.equal(proposals.length,119);assert.equal(new Set(proposals.map(p=>p.order_no)).size,119);assert.equal(proposals.filter(p=>p.status==='EXACT_REVIEW').length,44);
const api=read('src/app/api/admin/club-rules/route.ts'),sql=read('sql act/SA-40E2-club-rules.sql'),ui=read('src/app/admin/clubs/ClubAdmissionRules.tsx'),registry=read('src/app/admin/clubs/ClubRegistryClient.tsx');
assert.match(api,/profile\.data\?\.role!=="admin"/);assert.match(api,/p_open:false/);assert.match(sql,/FOR UPDATE/);assert.match(sql,/IS DISTINCT FROM p_revision/);assert.match(sql,/IF p_open THEN RAISE EXCEPTION/);assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/FROM PUBLIC,anon,authenticated/);assert.match(sql,/INSERT INTO public.sa40e2_club_rules_audit/);assert.doesNotMatch(sql,/INSERT INTO public\.club_activities|UPDATE public\.club_activities|DELETE FROM public\.club_activities/);assert.match(ui,/p\.title===club\?\.title/);assert.match(ui,/SearchableSelect/);assert.match(registry,/tab === "rules" && <ClubAdmissionRules/);
console.log('PASS_SA40E2_CLUB_RULES_STATIC');
