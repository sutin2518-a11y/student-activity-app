"use strict";
const fs=require("fs"),path=require("path"),crypto=require("crypto"),ts=require("typescript");
const root=process.cwd(),manifest=require(path.join(__dirname,"sa41a0912-manifest.json"));
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
let errors=[];
for(const entry of manifest.files){
  const p=path.join(root,entry.path);
  if(!fs.existsSync(p)||sha(fs.readFileSync(p))!==entry.sha256){errors.push("Not installed or changed: "+entry.path);continue;}
  const src=fs.readFileSync(p,"utf8");
  const result=ts.transpileModule(src,{fileName:entry.path,reportDiagnostics:true,
    compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}});
  for(const diag of result.diagnostics||[])if(diag.category===ts.DiagnosticCategory.Error)errors.push(ts.flattenDiagnosticMessageText(diag.messageText," "));
}
const page=path.join(root,"src/components/sa/TeacherQualificationsClient.tsx");
const dashboard=path.join(root,"src/components/sa/TeacherQualificationsDashboard.tsx");
if(fs.existsSync(page)&&fs.existsSync(dashboard)){
  const a=fs.readFileSync(page,"utf8"),b=fs.readFileSync(dashboard,"utf8");
  const expected=[
    [a,'type AdminPanel = "overview" | "roster" | "manage"'],
    [a,'onClick={() => setAdminPanel(key)}'],
    [a,'adminPanel === "manage" && <section'],
    [a,'onViewTeacher={id => {setAdminPanel("manage"); chooseTeacher(id);}}'],
    [a,'!!selectedTeacherId && (!adminPage || adminPanel === "manage")'],
    [b,'view === "overview" &&'],
    [b,'md:grid-cols-2'],
    [b,'view === "roster" &&'],
    [b,'getQualificationDashboard(teachers, qualifications, assignments)'],
    [a,'await reloadOverview(true)']
  ];
  for(const [source,text] of expected)if(!source.includes(text)) errors.push("Missing expected behavior: "+text);
  if((a.match(/setAdminPanel\(key\)/g)||[]).length!==1)errors.push("Unexpected header menu implementation");
}
if(errors.length){console.error("SA41A0912_TEST_FAILED",errors.join("\n"));process.exitCode=1;}
else console.log("SA41A0912_TEST_OK: TSX syntax, 2-column dashboard, header menus, direct View/Edit, Supabase aggregation");
