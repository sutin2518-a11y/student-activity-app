import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { dispatchAdvisorMail } from "@/lib/sa43-advisor-mail";

export async function GET(request:NextRequest){
  // Vercel Cron includes Authorization: Bearer <CRON_SECRET> when configured.
  // No unauthenticated access, regardless of deployment environment.
  const cronSecret=process.env.CRON_SECRET;
  if(!cronSecret || request.headers.get("authorization")!==`Bearer ${cronSecret}`)
    return NextResponse.json({error:"Forbidden"},{status:403});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)return NextResponse.json({error:"Server configuration missing"},{status:503});
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  try{
    const result=await dispatchAdvisorMail(db,null,20);
    return NextResponse.json({ok:true,...result},{headers:{"Cache-Control":"no-store"}});
  }catch(e){
    console.error("SA43A3 cron failed",e);
    return NextResponse.json({error:"Notification delivery unavailable"},{status:503});
  }
}
