import { Suspense } from "react";
import { redirect } from "next/navigation";
import type {Metadata} from "next";
import CertificatesDashboard from "@/components/group-sports/CertificatesDashboard";
export const metadata:Metadata = {
  title:"จัดการเกียรติบัตร · ภูลังกาเกมส์ 2569",
  description:"เฉพาะผู้ดูแลการแข่งขัน จัดการเกียรติบัตรและตั้งค่า โดยกรรมการประกาศผลได้ทันที",
};
// scoped-awards-v1: legacy deep link
async function CertificatesManageContent({searchParams}:{searchParams:Promise<{event?:string|string[]}>}){const {event}=await searchParams;if(event!==undefined)redirect(`/group-sports/results/event?event=${encodeURIComponent(typeof event==="string"?event:"")}`);return <CertificatesDashboard mode="manage"/>;}

export default function CertificatesManagePage({searchParams}:{searchParams:Promise<{event?:string|string[]}>}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-6 text-sm text-slate-600" role="status">กำลังโหลดข้อมูลรายการแข่งขัน...</div>}>
      <CertificatesManageContent searchParams={searchParams}/>
    </Suspense>
  );
}
