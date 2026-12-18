import {supabase} from '@/lib/supabase';
export type Identity={code:string;name:string;grade:string;room:string;number:number|null};
export async function accountRequest<T>(body?:unknown):Promise<T>{
 const {data,error}=await supabase.auth.getSession();
 const token=data.session?.access_token;
 if(error||!token)throw Error('กรุณาเข้าสู่ระบบ');
 const r=await fetch('/api/student-accounts',{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 const json=await r.json();
 if(!r.ok)throw Error(json.error||'ตรวจสอบบัญชีไม่ได้');
 return json;
}
export const myAccount=()=>accountRequest<Identity>({action:'SELF'});
