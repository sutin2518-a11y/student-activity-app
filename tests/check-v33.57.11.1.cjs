const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const ts=require('typescript');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
const dashboard=read('src/components/group-sports/GroupSportsDashboard.tsx');
const login=read('src/app/group-sports/login/page.tsx');
for(const [file,source] of [['GroupSportsDashboard.tsx',dashboard],['page.tsx',login]]){
 const r=ts.transpileModule(source,{fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext},reportDiagnostics:true});
 assert.equal((r.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
 console.log('PASS: TSX syntax '+file);
}
const gate=dashboard.slice(dashboard.indexOf('เข้าสู่ระบบโรงเรียนก่อนลงทะเบียน'),dashboard.indexOf('เข้าสู่ระบบโรงเรียนก่อนลงทะเบียน')+1500);
assert.match(gate,/<a href=\{registrationScope === "athletics" \? "\/group-sports\/login\?return=athletics-registration" : "\/group-sports\/login"\} target="_top"/);
assert.match(dashboard,/<a href=\{`\/group-sports\/\$\{activeRegistrationSport.key\}`} target="_top"[^>]*>กลับหน้าจัดการกีฬา<\/a>/);
console.log('PASS: embedded login and return links navigate top level');
const expression=login.match(/const destination = ([\s\S]*?);/)[1];
const resolve=new Function('window','return '+expression);
for(const [search,expected] of [['?return=athletics-registration','/group-sports/athletics?tab=registration'],['','/group-sports'],['?return=https://example.com','/group-sports'],['?return=//example.com','/group-sports']]) assert.equal(resolve({location:{search}}),expected);
assert(login.indexOf('await supabase.auth.setSession')<login.indexOf('const destination ='));
assert(login.includes('window.location.replace(destination)'));
console.log('PASS: fixed return destination, no arbitrary URL, after session storage');
console.log('PASS: static checks only; browser login not executed');
