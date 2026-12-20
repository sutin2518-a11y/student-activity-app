#!/usr/bin/env node
"use strict";
// SA-43A.3.7: safe, single-file mail sender fix. SQL is installed separately.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const MANIFEST={"files": [{"file": "src/lib/sa43-advisor-mail.ts", "replacements": [{"before": "export async function notifyAdvisersForRecord(db:SupabaseClient,recordId:number):Promise<MailOutcome> {\n  try {\n    // In case an assignment/email was corrected since the initial INSERT trigger.\n    const {error:enqueueError}=await db.rpc(\"sa43_enqueue_advisor_emails\",{p_record_id:recordId});\n    if(enqueueError)throw Error(\"SA43A3_ENQUEUE_FAILED\");\n    const before=await statusFor(db,recordId);\n    if(before.total!==2)return {state:\"INCOMPLETE_ADVISERS\",queued:before.total,sent:before.sent,\n      message:\"บันทึกกิจกรรมแล้ว แต่ยังยืนยันอีเมลครูที่ปรึกษาทั้ง 2 คนไม่ได้ กรุณาให้แอดมินตรวจทะเบียนครูที่ปรึกษา\"};\n    if(before.sent===2)return {state:\"SENT\",queued:2,sent:2,message:\"ผู้ให้บริการอีเมลรับคำขอส่งถึงครูที่ปรึกษาทั้ง 2 คนแล้ว\"};\n    if(!config())return {state:\"MAIL_NOT_CONFIGURED\",queued:2,sent:before.sent,\n      message:\"บันทึกกิจกรรมและเข้าคิวแจ้งครูแล้ว แต่ยังไม่ได้เปิดระบบส่งอีเมลจริง\"};\n    try {await dispatchAdvisorMail(db,recordId,2);} catch (e) {console.error(\"SA43A3 dispatch failed\",e);}\n    const after=await statusFor(db,recordId);\n    if(after.sent===2)return {state:\"SENT\",queued:2,sent:2,message:\"ผู้ให้บริการอีเมลรับคำขอส่งถึงครูที่ปรึกษาทั้ง 2 คนแล้ว\"};\n    return {state:after.sent>0?\"PENDING\":\"SEND_FAILED\",queued:2,sent:after.sent,\n      message:`บันทึกกิจกรรมแล้ว ส่งอีเมลสำเร็จ ${after.sent}/2 รายการ ส่วนที่เหลือรอส่งใหม่`};\n  } catch(e) {\n    console.error(\"SA43A3 notification error\",e);\n    return {state:\"SEND_FAILED\",queued:0,sent:0,\n      message:\"บันทึกกิจกรรมสำเร็จ แต่ยังตรวจสอบสถานะการแจ้งอีเมลไม่ได้\"};\n  }\n}\n", "after": "// SA-43A.3.7: Send to every address present in the current room adviser register.\n// 1, 2, 3 or more advisers are supported; missing email on one person does not\n// suppress messages to other advisers who have valid addresses.\nexport async function notifyAdvisersForRecord(db:SupabaseClient,recordId:number):Promise<MailOutcome> {\n  try {\n    const {error:enqueueError}=await db.rpc(\"sa43_enqueue_advisor_emails\",{p_record_id:recordId});\n    if(enqueueError)throw Error(\"SA43A37_ENQUEUE_FAILED\");\n    const before=await statusFor(db,recordId);\n    if(before.total===0)return {state:\"INCOMPLETE_ADVISERS\",queued:0,sent:0,\n      message:\"บันทึกกิจกรรมแล้ว แต่ยังไม่พบอีเมลครูที่ปรึกษาของห้องในทะเบียน กรุณาแจ้งแอดมิน\"};\n    if(before.sent===before.total)return {state:\"SENT\",queued:before.total,sent:before.sent,\n      message:`ผู้ให้บริการอีเมลรับคำขอส่งถึงครูที่ปรึกษา ${before.sent} รายการแล้ว`};\n    if(!config())return {state:\"MAIL_NOT_CONFIGURED\",queued:before.total,sent:before.sent,\n      message:`บันทึกกิจกรรมแล้ว พบอีเมลครูที่ปรึกษา ${before.total} รายการ แต่ยังไม่ได้เปิดการส่งอีเมลจริง`};\n    try {await dispatchAdvisorMail(db,recordId,Math.min(before.total,25));}\n    catch (e) {console.error(\"SA43A37 dispatch failed\",e);}\n    const after=await statusFor(db,recordId);\n    if(after.sent===after.total && after.total>0)return {state:\"SENT\",queued:after.total,sent:after.sent,\n      message:`ผู้ให้บริการอีเมลรับคำขอส่งถึงครูที่ปรึกษา ${after.sent} รายการแล้ว`};\n    return {state:after.sent>0?\"PENDING\":\"SEND_FAILED\",queued:after.total,sent:after.sent,\n      message:`บันทึกกิจกรรมแล้ว ส่งอีเมลสำเร็จ ${after.sent}/${after.total} รายการ ส่วนที่เหลือรอส่งใหม่`};\n  } catch(e) {\n    console.error(\"SA43A37 notification error\",e);\n    return {state:\"SEND_FAILED\",queued:0,sent:0,\n      message:\"บันทึกกิจกรรมสำเร็จ แต่ยังตรวจสอบสถานะการแจ้งอีเมลไม่ได้\"};\n  }\n}\n"}, {"before": "แจ้งครูที่ปรึกษาทั้งสองคน เมื่อครูคนใดคนหนึ่งดำเนินการแล้ว", "after": "แจ้งครูที่ปรึกษาทุกคนที่มีอีเมลในทะเบียนห้องเรียน เมื่อครูคนใดคนหนึ่งดำเนินการแล้ว"}]}]};
const ROOT=process.cwd();
const backup=path.join(ROOT,".sa-patch-backups","SA-43A.3.7","sa43-advisor-mail.ts.original");
const file=path.resolve(ROOT,MANIFEST.files[0].file);
const rules=MANIFEST.files[0].replacements;
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
if(!file.startsWith(ROOT+path.sep))throw Error("Unsafe project path");
function plan(){
 if(!fs.existsSync(file))throw Error("Missing src/lib/sa43-advisor-mail.ts; do not run previous ZIP again");
 const source=fs.readFileSync(file,"utf8");
 if(source.includes("// SA-43A.3.7: Send to every address")) {
   if(!source.includes(rules[1].after))throw Error("SA-43A.3.7 partial installation; no changes made");
   return {source,next:source,changed:false,installed:true};
 }
 let next=source;
 for(const {before,after} of rules){
   const matches=next.split(before).length-1;
   if(matches!==1)throw Error("Conflict: the installed mail file differs from SA-43A.3.3. STOP to protect newer changes");
   next=next.replace(before,after);
 }
 return {source,next,changed:source!==next,installed:false};
}
function main(){
 const mode=process.argv[2]||"--check";
 if(mode==="--rollback"){
   if(!fs.existsSync(backup))throw Error("No rollback backup present");
   const current=fs.readFileSync(file,"utf8");
   if(!current.includes("SA-43A.3.7"))throw Error("File differs from SA-43A.3.7, rollback refused");
   fs.writeFileSync(file,fs.readFileSync(backup));
   console.log("SA-43A.3.7 rolled back");return;
 }
 if(mode==="--verify"){
   const current=fs.readFileSync(file,"utf8");
   if(!current.includes("SA-43A.3.7: Send to every address")||
      !current.includes(rules[1].after)||
      current.includes("if(before.total!==2)"))throw Error("SA-43A.3.7 verification failed");
   console.log("SA-43A.3.7 mail sender verified");return;
 }
 if(!["--check","--apply"].includes(mode))throw Error("Usage: --check / --apply / --verify / --rollback");
 const p=plan();
 console.log(p.installed?"SA-43A.3.7 already installed":"Mail file ready for SA-43A.3.7 patch");
 if(mode==="--check"||!p.changed)return;
 fs.mkdirSync(path.dirname(backup),{recursive:true});
 if(fs.existsSync(backup) && sha(fs.readFileSync(backup,"utf8"))!==sha(p.source))
   throw Error("Existing backup differs from current source; manual check required");
 if(!fs.existsSync(backup))fs.writeFileSync(backup,p.source);
 fs.writeFileSync(file,p.next);
 console.log("SA-43A.3.7 applied: one file changed. SQL must be installed separately.");
}
try{main()}catch(e){console.error("STOP:",e.message);process.exitCode=1;}
