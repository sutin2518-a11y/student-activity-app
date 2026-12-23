import Link from "next/link";

export default function SummaryCard({title,icon,detail,value,status,href,readOnly=false}: {
  title:string;icon:string;detail:string;value:string;status?:string;href:string;readOnly?:boolean;
}) {
  const content=<>

    <div className="flex items-start justify-between gap-2">
      <h3 className="text-base font-bold">{icon} {title}</h3>
      {!readOnly&&<span className="text-xl text-red-800" aria-hidden="true">›</span>}
    </div>
    <div>
      <p className="break-words text-xl font-extrabold text-emerald-900">{value}</p>
      {status && <p className="mt-1 text-sm font-semibold text-slate-800">{status}</p>}
      <p className="mt-2 text-xs leading-5 text-slate-600">{detail}</p>
    </div>
  </>;
  const cls="group flex min-h-44 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm";
  if(readOnly)return <div className={cls}>{content}</div>;
  return <Link href={href} prefetch={false} className={cls+" transition hover:border-red-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"}>{content}</Link>;
}
