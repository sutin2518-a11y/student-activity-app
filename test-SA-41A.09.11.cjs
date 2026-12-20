"use strict";
const fs=require("fs"), path=require("path"), crypto=require("crypto");
const ts=require("typescript");
const root=process.cwd(), out=__dirname;
const manifest=JSON.parse(fs.readFileSync(path.join(out,"sa41a0911-manifest.json"),"utf8"));
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
let failures=[];
for(const entry of manifest.files){
  const payload=path.join(out,"sa41a0911-payload",entry.path);
  if(!fs.existsSync(payload)||sha(fs.readFileSync(payload))!==entry.sha256)failures.push("Invalid patch "+entry.path);
  const local=path.join(root,entry.path);
  if(!fs.existsSync(local)||sha(fs.readFileSync(local))!==entry.sha256)failures.push("Not installed "+entry.path);
  if(!fs.existsSync(local))continue;
  const source=fs.readFileSync(local,"utf8");
  const tr=ts.transpileModule(source,{fileName:entry.path,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}});
  for(const d of tr.diagnostics||[])if(d.category===ts.DiagnosticCategory.Error)failures.push(entry.path+": "+ts.flattenDiagnosticMessageText(d.messageText," "));
}
const helperPath=path.join(root,"src/lib/sa-qualification-dashboard.ts");
if(fs.existsSync(helperPath)){
  const js=ts.transpileModule(fs.readFileSync(helperPath,"utf8"),{fileName:helperPath,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const module={exports:{}};
  new Function("module","exports","require",js)(module,module.exports,require);
  const {getQualificationDashboard}=module.exports;
  const teachers=Array.from({length:150},(_,i)=>({id:String(i+1),full_name:`ครู ${i+1}`,department:"",email:""}));
  const qualifications=Array.from({length:195},(_,i)=>({id:`q${i}`,teacher_id:i%104+1,activity_type:i%2?"ลูกเสือ":"ยุวกาชาด",qualification_name:`วุฒิ ${i}`,issued_on:null,created_at:"2026-12-20"}));
  const assignments=[{master_teacher_id:1,activity_name:"ลูกเสือ",assignment_role:"TEACHER",is_active:true}];
  const sum=getQualificationDashboard(teachers,qualifications,assignments);
  if(sum.teacherCount!==150||sum.qualifiedCount!==104||sum.missingCount!==46||sum.qualificationCount!==195)failures.push("Wrong aggregate count");
  if(sum.summaries[0].activities[0]!=="ลูกเสือ")failures.push("Wrong assignment group");
  if(sum.activityCounts.reduce((n,x)=>n+x.count,0)!==195)failures.push("Wrong activity counts");
}
if(failures.length){console.error("SA41A0911_TEST_FAILED",failures.join("\n"));process.exitCode=1;}else console.log("SA41A0911_TEST_OK: source, TSX syntax, 150/104/46/195 aggregation, assignments");
