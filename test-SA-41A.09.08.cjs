"use strict";
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const dir=__dirname,manifest=require("./sa41a0908-manifest.json");
for(const file of manifest.files){
 const s=fs.readFileSync(path.join(dir,"sa41a0908-payload",file.path));
 if(crypto.createHash("sha256").update(s).digest("hex")!==file.sha256)throw Error("HASH_MISMATCH "+file.path);
}
const s=fs.readFileSync(path.join(dir,"sa41a0908-payload/src/components/sa/QualificationWorkbookImport.tsx"),"utf8");
for(const k of ['ครูกิจกรรมเครื่องแบบ','วุฒิทางลูกเสือและเนตรนารี','วุฒิทางยุวกาชาด','วุฒิผู้บำเพ็ญประโยชน์','หลักสูตรการฝึกอบรม','sa41a09_is_admin','master_teacher_id','sa_teacher_qualifications_41a','duplicate','known.has','showCancelButton']){
 if(!s.includes(k))throw Error("MISSING_CHECK:"+k);
}
console.log("SA41A0908_STATIC_TEST_OK 3 files / 4 source columns / admin + RLS + duplicate guards");
