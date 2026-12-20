"use strict";
const fs=require("fs"),path=require("path"),os=require("os"),assert=require("assert");
let ts;
try { ts=require("typescript"); }
catch { throw Error("Install dependencies with npm install before running this test (typescript is a devDependency)"); }
const root=process.cwd();
const rels=[
  "src/lib/sa-teacher-qualifications.ts",
  "src/lib/sa-teacher-qualification-options.ts",
  "src/lib/sa-qualification-batch.ts",
  "src/components/sa/TeacherQualificationsClient.tsx",
  "src/components/sa/QualificationMultiPicker.tsx",
];
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"sa41a1012-"));
let count=0;
function test(condition,label){assert.ok(condition,label);count++;}
try{
  for(const rel of rels){
    const name=path.basename(rel);
    const contents=fs.readFileSync(path.join(root,rel),"utf8");
    const compiled=ts.transpileModule(contents,{
      fileName:name,
      reportDiagnostics:true,
      compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
    });
    const errors=(compiled.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
    test(!errors.length,`TypeScript syntax: ${name}: ${errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,"\n")).join(";")}`);
    if(rel.startsWith("src/lib/")){
      fs.writeFileSync(path.join(dir,name.replace(/\.ts$/,".js")),
        compiled.outputText.replace(/require\("@\/lib\//g,'require("./'));
    }
  }
  const mod=require(path.join(dir,"sa-qualification-batch.js"));
  const original=require(path.join(dir,"sa-teacher-qualifications.js"));
  const draft={...original.blankQualification(),activity_type:"เนตรนารี"};
  const base={
    id:"original-1",teacher_id:13,activity_type:"เนตรนารี",qualification_name:"SS.B.T.C.",
    qualification_level:null,issued_on:null,issued_by:null,certificate_no:null,notes:null,
    created_at:"2026-12-20T00:00:00Z",updated_at:"2026-12-20T00:00:00Z",
  };
  test(mod.normalizeQualificationCode("S.S.B.T.C.")===mod.normalizeQualificationCode("SS.B.T.C."),"alias SS.B.T.C. equivalence");
  const batch=mod.makeQualificationBatch({draft,selectedCodes:["S.S.B.T.C.","S.S.A.T.C."],otherQualification:"",specialCourses:[],existingRows:[base]});
  test(batch.payloads.length===1,"duplicate skipped; new one added");
  test(batch.skippedDuplicates===1,"reports skipped count");
  test(batch.payloads[0].qualification_name==="SS.A.T.C.","stored name matches old CKW convention");
  const cross=mod.makeQualificationBatch({draft:{...draft,activity_type:"ยุวกาชาด"},selectedCodes:["YOUTH_RED_CROSS_LEADER","YOUTH_RED_CROSS_TEACHER"],otherQualification:"",specialCourses:[],existingRows:[]});
  test(cross.payloads.length===2,"two red cross qualifications as two records");
  const other=mod.makeQualificationBatch({draft,selectedCodes:["OTHER"],otherQualification:"หลักสูตรเฉพาะทาง",specialCourses:[],existingRows:[]});
  test(other.payloads[0].qualification_name==="หลักสูตรเฉพาะทาง","custom qualification stored");
  const special=mod.makeQualificationBatch({draft,selectedCodes:[],otherQualification:"",specialCourses:["แผนที่และเข็มทิศ","ระเบียบแถว"],existingRows:[]});
  test(special.payloads.length===2,"multiple special courses");
  test(special.payloads.every(q=>q.qualification_level==="หลักสูตรพิเศษ"),"special tag correct");
  const noQual=mod.makeQualificationBatch({draft,selectedCodes:["NO_QUALIFICATION"],otherQualification:"",specialCourses:[],existingRows:[]});
  test(noQual.noQualificationSelected&&noQual.payloads.length===0,"no qualification creates no fake qualification record");
  let refused=false;
  try { mod.makeQualificationBatch({draft,selectedCodes:["NO_QUALIFICATION","S.S.B.T.C."],otherQualification:"",specialCourses:[],existingRows:[]}); }
  catch { refused=true; }
  test(refused,"none and actual qualification cannot mix");

  const optionsMod=require(path.join(dir,"sa-teacher-qualification-options.js"));
  const benefits=optionsMod.getQualificationOptions("ผู้บำเพ็ญประโยชน์");
  test(["BENEFIT_GUIDE_BASIC", "BENEFIT_GUIDE_ADVANCED", "BENEFIT_GUIDE_LEADER"].every(code=>benefits.some(item=>item.code===code)),"CKW benefit guide levels available");
  const benefitDraft={...draft,activity_type:"ผู้บำเพ็ญประโยชน์"};
  const benefitBatch=mod.makeQualificationBatch({draft:benefitDraft,selectedCodes:["BENEFIT_GUIDE_BASIC","BENEFIT_GUIDE_ADVANCED","BENEFIT_GUIDE_LEADER"],otherQualification:"",specialCourses:[],existingRows:[]});
  test(benefitBatch.payloads.length===3,"three Guide qualification levels are separate records");
  test(benefitBatch.payloads.every(p=>p.activity_type==="ผู้บำเพ็ญประโยชน์"),"Guide entries remain in the Guide activity");
  const existingBenefit={...base,activity_type:"ผู้บำเพ็ญประโยชน์",qualification_name:"ผ่านการอบรมขั้นพื้นฐาน",qualification_level:null};
  const duplicateBenefit=mod.makeQualificationBatch({draft:benefitDraft,selectedCodes:["BENEFIT_GUIDE_BASIC","BENEFIT_GUIDE_ADVANCED"],otherQualification:"",specialCourses:[],existingRows:[existingBenefit]});
  test(duplicateBenefit.payloads.length===1 && duplicateBenefit.skippedDuplicates===1,"imported Guide basic level not duplicated");
  const combined={...base,activity_type:"ผู้บำเพ็ญประโยชน์",qualification_name:"ผ่านการอบรมขั้นพื้นฐาน /ขั้นสูง/ขั้นผู้นำ",qualification_level:null};
  const combinedBatch=mod.makeQualificationBatch({draft:benefitDraft,selectedCodes:["BENEFIT_GUIDE_BASIC","BENEFIT_GUIDE_ADVANCED","BENEFIT_GUIDE_LEADER"],otherQualification:"",specialCourses:[],existingRows:[combined]});
  test(combinedBatch.payloads.length===0 && combinedBatch.skippedDuplicates===3,"historical combined three-level Guide record preserved without duplicate");
  const client=fs.readFileSync(path.join(root,"src/components/sa/TeacherQualificationsClient.tsx"),"utf8");
  test(client.includes("QualificationMultiPicker")&&client.includes("makeQualificationBatch"),"client wired to picker and batch");
  test(client.includes(".insert(payloads.map"),"single insert for all chosen records");
  test(client.includes("<TeacherQualificationsDashboard"),"existing dashboard integration preserved");
  console.log("SA41A1012_TEST_OK",count,"checks passed");
}catch(e){console.error("SA41A1012_TEST_FAILED",e.stack||e);process.exitCode=1;}
finally{fs.rmSync(dir,{recursive:true,force:true});}
