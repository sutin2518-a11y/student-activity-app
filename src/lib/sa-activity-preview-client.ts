import { supabase } from "@/lib/supabase";

export class ActivityPreviewError extends Error {
  constructor(message:string, public readonly status:number){super(message);}
}
export async function activityPreview(kind:"CLUB"|"UNIFORM"|"VOLUNTEER", id?:string) {
  const {data,error}=await supabase.auth.getSession();
  if(error||!data.session?.access_token)throw new ActivityPreviewError("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน",401);
  const params=new URLSearchParams({kind});if(id)params.set("id",id);
  const response=await fetch(`/api/teacher/activity-preview?${params}`,{headers:{Authorization:`Bearer ${data.session.access_token}`},cache:"no-store"});
  const body=await response.json().catch(()=>null);
  if(!response.ok||!body)throw new ActivityPreviewError(body?.error||"โหลดข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง",response.status);
  return body;
}
