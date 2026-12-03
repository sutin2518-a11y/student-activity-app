const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../src/components/group-sports/GroupSportsDashboard.tsx'),'utf8');
const match=source.match(/  function athleticsMoveOptions\(entry: Entry\) \{[\s\S]*?\n  \}(?=\n  async function saveAthleticsMove)/);
assert(match,'athleticsMoveOptions not found');
const fixture=`type Entry={event_id:string;competition_id:string;athlete_count?:number};
type SportEvent={id:string;competition_id:string;status:string;event_type:string;event_code?:string;gender_rule:string;sport_name:string;max_athletes_per_entry?:number};
let events:SportEvent[]=[];
function isAthleticsRelay(e:SportEvent){return /relay/.test(e.sport_name)}
${match[0]}
export {athleticsMoveOptions}; export function setEvents(e:SportEvent[]){events=e;}`;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ath-count-'));
try {
 const file=path.join(tmp,'fixture.ts');fs.writeFileSync(file,fixture);
 const opts={strict:true,noEmit:true,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,types:[],skipLibCheck:true};
 const program=ts.createProgram([file],opts);
 const errors=ts.getPreEmitDiagnostics(program).filter(d=>d.category===ts.DiagnosticCategory.Error);
 assert.deepEqual(errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')),[]);
 console.log('PASS: strict TypeScript check of actual athleticsMoveOptions');
 const m={exports:{}};new Function('exports','module',ts.transpileModule(fixture,{compilerOptions:{target:opts.target,module:opts.module}}).outputText)(m.exports,m);
 const {athleticsMoveOptions:move,setEvents}=m.exports;
 const event=(id,name,max)=>({id,competition_id:'c',status:'registration',event_type:'athletics',event_code:'GS3-AT-'+id,gender_rule:'male',sport_name:name,max_athletes_per_entry:max});
 setEvents([event('a','relay A',6),event('b','relay B',6),event('c','relay C',4),event('d','individual A',2),event('e','individual B',2)]);
 const get=(n,id='a')=>move({event_id:id,competition_id:'c',athlete_count:n}).map(e=>e.id);
 for(const n of [undefined,NaN,Infinity,0,3,7,4.5,'4'])assert.deepEqual(get(n),[]);
 console.log('PASS: missing or invalid counts fail closed');
 assert.deepEqual(get(4),['b','c']);assert.deepEqual(get(5),['b']);assert.deepEqual(get(6),['b']);
 console.log('PASS: four to six relay members and destination quota');
 assert.deepEqual(get(1,'d'),['e']);assert.deepEqual(get(2,'d'),[]);assert.deepEqual(get(undefined,'d'),[]);
 console.log('PASS: existing individual move rules unchanged');
 console.log('4/4 checks passed (isolated strict type check and runtime cases; not full project build).');
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
