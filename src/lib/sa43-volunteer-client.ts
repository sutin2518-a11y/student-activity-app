import {openActivity,activityWrite,teacherCatalog} from "@/lib/ckw-perf/activity-open";
import {singleRead} from "@/lib/ckw-perf/pending";
import { supabase } from "@/lib/supabase";

export type SocialRecord = {
  key:string;student_card:string;activity_name:string;activity_date:string;description:string;
  hours:number;minutes:number;status:"PENDING"|"APPROVED"|"REJECTED";source:string;
  evidence_url:string;academic_year:string|null;semester:number|null;
  created_at:string;legacy:boolean;event_key?:string;activity_kind?:"NORMAL"|"SPECIAL";event_scope?:string;
  participated?:boolean;approved_minutes?:number;evidence_urls?:string[];revision?:number;
};
export type SocialStudent = {card:string;name:string;no:number|null};
export type SocialRoom = {grade:string;room:string;students:SocialStudent[]};
// A refresh after a successful write must never join a pre-write read.
let readVersion=0;
export async function volunteerApi<T>(method:"GET"|"POST"|"PATCH", params?:Record<string,string>, body?:unknown):Promise<T> {
  const {data,error} = await supabase.auth.getSession();
  if(error||!data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบก่อนใช้งาน");
  const query=params?"?"+new URLSearchParams(params).toString():"";
  const token=data.session.access_token;
  if(method==="GET" && "/api/sa43-volunteer"+query===teacherCatalog){
    const result=await openActivity(token,teacherCatalog);
    if(!result.response.ok||!result.data)throw Error(result.data?.error||"อ่านข้อมูลห้องเรียนไม่สำเร็จ");
    return result.data as T;
  }
  const run=async()=>{
  const response=await fetch(`/api/sa43-volunteer${query}`,{
    method,cache:"no-store",headers:{Authorization:`Bearer ${token}`,...(method!=="GET"?{"Content-Type":"application/json"}:{})},
    body:method!=="GET"?JSON.stringify(body):undefined,
  });
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(payload.error||"ทำรายการไม่สำเร็จ กรุณาลองใหม่");
  if(method!=="GET")readVersion++;
  return payload as T;
  };
  return method==="GET"?singleRead(token,"/api/sa43-volunteer"+query+"#"+readVersion,run):activityWrite(run);
}
export const timeText=(minutes:number)=>`${Math.floor(minutes/60)} ชม. ${minutes%60} นาที`;
export const todayThailand=()=>{
  const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const n=(t:string)=>p.find(x=>x.type===t)?.value||"";
  return `${n("year")}-${n("month")}-${n("day")}`;
};
export const statusLabel=(s:string)=>s==="APPROVED"?"อนุมัติแล้ว":s==="REJECTED"?"ไม่อนุมัติ":"รอตรวจสอบ";

export type SocialGroupSummary={event_key:string;activity_name:string;activity_date:string;activity_kind:string;event_scope:string;roster_count:number;attended_count:number;absent_count:number;revision:number;event_status?:string};
export type SocialCatalogItem={id:number;name:string;activity_kind:"NORMAL"|"SPECIAL";default_minutes:number};
