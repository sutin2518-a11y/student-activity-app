// Run from project root: node tests/check-v33.59.3f.cjs [path-to-BOXING_REPORT.xlsx]
// Uses project TypeScript; no DB writes and no real student data embedded.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),ts=require('typescript');
const root=process.cwd(),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'boxing-import-'));
let passed=0;
function test(name,fn){fn();console.log('PASS',name);passed++;}
try{
 const files=['boxing-config.ts','boxing-report-import.ts'];
 for(const f of files){const src=fs.readFileSync(path.join(root,'src/lib/group-sports',f),'utf8');const result=ts.transpileModule(src,{fileName:f,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,strict:true},reportDiagnostics:true});assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);fs.writeFileSync(path.join(tmp,f.replace(/\.ts$/,'.js')),result.outputText);}
 const m=require(path.join(tmp,'boxing-report-import.js'));
 const label='รุ่น 48 กก. (ชาย) เกิน 45 – ไม่เกิน 48 กก.';
 const roster=[m.ROSTER_HEADERS,[1,'นายตัวอย่าง หนึ่ง','ชาย',46,label,'โรงเรียน ก','ผ่านพิกัด'],[2,'นายตัวอย่าง สอง','ชาย',47,label,'โรงเรียน ข','ผ่านพิกัด'],[3,'นายตัวอย่าง สาม','ชาย',48,label,'โรงเรียน ค','ผ่านพิกัด']];
 const bouts=[m.BOUT_HEADERS,[1,11,'ชาย',label,'รอบรองชนะเลิศ','นายตัวอย่าง หนึ่ง','โรงเรียน ก','นายตัวอย่าง สอง','โรงเรียน ข','จบการแข่งขัน','นายตัวอย่าง หนึ่ง','โรงเรียน ก','แดง','03/12/2569 13:42:18'],[2,12,'ชาย',label,'รอบชิงชนะเลิศ','นายตัวอย่าง หนึ่ง','โรงเรียน ก','นายตัวอย่าง สาม','โรงเรียน ค','รอแข่งขัน','','','','']];
 const parse=()=>m.parseBoxingSheets(roster,bouts);const copy=x=>JSON.parse(JSON.stringify(x));
 test('range-to-event code (48 kg => BX-45M)',()=>assert.equal(parse().fighters[0].code,'GS3-BX-45M'));
 test('three fighters, two real bouts, no artificial BYE',()=>{const r=parse(),p=m.initialPlans(r.fights);assert.equal(p[1].red.source,11);m.validateGraph(r.fighters,r.fights,p);});
 test('reject wrong header',()=>{const r=copy(roster);r[0][0]='invalid';assert.throws(()=>m.parseBoxingSheets(r,bouts));});
 test('reject false weight clearance',()=>{const r=copy(roster);r[1][3]=49;assert.throws(()=>m.parseBoxingSheets(r,bouts));});
 test('reject duplicate identity after stripping title/spaces',()=>{const r=copy(roster);r[2][1]='ตัวอย่างหนึ่ง';r[2][5]='ก';assert.throws(()=>m.parseBoxingSheets(r,bouts));});
 test('reject winner not in bout or wrong corner',()=>{const b=copy(bouts);b[1][12]='น้ำเงิน';assert.throws(()=>m.parseBoxingSheets(roster,b));});
 test('reject wrong graph leaf or source',()=>{const r=parse(),p=m.initialPlans(r.fights);p[1].red={row:r.fighters[0].row,source:null};assert.throws(()=>m.validateGraph(r.fighters,r.fights,p));});
 test('unresolved corner requires explicit source',()=>{const r=copy(bouts);r[1][9]='รอแข่งขัน';r[1][10]=r[1][11]=r[1][12]=r[1][13]='';r[2][5]=r[2][6]='';r[2][9]='รอผู้ชนะจากรอบก่อน';const d=m.parseBoxingSheets(roster,r),p=m.initialPlans(d.fights);assert.equal(p[1].red.source,null);assert.throws(()=>m.validateGraph(d.fighters,d.fights,p));p[1].red={row:null,source:11};m.validateGraph(d.fighters,d.fights,p);});
 test('TSX syntax of changed page/components',()=>{for(const f of ['src/app/group-sports/boxing/import/page.tsx','src/components/group-sports/BoxingDashboard.tsx','src/components/group-sports/BoxingReportImport.tsx']){const r=ts.transpileModule(fs.readFileSync(path.join(root,f),'utf8'),{fileName:f,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.Preserve},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);}});
 test('SQL static safeguards; not a PostgreSQL execution test',()=>{const s=fs.readFileSync(path.join(root,'supabase/migrations/202612040101_sports_boxing_report_import.sql'),'utf8');for(const p of ['sports_stage3_admin(c)','auth.uid() IS NULL','p_revision IS DISTINCT FROM','FOR UPDATE','sports_boxing_eligible','sports_boxing_check(ev.id,saved,r.weight,true)','p_certify IS TRUE','กีฬา','sports_boxing_import_bouts_v1','b.status=\'completed\'','sports_boxing_audit']) {if(p==='กีฬา')continue;assert.ok(s.includes(p),p);}assert.ok(!/\bDELETE\s+FROM\b/i.test(s));assert.ok(!/\bUPDATE\s+public\.sports_medals\b/i.test(s));assert.ok(s.includes('REVOKE ALL ON FUNCTION public.sports_boxing_import_bouts_v1'));});
 if(process.argv[2]){test('actual workbook parsed with project xlsx',()=>{const XLSX=require('xlsx'),wb=XLSX.readFile(process.argv[2]);const read=n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:true,blankrows:true});const r=m.parseBoxingSheets(read(m.ROSTER_SHEET),read(m.BOUT_SHEET));console.log('  roster',r.fighters.length,'bouts',r.fights.length,'winners',r.fights.filter(x=>x.winner!==null).length);});}
 console.log(`${passed}/${passed} checks passed`);
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
