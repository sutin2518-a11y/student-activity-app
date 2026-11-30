import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeMatchScope } from '../src/lib/group-sports/match-scope-summary.ts';
const d='2026-12-01';
const base={id:'a',dayKey:d,status:'scheduled',teamA:'โรงเรียน ก',teamB:'โรงเรียน ข',hasOfficialResult:false};
const m=(overrides={})=>({...base,...overrides});
const count=(rows,day='all')=>summarizeMatchScope(rows,day);
test('all includes dated and undated fixtures; selected date does not',()=>{
  const rows=[m(),m({id:'b',dayKey:'',status:'scheduled'}),m({id:'c',dayKey:'2026-12-02',status:'completed',hasOfficialResult:true})];
  assert.deepEqual(count(rows),{total:3,finished:1,reported:1,remaining:2});
  assert.deepEqual(count(rows,d),{total:1,finished:0,reported:0,remaining:1});
});
test('completed without score counts finished but not reported',()=>assert.deepEqual(count([m({status:'completed'})]),{total:1,finished:1,reported:0,remaining:0}));
test('completed with official result is both finished and reported',()=>assert.deepEqual(count([m({status:'completed',hasOfficialResult:true})]),{total:1,finished:1,reported:1,remaining:0}));
test('passing scheduled time cannot mark fixture as finished',()=>assert.deepEqual(count([m({status:'awaiting_result'})]),{total:1,finished:0,reported:0,remaining:1}));
test('live state cannot count as completed',()=>assert.deepEqual(count([m({status:'live',hasOfficialResult:true})]),{total:1,finished:0,reported:0,remaining:1}));
test('duplicate ID counted once',()=>assert.deepEqual(count([m(),m({status:'completed',hasOfficialResult:true})]),{total:1,finished:0,reported:0,remaining:1}));
test('BYE and walkovers excluded',()=>assert.deepEqual(count([m({teamA:'BYE'}),m({id:'b',teamB:'ชนะบาย'})]),{total:0,finished:0,reported:0,remaining:0}));
test('a real team with BYE annotation still plays next round',()=>assert.deepEqual(count([m({teamB:'โรงเรียนเชียงคำวิทยาคม (ชนะบาย)'})]),{total:1,finished:0,reported:0,remaining:1}));
test('athletics check-in and session excluded',()=>assert.deepEqual(count([m({isSession:true}),m({id:'b',isAthletics:true})]),{total:0,finished:0,reported:0,remaining:0}));
test('draft, cancelled, postponed excluded',()=>assert.deepEqual(count([m({status:'draft'}),m({id:'b',status:'cancelled'}),m({id:'c',status:'postponed'})]),{total:0,finished:0,reported:0,remaining:0}));
test('unresolved slot counts pending matchup, not automatically finished',()=>assert.deepEqual(count([m({teamA:'ผู้ชนะคู่ที่ 2'})]),{total:1,finished:0,reported:0,remaining:1}));
test('empty date has no fixtures unless scope all',()=>{
 assert.deepEqual(count([m({dayKey:''})],d),{total:0,finished:0,reported:0,remaining:0});
 assert.deepEqual(count([m({dayKey:''})],"all"),{total:1,finished:0,reported:0,remaining:1});
});
