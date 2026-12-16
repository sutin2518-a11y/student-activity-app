import Link from "next/link";
export default function AdminImports() {
  return <section className="space-y-3 rounded-2xl border bg-white p-5">
    <h2 className="font-bold">นำเข้าข้อมูลกิจกรรม</h2>
    <p className="text-sm text-amber-800">พักการนำเข้าแบบเดิมชั่วคราว รอ Secure Import API (SA-38B.3)</p>
    <div className="flex flex-wrap gap-2">
      <Link className="rounded-xl border p-2 text-sm" href="/admin/teachers">ทะเบียนครูกลาง</Link>
      <Link className="rounded-xl border p-2 text-sm" href="/admin/clubs">ทะเบียนชุมนุม</Link>
      <Link className="rounded-xl border p-2 text-sm" href="/admin/uniform">ทะเบียนเครื่องแบบ</Link>
    </div>
  </section>;
}
