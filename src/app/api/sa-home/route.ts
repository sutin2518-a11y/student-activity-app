import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Only the public aggregate is shared. Never cache a failed count.
type Total={total:number;asOf:number};
type Problem="config"|"timeout"|"network"|"database"|"invalid-count";
let last:Total|undefined;
let reading:Promise<Total|Problem>|undefined;
async function countActive():Promise<Total|Problem>{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return "config";
 const signal=AbortSignal.timeout(8000);
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
   global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
  const {count,error,status}=await db.from("student_database").select("id",{count:"exact",head:true}).eq("is_active",true).abortSignal(signal);
  if(signal.aborted)return "timeout";
  if(error)return status===0?"network":"database";
  if(count===null||!Number.isSafeInteger(count)||count<0)return "invalid-count";
  return last={total:count,asOf:Date.now()};
 }catch{return signal.aborted?"timeout":"network";}
}
export async function GET(req:Request){
 await connection();
 const start=performance.now();
 const fresh=new URL(req.url).searchParams.get("fresh")==="1";
 const hit=!fresh&&last&&Date.now()-last.asOf<60000?last:undefined;
 const shared=!!reading;
 const result=hit??await (reading??=countActive().finally(()=>{reading=undefined;}));
 const failed=typeof result==="string";
 const value=typeof result!=="string"?result:last&&Date.now()-last.asOf<300000?last:undefined;
 const ms=(performance.now()-start).toFixed(1);
 if(failed)console.warn("[SA51] sa-home",result,ms+"ms",value?"last-known":"unavailable");
 const headers={"Cache-Control":"no-store","Server-Timing":"total;dur="+ms,
 "X-SA51-Count":failed?(value?"stale":"unavailable"):hit?"hit":shared?"shared":"fresh"};
 return Response.json(value?{...value,stale:failed}:{total:null},{status:value?200:503,headers});
}
