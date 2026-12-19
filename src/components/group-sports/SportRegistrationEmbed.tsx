"use client";
import { bindRegistrationFrame } from "@/lib/group-sports/sports-dialog";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { RegistrationSport } from "@/lib/group-sports/registration-hub";
import type { AthleticsRegistrationReceipt } from "@/lib/group-sports/athletics-registration-receipt";

type SportRegistrationEmbedProps = {
  sport: RegistrationSport;
  title: string;
  /** Switch to the athletics multi-event form without navigating to the same page. */
  onOpenAthleticsSheet?: () => void;
  savedReceipt?: AthleticsRegistrationReceipt | null;
  onDismissReceipt?: () => void;
};

export default function SportRegistrationEmbed({ sport, title, onOpenAthleticsSheet, savedReceipt, onDismissReceipt }: SportRegistrationEmbedProps) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState(960);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (!event.data || event.data.type !== "ckw-sport-registration-height") return;

      const nextHeight = Number(event.data.height);
      if (!Number.isFinite(nextHeight)) return;
      setHeight(Math.max(760, Math.min(5600, Math.ceil(nextHeight) + 12)));
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    if (frame) return bindRegistrationFrame(frame);
  }, [sport]);

  const src = `/group-sports?section=registration&sport=${encodeURIComponent(sport)}&embed=1${sport === "athletics" && savedReceipt?.schoolId ? `&relay_school=${encodeURIComponent(savedReceipt.schoolId)}` : ""}`;

  return (
    <section className="overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 bg-blue-50 px-4 py-3 sm:px-5">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.16em] text-blue-700">PHAYAO GAMES 2026 · REGISTRATION</p>
          <h2 className="mt-1 text-lg font-black text-[#07123d]">ลงทะเบียนนักกีฬา · {title}</h2>
          <p className="mt-1 text-xs text-slate-600">แบบฟอร์มกลางของระบบกีฬากลุ่ม · ข้อมูลใบสมัครและรายชื่อนักกีฬาใช้ฐานข้อมูลเดิม</p>
        </div>
        {sport==='athletics'&&(onOpenAthleticsSheet
          ? <button type="button" onClick={onOpenAthleticsSheet} className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-100">สมัครหลายรายการ / ใบแยกประเภท →</button>
          : <Link href="/group-sports/athletics?tab=school-sheet" className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-100">สมัครหลายรายการ / ใบแยกประเภท →</Link>)}
        {sport==='athletics'&&<Link href="/group-sports/athletics/bulk" className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-800">นำเข้า Excel กรีฑาทั้งโรงเรียน →</Link>}
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
          ระบบบันทึกข้อมูลกลาง
        </span>
      </div>
      {sport === 'athletics' && savedReceipt && (
        <div role="status" aria-live="polite" className="mx-4 my-3 rounded-xl border-2 border-emerald-400 bg-emerald-50 p-4 text-sm text-emerald-950 sm:mx-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-base font-black">✓ บันทึกใบสมัครเดี่ยวสำเร็จ {savedReceipt.eventNames.length} รายการ</p>
              <p className="mt-1"><b>{savedReceipt.athleteName}</b> · {savedReceipt.schoolName}</p>
            </div>
            {onDismissReceipt && <button type="button" onClick={onDismissReceipt} className="rounded-lg border border-emerald-400 bg-white px-3 py-1.5 font-semibold hover:bg-emerald-100">ปิดข้อความ</button>}
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5">{savedReceipt.eventNames.map((name,index)=><li key={`${index}-${name}`}>{name}</li>)}</ul>
          <p className="mt-3 rounded-lg bg-white p-3 font-medium text-blue-900">ขั้นตอนต่อไป: ในฟอร์มด้านล่าง เลือก <b>รายการวิ่งผลัด</b> และ <b>โรงเรียนที่ถูกต้อง</b> จากนั้นกรอกสมาชิกทีมและบันทึกแยกตามกติกา ข้อมูลใบสมัครเดี่ยวที่บันทึกแล้วจะไม่หายไป</p>
        </div>
      )}
      <iframe
        ref={frameRef}
        key={sport}
        src={src}
        title={`แบบฟอร์มลงทะเบียนนักกีฬา ${title}`}
        loading="eager"
        scrolling="auto"
        className="block w-full border-0 bg-[#eaf5ed]"
        style={{ height: `${height}px` }}
      />
    </section>
  );
}
