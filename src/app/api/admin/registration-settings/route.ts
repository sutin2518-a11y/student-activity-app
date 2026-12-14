import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {status, headers:{"Cache-Control":"no-store, private"}});
}
export async function POST(req: NextRequest) {
  try {
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const secret=process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    const allowed=(process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(e=>e.trim().toLowerCase()).filter(Boolean);
    if(!url || !key || !secret || !allowed.length) return reply({error:"ยังไม่ได้ตั้งค่าผู้ดูแลระบบ"},503);
    const token=/^Bearer\s+([^\s]+)$/.exec(req.headers.get("authorization") || "")?.[1];
    if(!token) return reply({error:"กรุณาเข้าสู่ระบบ"},401);
    const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
    const {data,error}=await createClient(url,key,options).auth.getUser(token);
    const user=data.user;
    if(error || !user) return reply({error:"กรุณาเข้าสู่ระบบใหม่"},401);
    if(!user.email_confirmed_at || !allowed.includes((user.email || "").trim().toLowerCase()) || !user.identities?.some(i=>i.provider==="google")) return reply({error:"ไม่มีสิทธิ์จัดการระบบ"},403);
    const body=await req.json();
    const iso=(x:unknown): x is string => typeof x==="string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString()===x;
    if(!iso(body?.registration_start) || !iso(body?.registration_end) || Date.parse(body.registration_start)>=Date.parse(body.registration_end)) return reply({error:"กรุณาตรวจสอบช่วงเวลาลงทะเบียน"},400);
    const admin=createClient(url,secret,options);
    const {data:saved,error:saveError}=await admin.from("system_settings").update({registration_start:body.registration_start,registration_end:body.registration_end}).eq("id",1).select("id").single();
    if(saveError || !saved) return reply({error:"บันทึกไม่สำเร็จ"},500);
    return reply({ok:true});
  } catch { return reply({error:"บันทึกไม่สำเร็จ"},500); }
}
