import {supabase} from '@/lib/supabase';
export type ClubChoice={order_no:number;source_title:string;club_name:string};
export type ClubRequest={id:string;student_code:string;claimed_name:string;order_no:number;source_title:string;reason:string;status:'PENDING'|'APPROVED'|'REJECTED';created_at:string;decided_at:string|null;decision_note:string|null;requester_email?:string};
export const choiceKey=(c:ClubChoice)=>JSON.stringify([c.order_no,c.source_title]);
export async function requestClub<T>(query:string,body?:unknown,accessToken?:string):Promise<T>{
 const token=accessToken || (await supabase.auth.getSession()).data.session?.access_token;if(!token)throw new Error('กรุณาเข้าสู่ระบบ Google โรงเรียน');
 const response=await fetch('/api/club-requests'+query,{cache:'no-store',method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json().catch(()=>null);if(!response.ok||!result)throw new Error(result?.error||'ติดต่อระบบไม่สำเร็จ');return result as T;
}
