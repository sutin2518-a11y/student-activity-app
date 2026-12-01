const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../src/lib/group-sports/school-award-performance.ts'),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
assert.equal((compiled.diagnostics||[]).length,0);
const moduleBox={exports:{}};
new Function('module','exports',compiled.outputText)(moduleBox,moduleBox.exports);
const {schoolAwardSummary,schoolEventDisplayName}=moduleBox.exports;
const item=(id,eventId,sportKey,medalType)=>({id,eventId,sportKey,medalType,sportLabel:sportKey||'?',eventLabel:eventId});
const reg=(eventId,sportName='วอลเลย์บอล',levelRule='ไม่เกิน 15 ปี',genderRule='ชาย')=>({eventId,eventCode:'GS3-VB-'+eventId,sportName,levelRule,genderRule});

test('0 of 6 distinct registered events is 0%',()=>{
 const x=schoolAwardSummary([],[1,2,3,4,5,6].map(n=>reg(String(n))));
 assert.equal(x.rate,0);assert.equal(x.awardedEvents,0);assert.equal(x.registeredEvents,6);
});
test('two medals in same event count as one awarded item, not two',()=>{
 const x=schoolAwardSummary([item('m1','1','volleyball','gold'),item('m2','1','volleyball','silver')],[reg('1'),reg('2')]);
 assert.equal(x.awardedEvents,1);assert.equal(x.rate,50);assert.deepEqual([x.gold,x.silver],[1,1]);
});
test('different divisions in the SAME sport each count as a separate event',()=>{
 const x=schoolAwardSummary([item('m1','U15','volleyball','gold'),item('m2','OPEN','volleyball','bronze')],[reg('U15'),reg('OPEN'),reg('F15')]);
 assert.equal(x.rate,67);assert.equal(x.awardedEvents,2);
});
test('duplicate registration rows same event are deduplicated',()=>{
 const x=schoolAwardSummary([item('m1','1','football','gold')],[reg('1'),reg('1'),reg('2')]);
 assert.equal(x.rate,50);assert.equal(x.registeredEvents,2);
});
test('five medals in two registered events do not exceed 100%',()=>{
 const awards=[...Array.from({length:3},(_,i)=>item('a'+i,'1','football','gold')),...Array.from({length:2},(_,i)=>item('b'+i,'2','volleyball','silver'))];
 const x=schoolAwardSummary(awards,[reg('1'),reg('2')]);
 assert.equal(x.rate,100);assert.equal(x.total,5);
});
test('no registration list means unknown ratio (migration not installed)',()=>{
 const x=schoolAwardSummary([],null);assert.equal(x.registeredEvents,null);assert.equal(x.rate,null);
});
test('zero registered events does not claim 0 percent',()=>{
 const x=schoolAwardSummary([],[]);assert.equal(x.rate,null);assert.equal(x.registeredEvents,0);
});
test('official medals outside approved registrations flag an inconsistency',()=>{
 const x=schoolAwardSummary([item('m1','wrong','football','gold')],[reg('correct')]);
 assert.equal(x.inconsistent,true);assert.equal(x.rate,null);assert.equal(x.gold,1);
});
test('medals without any registered events also show unknown percentage',()=>{
 const x=schoolAwardSummary([item('m1','1','football','gold')],[]);
 assert.equal(x.inconsistent,true);assert.equal(x.rate,null);
});
test('medals remain sorted gold silver bronze without mutating input',()=>{
 const input=[item('3','3','basketball','bronze'),item('2','2','football','silver'),item('1','1','volleyball','gold')];
 const x=schoolAwardSummary(input,[reg('1'),reg('2'),reg('3')]);
 assert.deepEqual(x.details.map(x=>x.medalType),['gold','silver','bronze']);
 assert.deepEqual(input.map(x=>x.medalType),['bronze','silver','gold']);
});
test('event display name appends missing age and gender',()=>{
 assert.equal(schoolEventDisplayName(reg('1')),'วอลเลย์บอล · ไม่เกิน 15 ปี · ชาย');
});
test('event display name does not repeat information already in name',()=>{
 assert.equal(schoolEventDisplayName(reg('1','วอลเลย์บอล ไม่เกิน 15 ปี ชาย')),'วอลเลย์บอล ไม่เกิน 15 ปี ชาย');
});
test('zero medals with registrations is not inconsistent',()=>{
 const x=schoolAwardSummary([],[reg('1')]);assert.equal(x.inconsistent,false);assert.equal(x.rate,0);
});
