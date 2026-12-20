import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// SA-43A.3: Notification only. This module NEVER edits an activity or its approval.
// Recipients are derived in PostgreSQL from the academic-year classroom adviser
// registry and verified school emails in classroom_advisors, not from student-supplied fields.
type QueueRow = {
  queue_id: number; record_id: number; recipient_email: string; claim_key: string;
  activity_name: string; activity_date: string; student_name: string; grade: string; room: string;
};
type State = "SENT" | "PENDING" | "INCOMPLETE_ADVISERS" | "MAIL_NOT_CONFIGURED" | "SEND_FAILED";
export type MailOutcome = {state: State; queued: number; sent: number; message: string};

function config(): {apiKey:string;from:string;appUrl:string}|null {
  // An explicit gate prevents test/local environments from emailing real teachers.
  if (process.env.SA43_EMAIL_LIVE_ENABLED !== "true") return null;
  const apiKey=process.env.RESEND_API_KEY||"";
  const from=process.env.SA43_EMAIL_FROM||"";
  const base=process.env.SA43_APP_BASE_URL||"";
  try {
    const url=new URL(base);
    if(url.protocol!=="https:" || !!url.username || !!url.password || !apiKey || !from || /[\r\n]/.test(from))return null;
    return {apiKey,from,appUrl:url.origin};
  } catch { return null; }
}
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]||c));

async function statusFor(db:SupabaseClient,recordId:number):Promise<{total:number;sent:number}> {
  const {data,error}=await db.from("sa43_advisor_email_outbox")
    .select("status").eq("record_id",recordId);
  if(error)throw Error("SA43A3_QUEUE_STATUS");
  const rows=(data||[]) as {status:string}[];
  return {total:rows.length,sent:rows.filter(x=>x.status==="SENT").length};
}

async function deliver(mail:QueueRow,cfg:NonNullable<ReturnType<typeof config>>):Promise<{ok:boolean;providerId?:string;error?:string}> {
  // Link contains a request identifier, NEVER an access token. Teacher must sign in
  // and the existing API validates classroom assignment on every request.
  const link=`${cfg.appUrl}/teacher/volunteer?request=new%3A${encodeURIComponent(String(mail.record_id))}`;
  const title=`มีกิจกรรมเพื่อสังคมรอตรวจสอบ — ม.${mail.grade}/${mail.room}`.replace(/[\r\n]/g," ");
  const cleanName=escapeHtml(String(mail.student_name||"นักเรียน"));
  const cleanActivity=escapeHtml(String(mail.activity_name||""));
  const cleanDate=escapeHtml(String(mail.activity_date||""));
  const html=`<div style="font-family:Arial,sans-serif;line-height:1.7;color:#243047">
    <h2>กิจกรรมเพื่อสังคมและสาธารณประโยชน์ — CKW</h2>
    <p>มีคำขอบันทึกกิจกรรมใหม่รอการตรวจสอบจากนักเรียนในห้องที่ท่านเป็นครูที่ปรึกษา</p>
    <p><strong>นักเรียน:</strong> ${cleanName}<br><strong>ห้อง:</strong> ม.${escapeHtml(mail.grade)}/${escapeHtml(mail.room)}<br>
       <strong>กิจกรรม:</strong> ${cleanActivity}<br><strong>วันที่:</strong> ${cleanDate}</p>
    <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#991b1b;color:white;padding:11px 20px;border-radius:8px;text-decoration:none">เปิดหน้าอนุมัติกิจกรรม</a></p>
    <p>แจ้งครูที่ปรึกษาทุกคนที่มีอีเมลในทะเบียนห้องเรียน เมื่อครูคนใดคนหนึ่งดำเนินการแล้ว สถานะจะเปลี่ยนสำหรับทุกบัญชีทันทีเมื่อรีเฟรช</p>
    <p style="font-size:12px;color:#64748b">ลิงก์นี้ไม่ให้สิทธิ์เข้าถึงข้อมูลโดยลำพัง ต้องเข้าสู่ระบบด้วยบัญชีโรงเรียน</p></div>`;
  try {
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",cache:"no-store",signal:AbortSignal.timeout(8000),
      headers:{
        "Authorization":`Bearer ${cfg.apiKey}`,
        "Content-Type":"application/json",
        "Idempotency-Key":`sa43a3-email-${mail.queue_id}`,
      },
      body:JSON.stringify({from:cfg.from,to:[mail.recipient_email],subject:title,html}),
    });
    const body:unknown=await response.json().catch(()=>null);
    const payload=(body && typeof body==="object")?body as Record<string,unknown>:{};
    if(!response.ok)return {ok:false,error:`Resend HTTP ${response.status}: ${String(payload.message||"mail gateway error").slice(0,250)}`};
    if(typeof payload.id!=="string" || !payload.id)return {ok:false,error:"Resend returned no message identifier"};
    return {ok:true,providerId:payload.id};
  } catch(e) {
    return {ok:false,error:e instanceof Error?e.message:"Email gateway unavailable"};
  }
}

/** Service role only. Uses the database claim/ack functions; retries have fixed idempotency keys. */
export async function dispatchAdvisorMail(db:SupabaseClient,recordId:number|null=null,limit=10):Promise<{attempted:number;sent:number;failed:number}> {
  const cfg=config();
  if(!cfg)return {attempted:0,sent:0,failed:0};
  const {data,error}=await db.rpc("sa43_claim_advisor_emails",{p_record_id:recordId,p_limit:limit});
  if(error)throw Error("SA43A3_CLAIM_FAILED");
  const claimed=(data||[]) as QueueRow[];
  let sent=0,failed=0;
  // Bound concurrency to 4, so two-adviser submissions do not exceed the
  // request timeout while cron batches avoid sending bursts of 20 at once.
  for(let i=0;i<claimed.length;i+=4){
    const batch=claimed.slice(i,i+4);
    const outcomes=await Promise.all(batch.map(async q=>{
      const result=await deliver(q,cfg);
      const {data:completed,error:ackError}=await db.rpc("sa43_finish_advisor_email",{
        p_queue_id:q.queue_id,p_claim_key:q.claim_key,p_sent:result.ok,
        p_provider_id:result.providerId||null,p_error:result.error||null,
      });
      if(ackError||completed!==true)throw Error("SA43A3_EMAIL_ACK_FAILED");
      return result.ok;
    }));
    for(const ok of outcomes){if(ok)sent++;else failed++;}
  }
  return {attempted:claimed.length,sent,failed};
}

/** Called after a student submission is durably saved. Does not turn a saved record into a failure. */
// SA-43A.3.7: Send to every address present in the current room adviser register.
// 1, 2, 3 or more advisers are supported; missing email on one person does not
// suppress messages to other advisers who have valid addresses.
export async function notifyAdvisersForRecord(db:SupabaseClient,recordId:number):Promise<MailOutcome> {
  try {
    const {error:enqueueError}=await db.rpc("sa43_enqueue_advisor_emails",{p_record_id:recordId});
    if(enqueueError)throw Error("SA43A37_ENQUEUE_FAILED");
    const before=await statusFor(db,recordId);
    if(before.total===0)return {state:"INCOMPLETE_ADVISERS",queued:0,sent:0,
      message:"บันทึกกิจกรรมแล้ว แต่ยังไม่พบอีเมลครูที่ปรึกษาของห้องในทะเบียน กรุณาแจ้งแอดมิน"};
    if(before.sent===before.total)return {state:"SENT",queued:before.total,sent:before.sent,
      message:`ผู้ให้บริการอีเมลรับคำขอส่งถึงครูที่ปรึกษา ${before.sent} รายการแล้ว`};
    if(!config())return {state:"MAIL_NOT_CONFIGURED",queued:before.total,sent:before.sent,
      message:`บันทึกกิจกรรมแล้ว พบอีเมลครูที่ปรึกษา ${before.total} รายการ แต่ยังไม่ได้เปิดการส่งอีเมลจริง`};
    try {await dispatchAdvisorMail(db,recordId,Math.min(before.total,25));}
    catch (e) {console.error("SA43A37 dispatch failed",e);}
    const after=await statusFor(db,recordId);
    if(after.sent===after.total && after.total>0)return {state:"SENT",queued:after.total,sent:after.sent,
      message:`ผู้ให้บริการอีเมลรับคำขอส่งถึงครูที่ปรึกษา ${after.sent} รายการแล้ว`};
    return {state:after.sent>0?"PENDING":"SEND_FAILED",queued:after.total,sent:after.sent,
      message:`บันทึกกิจกรรมแล้ว ส่งอีเมลสำเร็จ ${after.sent}/${after.total} รายการ ส่วนที่เหลือรอส่งใหม่`};
  } catch(e) {
    console.error("SA43A37 notification error",e);
    return {state:"SEND_FAILED",queued:0,sent:0,
      message:"บันทึกกิจกรรมสำเร็จ แต่ยังตรวจสอบสถานะการแจ้งอีเมลไม่ได้"};
  }
}
