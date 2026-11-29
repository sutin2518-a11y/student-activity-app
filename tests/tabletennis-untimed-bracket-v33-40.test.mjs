import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = process.cwd();
const sql = readFileSync(join(root, 'supabase/migrations/202611290070_tabletennis_publish_without_time.sql'), 'utf8');
const tt = readFileSync(join(root, 'src/components/group-sports/TableTennisDashboard.tsx'), 'utf8');
const publish = readFileSync(join(root, 'src/app/group-sports/publish/page.tsx'), 'utf8');
const schedule = readFileSync(join(root, 'src/components/group-sports/SportsScheduleContent.tsx'), 'utf8');

test('publish only table-tennis fixture rows in draft, preserve completed scores', () => {
  assert.match(sql, /ev\.event_code\s*!~\s*'\^GS3-TT-'/);
  assert.match(sql, /SET status='published'/);
  assert.match(sql, /WHERE competition_id=comp AND event_id=p_event AND status='draft'/);
  assert.doesNotMatch(sql, /SET\s+score[12]\s*=/);
  assert.match(sql, /sports_award_is_published\(p_event\)/);
});
test('time/end/table/best-of can be blank without inventing a scheduled time', () => {
  assert.match(sql, /st:=NULLIF\(p_data->>'time',''\)::time/);
  assert.match(sql, /et:=NULLIF\(p_data->>'end',''\)::time/);
  assert.match(sql, /\(st IS NULL\)<>\(et IS NULL\)/);
  assert.match(sql, /tt_reviewed=\(wants_review AND st IS NOT NULL AND et IS NOT NULL/);
});
test('administration and optimistic locking are verified at the database', () => {
  assert.match(sql, /sports_stage3_admin\(comp\)/);
  assert.match(sql, /m\.updated_at IS DISTINCT FROM p_expected/);
  assert.match(sql, /m\.status NOT IN \('draft','published'\)/);
});
test('central publish has the dedicated TT action, leaving other sports unchanged', () => {
  assert.match(publish, /v\.sport==="TT"&&v\.drafts\.length>0/);
  assert.match(publish, /sports_tt_publish_bracket_v33_40/);
  assert.match(publish, /ประกาศสายปิงปอง/);
});
test('TT frontend separates fixture announcements, schedule changes and scoring', () => {
  assert.match(tt, /sports_tt_publish_bracket_v33_40/);
  assert.match(tt, /sports_tt_update_schedule_v33_40/);
  assert.match(tt, /setEditMode\(mode\)/);
  assert.match(tt, /m\.tt_reviewed&&!!m\.start_time&&!!m\.tt_end_time&&!!m\.tt_best_of/);
});
test('public program gives an explicit waiting label for published TT brackets', () => {
  assert.match(schedule, /s\.tabletennis&&s\.status==="published"/);
  assert.match(schedule, /ประกาศสาย · รอกำหนดเวลา/);
});
