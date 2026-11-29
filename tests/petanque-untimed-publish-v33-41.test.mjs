import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
const root=process.cwd();
const sql=readFileSync(join(root,'supabase/migrations/202611290071_petanque_publish_score_without_time.sql'),'utf8');
const pub=readFileSync(join(root,'src/app/group-sports/publish/page.tsx'),'utf8');
const pt=readFileSync(join(root,'src/components/group-sports/PetanqueDashboard.tsx'),'utf8');
const publicView=readFileSync(join(root,'src/components/group-sports/SportsScheduleContent.tsx'),'utf8');
const original=readFileSync(join(root,'supabase/migrations/202611240044_sports_petanque_v33_28.sql'),'utf8');

test('admin-only: guards competition, PT event code and awards before any changes',()=>{
  assert.match(sql,/sports_stage3_admin\(comp\)/);
  assert.match(sql,/ev\.event_code NOT IN \('GS3-PT-15M','GS3-PT-15F','GS3-PT-UM','GS3-PT-UF'\)/);
  assert.match(sql,/sports_award_is_published\(p_event\)/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.sports_petanque_publish_no_time_v33_41\(uuid\) TO authenticated/);
});
test('no requirement for clock times or court numbers and no fabricated scores',()=>{
  assert.match(sql,/SET status=CASE WHEN petanque_bye THEN 'cancelled' ELSE 'published' END/);
  assert.doesNotMatch(sql,/\bSET\s+start_time\s*=/i);
  assert.doesNotMatch(sql,/\bSET\s+score[12]\s*=/i);
  assert.doesNotMatch(sql,/\bSET\s+venue_name\s*=/i);
});
test('validate bracket, expected number of actual games and duplicate match numbers',()=>{
  assert.match(sql,/sports_petanque_expected\(p_event\)/);
  assert.match(sql,/NOT petanque_bye/);
  assert.match(sql,/GROUP BY match_no HAVING count\(\*\)>1/);
  assert.match(sql,/m\.scheduled_date IS NULL/);
});
test('only unplayed/unenforced games are published; original results untouched',()=>{
  assert.match(sql,/status IN \('draft','published'\)/);
  assert.match(sql,/WHERE event_id=p_event AND competition_id=comp AND status='draft'/);
  assert.match(sql,/PERFORM public\.sports_petanque_sync\(p_event\)/);
  assert.match(sql,/RETURN new_count/);
});
test('original official scorer permits published and reviewed real games without checking clock time',()=>{
  assert.match(original,/if m\.status<>'published' or m\.petanque_bye then raise exception/);
  assert.match(original,/if not m\.petanque_reviewed then raise exception/);
  assert.match(original,/a is null or b is null or a=b or a='X' or b='X'/);
  const scoreFn=original.split('create or replace function public.sports_petanque_save(')[1].split('end $$;')[0];
  assert.doesNotMatch(scoreFn,/if\s+m\.start_time\s+is\s+null\s+then/i);
});
test('admin can publish PT from central hub without using time-restricted original publisher',()=>{
  assert.match(pub,/sports_petanque_publish_no_time_v33_41/);
  assert.match(pub,/v\.sport==="PT"&&v\.drafts\.length>0/);
  assert.match(pub,/v\.sport!=="BX"&&v\.sport!=="PT"/);
});
test('specialist PT screen also invokes safe dedicated publisher and keeps result RPC',()=>{
  assert.match(pt,/sports_petanque_publish_no_time_v33_41/);
  assert.match(pt,/sports_petanque_save/);
  assert.match(pt,/real\(m\.team1_name\)&&real\(m\.team2_name\)/);
});
test('public schedule explicitly announces venue and on-site time',()=>{
  assert.match(publicView,/กำหนดเวลาหน้างาน/);
  assert.match(publicView,/สนามเปตองโรงเรียนบ้านแดนเมือง · กำหนดสนามย่อยหน้างาน/);
  assert.match(publicView,/s\.petanque&&s\.status==="published"/);
});

test('existing CHECK requires time for all published matches; migration installs sport-scoped replacement guard',()=>{
  const old=readFileSync(join(root,'supabase/migrations/202611230026_sports_football_four_categories.sql'),'utf8');
  assert.match(old,/status not in \('published','completed'\) or \(scheduled_date is not null and start_time is not null\)/);
  assert.match(sql,/DROP CONSTRAINT %I/);
  assert.match(sql,/sports_football_matches_published_date_v33_41/);
  assert.match(sql,/NEW\.status IN \('published','completed'\) AND NEW\.start_time IS NULL/);
  assert.match(sql,/code !~ '\^GS3-\(TT\|PT\)-'/);
  assert.match(sql,/BEFORE INSERT OR UPDATE OF status,scheduled_date,start_time,event_id,competition_id/);
});
