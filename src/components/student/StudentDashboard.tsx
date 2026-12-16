interface StudentDashboardProps { studentIdCard: string; studentName: string; }
export default function StudentDashboard(_props: StudentDashboardProps) {
  return <section className="rounded-2xl border bg-white p-5 text-sm text-slate-700">
    <h2 className="font-bold">ภาพรวมกิจกรรมของฉัน</h2>
    <p className="mt-2">ยังไม่เปิดแสดงผลประเมินรายบุคคล รอระบบตรวจสอบบัญชีและประวัติตามปีการศึกษา</p>
  </section>;
}
