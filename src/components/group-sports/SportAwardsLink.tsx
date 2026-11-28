"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { CertificateContext } from "@/lib/group-sports/certificates";

type Props = { eventId: string; competitionId: string; email: string };

// A navigation shortcut only. Publication remains in the SQL 064 referee center.
export default function SportAwardsLink({ eventId, competitionId, email }: Props) {
  const [context, setContext] = useState<CertificateContext | null>(null);
  useEffect(() => {
    let active = true;
    setContext(null);
    if (email && competitionId) {
      void (async () => {
        try {
          const { data, error } = await supabase.rpc("sports_cert_context");
          if (active && !error && data?.competition_id === competitionId && Array.isArray(data.events)) {
            setContext(data as CertificateContext);
          }
        } catch { /* fail closed; no effect on match recording */ }
      })();
    }
    return () => { active = false; };
  }, [email, competitionId]);
  const event = context?.events.find(e => e.id === eventId);
  if (!event || !context || context.competition_id !== competitionId || !email ||
      !(context.role === "admin" || (context.role === "official" && event.can_record))) return null;
  return <div className="no-print flex flex-wrap items-center gap-3">
    <a href={`/group-sports/results/event?event=${encodeURIComponent(event.id)}`}
      className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#0755ce] bg-[#0755ce] px-4 py-2.5 text-sm font-bold !text-white shadow-sm transition-colors hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      บันทึกอันดับรางวัล / ออกเกียรติบัตร →
    </a>
    <span className="text-xs text-slate-600">{event.can_record ? "ตรวจสอบและยืนยันอันดับเฉพาะรายการนี้" : "ตรวจสอบผลได้ · ต้องได้รับมอบหมายสิทธิ์ประกาศอันดับก่อนบันทึก"}</span>
  </div>;
}
