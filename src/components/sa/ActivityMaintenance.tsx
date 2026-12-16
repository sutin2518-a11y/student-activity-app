import Link from "next/link";

export default function ActivityMaintenance({title, message, href, label}: {title:string;message:string;href:string;label:string}) {
  return <main className="min-h-[60vh] bg-slate-50 p-5 font-sans text-slate-800">
    <section className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
      <p className="text-xs font-semibold text-blue-700">STUDENT ACTIVITY · SA-38B.3A</p>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{message}</p>
      <Link href={href} className="inline-block rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white">{label}</Link>
    </section>
  </main>;
}
