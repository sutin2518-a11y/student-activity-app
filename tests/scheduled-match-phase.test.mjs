import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveScheduledMatchPhase as phase, estimatedScheduleMinutes as duration } from '../src/lib/group-sports/scheduled-match-phase.ts';

const start = Date.parse('2026-11-30T09:30:00+07:00');
const base = {status:'scheduled',startMs:start,nowMs:start,sportName:'ฟุตบอล รุ่น 13 ปี ชาย',teamA:'เชียงคำวิทยาคม',teamB:'พะเยาพิทยาคม'};
const current = (args={})=>phase({...base,...args});

test('before scheduled Bangkok kickoff -> upcoming',()=>assert.equal(current({nowMs:start-1000}),'upcoming'));
test('at scheduled kickoff -> display-time window only',()=>assert.equal(current(), 'time_window'));
test('inside estimated duration -> time window',()=>assert.equal(current({nowMs:start+70*60000}),'time_window'));
test('after estimated duration -> awaiting report, never completed',()=>assert.equal(current({nowMs:start+80*60000}),'awaiting_result'));
test('the next day -> awaiting report, not ongoing indefinitely',()=>assert.equal(current({nowMs:start+24*60*60000}),'awaiting_result'));
test('official completed wins even before kickoff',()=>assert.equal(current({status:'completed',nowMs:start-60000}),'finished'));
test('explicit awaiting result wins',()=>assert.equal(current({status:'awaiting_result'}),'awaiting_result'));
test('cancelled and postponed fixtures never counted',()=>{assert.equal(current({status:'cancelled'}),'excluded');assert.equal(current({status:'postponed'}),'excluded');});
test('untimed table tennis/petanque excluded from time-derived active',()=>{assert.equal(current({sportName:'เทเบิลเทนนิส',startMs:NaN}),'upcoming');assert.equal(current({sportName:'เปตอง',startMs:NaN}),'upcoming')});
test('unknown bracket opponents and bye are not counted active',()=>{assert.equal(current({teamA:'ผู้ชนะคู่ที่ 1'}),'upcoming');assert.equal(current({teamB:'ชนะบาย BYE'}),'upcoming')});
test('athletics check-in session not a running match',()=>assert.equal(current({isSession:true,status:'in_progress'}),'session'));
test('manual live flag is not required to show a scheduled match',()=>assert.equal(current({status:'published'}),'time_window'));
test('scheduled windows remain sport-specific estimates',()=>{assert.equal(duration('ฟุตบอล'),80);assert.equal(duration('วอลเลย์บอล'),120)});
