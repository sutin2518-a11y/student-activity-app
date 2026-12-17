import Link from "next/link";
import ClubMonitor from "../../club-monitor/page";

export default function AdminClubAttendancePage(){
  return <>
    <div className="mx-auto max-w-7xl px-3 pt-3 sm:px-5">
      <Link href="/teacher/club/summary" prefetch={false} className="inline-block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-blue-900">สรุปการเข้าร่วมรายบุคคล</Link>
    </div>
    <ClubMonitor/>
  </>;
}
