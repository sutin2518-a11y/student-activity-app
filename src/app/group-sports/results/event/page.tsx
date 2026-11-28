import { Suspense } from "react";
import type { Metadata } from "next";
import ScopedSportAwards from "@/components/group-sports/ScopedSportAwards";
export const metadata: Metadata = { title: "บันทึกอันดับรางวัล · ภูลังกาเกมส์ 2569" };
async function ScopedAwardsContent({searchParams}:{searchParams:Promise<{event?:string|string[]}>}) {
  const {event}=await searchParams;
  const id=typeof event==="string"?event:"";
  return <ScopedSportAwards key={id} eventId={id}/>;
}

export default function ScopedAwardsPage({searchParams}:{searchParams:Promise<{event?:string|string[]}>}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-6 text-sm text-slate-600" role="status">กำลังโหลดข้อมูลรายการแข่งขัน...</div>}>
      <ScopedAwardsContent searchParams={searchParams}/>
    </Suspense>
  );
}
