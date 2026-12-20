"use client";
import Link from "next/link";
import {SocialGroupAttendanceForm} from "@/components/sa43/SocialGroupAttendanceForm";
export default function AdminVolunteerSpecialPage(){return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-800"><div className="max-w-7xl mx-auto space-y-5"><header className="rounded-2xl bg-white border p-6"><h1 className="text-2xl font-bold text-rose-800">กิจกรรมพิเศษเพื่อสังคมและสาธารณประโยชน์</h1><p className="mt-2 text-sm text-slate-500">บันทึกกลุ่ม ม.ต้น ม.ปลาย หรือทั้งโรงเรียน พร้อมระบุคนไม่เข้าร่วม และแก้ไขย้อนหลังโดยไม่ลบประวัติ</p><Link href="/admin/volunteer" className="inline-block mt-3 text-sm underline">กลับหน้าจัดการ</Link></header><SocialGroupAttendanceForm mode="admin"/></div></main>}
