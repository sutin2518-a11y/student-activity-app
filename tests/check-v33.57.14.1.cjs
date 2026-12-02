const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.join(__dirname,'..'),base='src/lib/group-sports/';
const opts={jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS};
function compile(p){const t=ts.transpileModule(fs.readFileSync(path.join(root,p),'utf8'),{fileName:p,compilerOptions:opts,reportDiagnostics:true});assert.deepEqual((t.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')),[]);return t.outputText;}
function load(p,req=require){const m={exports:{}};new Function('module','exports','require',compile(p))(m,m.exports,req);return m.exports;}
const lib=load(base+'athletics-bulk-registration.ts'),{buildBulkWorkbook,parseBulkWorkbook,sheets}=lib;
const school={id:'school-test',name:'โรงเรียนทดสอบ'},events=[{id:'a',code:'AT-1',name:'กระโดดไกล ชาย',kind:'field',gender:'ชาย',max:2},{id:'b',code:'AT-2',name:'วิ่ง 100 เมตร ชาย',kind:'track',gender:'ชาย',max:1},{id:'c',code:'AT-3',name:'วิ่งผลัด 4x100 ชาย',kind:'relay',gender:'ชาย',max:4}];
let count=0;function test(label,fn){fn();count++;console.log('PASS: '+label);}
function sample(){const b=buildBulkWorkbook(school,events);b[sheets.staff][3]=['ALL','ครู ตัวอย่าง','0812345678'];b[sheets.individual].push(['นาย','นักกีฬา หนึ่ง','00001','1','1'],['นาย','นักกีฬา สอง','00002','2','']);b[sheets.relay].slice(1).forEach((r,i)=>{r[2]='นาย';r[3]=['นักกีฬา หนึ่ง','นักกีฬา สอง','นักกีฬา สาม','นักกีฬา สี่'][i];r[4]=`0000${i+1}`;});return b;}
function parse(b){return parseBulkWorkbook(b,school,events);}
function rejects(b){assert(parse(b).errors.length);assert.equal(parse(b).entries.length,0);}
test('TS/TSX syntax',()=>{compile(base+'athletics-bulk-template.ts');compile('src/components/group-sports/AthleticsBulkRegistration.tsx');});
test('new relay title does not count as a player; all blank team skipped',()=>{const b=sample();b[sheets.relay].slice(1).forEach(r=>{r[2]=r[3]=r[4]='';});assert.equal(parse(b).entries.length,2);});
test('legacy relay sheet remains readable',()=>{const b=sample();b[sheets.relay].forEach(r=>r.splice(5));assert.equal(parse(b).entries.length,3);});
test('header deletion and conflicting title rejected',()=>{let b=sample();b[sheets.individual][1][3]='';rejects(b);b=sample();b[sheets.staff][1][0]='';rejects(b);b=sample();b[sheets.relay][1][5]='wrong';rejects(b);});
test('four relay members required; fifth member rejected',()=>{const b=sample();assert.equal(parse(b).entries.length,3);b[sheets.relay].push(['AT-3',5,'นาย','นักกีฬา ห้า','00005',events[2].name]);rejects(b);});
test('optional ALL row when all selected events have specific coaches',()=>{const b=sample();b[sheets.staff][3]=['ALL'];for(const e of events)b[sheets.staff].push([e.code,'ครู ตัวอย่าง','0812345678']);assert.equal(parse(b).entries.length,3);});
if(process.argv.includes('--static')){console.log(`${count}/${count} parser/static checks passed; ExcelJS round-trip NOT executed.`);process.exit(0);}
(async()=>{
 const ExcelJS=require('exceljs'),XLSX=require('xlsx');
 const {createAthleticsBulkTemplate}=load(base+'athletics-bulk-template.ts',id=>id==='./athletics-bulk-registration'?lib:require(id));
 const wb=await createAthleticsBulkTemplate(school,events,'legacy');
 const staff=wb.getWorksheet(sheets.staff),p=wb.getWorksheet(sheets.individual),r=wb.getWorksheet(sheets.relay),g=wb.getWorksheet(sheets.guide);
 test('four sheets, frozen headers and athlete columns',()=>{assert.equal(wb.worksheets.length,4);assert.equal(p.views[0].xSplit,3);assert.equal(p.views[0].ySplit,2);assert.equal(r.views[0].xSplit,2);assert.equal(staff.views[0].ySplit,3);});
 test('locked metadata and unlocked input cells',()=>{assert.equal(p.getCell('D1').protection.locked,true);assert.equal(p.getCell('D3').protection.locked,false);assert.equal(staff.getCell('B1').protection.locked,true);assert.equal(staff.getCell('A4').protection.locked,true);assert.equal(staff.getCell('B4').protection.locked,false);assert.equal(r.getCell('A2').protection.locked,true);assert.equal(r.getCell('F2').protection.locked,true);assert.equal(r.getCell('C2').protection.locked,false);assert.equal(g.getCell('A2').protection.locked,true);});
 test('prefix and role dropdowns, named range, text formats',()=>{assert.equal(p.getCell('A3').dataValidation.formulae[0],'"เด็กชาย,เด็กหญิง,นาย,นางสาว"');assert.equal(r.getCell('C2').dataValidation.type,'list');assert.equal(p.getCell('D3').dataValidation.formulae[0],'"1,2"');assert.equal(p.getCell('E3').dataValidation.formulae[0],'"1"');assert.equal(staff.getCell('A5').dataValidation.formulae[0],'AthleticsEventCodes');assert.equal(p.getCell('C3').numFmt,'@');assert.equal(staff.getCell('C4').numFmt,'@');assert.equal(r.getCell('E2').numFmt,'@');});
 const b=sample();for(const name of [sheets.staff,sheets.individual,sheets.relay]){const ws=wb.getWorksheet(name);const start=name===sheets.staff?3:name===sheets.individual?2:1;for(let i=start;i<b[name].length;i++)b[name][i].forEach((v,j)=>{if(v!==undefined)ws.getRow(i+1).getCell(j+1).value=v;});}
 const bytes=await wb.xlsx.writeBuffer();
 const readback=new ExcelJS.Workbook();await readback.xlsx.load(bytes);
 test('actual serialized XLSX retains protection, frozen panes and dropdowns',()=>{
  // ExcelJS 4.4 omits default protection styles on serialization: absent locked means true.
  // A writable cell must still explicitly have locked:false, and the worksheet must be protected.
  const locked=(ws,address)=>ws.getCell(address).protection?.locked??true;
  const q=readback.getWorksheet(sheets.individual),s=readback.getWorksheet(sheets.staff),r2=readback.getWorksheet(sheets.relay),g2=readback.getWorksheet(sheets.guide);
  for(const ws of [q,s,r2,g2])assert.equal(ws.sheetProtection?.sheet,true,`Sheet protection missing: ${ws.name}`);
  for(const [ws,addresses] of [[q,['D1','D2']],[s,['B1','A4']],[r2,['A2','B2','F2']],[g2,['A2']]])for(const address of addresses)assert.equal(locked(ws,address),true,`${ws.name}!${address} must be locked`);
  for(const [ws,addresses] of [[q,['A3','B3','C3','D3']],[s,['B4','C4']],[r2,['C2','D2','E2']]])for(const address of addresses)assert.equal(ws.getCell(address).protection?.locked,false,`${ws.name}!${address} must be explicitly unlocked`);
  assert.equal(q.getCell('A3').dataValidation.type,'list');assert.equal(q.getCell('D3').dataValidation.formulae[0],'"1,2"');assert.equal(q.views[0].xSplit,3);assert.equal(q.views[0].ySplit,2);
 });
 const oldReader=XLSX.read(bytes,{type:'buffer',cellFormula:true});const data={};for(const name of Object.values(sheets))data[name]=XLSX.utils.sheet_to_json(oldReader.Sheets[name],{header:1,defval:'',raw:false,blankrows:true});
 test('ExcelJS to existing SheetJS import round-trip: main/reserve, relay and leading zero',()=>{const result=parse(data);assert.deepEqual(result.errors,[]);assert.equal(result.entries.length,3);assert.deepEqual(result.entries.find(e=>e.event_id==='a').players.map(p=>p.student_code),['00001','00002']);assert.equal(result.entries.find(e=>e.event_id==='c').players.length,4);assert.equal(result.entries[0].coaches[0].phone,'0812345678');});
 console.log(`${count}/${count} checks passed (includes actual XLSX serialization and parsing; not Excel GUI/database/browser).`);
})().catch(e=>{console.error(e);process.exitCode=1;});
