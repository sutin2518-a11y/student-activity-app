"use client";

import { initialPath, openActivity } from "@/lib/ckw-perf/activity-open";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useActivitySession } from "./Session";

type Tab = "home" | "attendance" | "results" | "account";
type Tone = "blue" | "amber" | "green" | "sky" | "purple" | "pink" | "gold";
type AnnFilter = "ALL" | "EVENT" | "NEWS";

type MenuItem = {
  label: string;
  href: string;
  symbol: string;
  tone: Tone;
  image?: string;
  action?: "NEWS" | "EVENT";
};

type Announcement = {
  id: string;
  title: string;
  category: "EVENT" | "NEWS";
  event_date: string | null;
  location: string | null;
  detail: string | null;
  image_url: string | null;
  created_by: string | null;
  created_at: string;
};

type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

type ActivePeriod = { academicYear?: unknown; semester?: unknown; provisional?: unknown };

const cacheKey = "ckw-sa51-period";

function cachedPeriod(owner: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(cacheKey) ?? "null");
    if (
      saved?.owner === owner &&
      typeof saved.label === "string" &&
      saved.label.length < 80 &&
      saved.expires > Date.now() &&
      saved.expires <= Date.now() + 300000
    ) {
      return saved.label as string;
    }
  } catch {
    /* storage disabled */
  }
  return "";
}

const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

const THAI_DAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

function parseDetailWithEndDate(rawDetail: string | null): { endDate: string | null; cleanDetail: string } {
  if (!rawDetail) return { endDate: null, cleanDetail: "" };
  const match = rawDetail.match(/^\[END:(\d{4}-\d{2}-\d{2})\]\s*/);
  if (!match) return { endDate: null, cleanDetail: rawDetail };
  return { endDate: match[1], cleanDetail: rawDetail.slice(match[0].length) };
}

function formatThaiDateRange(startStr: string | null, endStr: string | null) {
  if (!startStr || !/^\d{4}-\d{2}-\d{2}$/.test(startStr)) return "";
  const [sy, sm, sd] = startStr.split("-").map(Number);
  if (!endStr || !/^\d{4}-\d{2}-\d{2}$/.test(endStr) || endStr <= startStr) {
    return `${sd} ${THAI_MONTHS_SHORT[sm - 1] ?? ""} ${sy + 543}`;
  }
  const [ey, em, ed] = endStr.split("-").map(Number);
  if (sy === ey && sm === em) {
    return `${sd}–${ed} ${THAI_MONTHS_SHORT[sm - 1] ?? ""} ${sy + 543}`;
  }
  if (sy === ey) {
    return `${sd} ${THAI_MONTHS_SHORT[sm - 1] ?? ""}–${ed} ${THAI_MONTHS_SHORT[em - 1] ?? ""} ${sy + 543}`;
  }
  return `${sd} ${THAI_MONTHS_SHORT[sm - 1] ?? ""} ${sy + 543}–${ed} ${THAI_MONTHS_SHORT[em - 1] ?? ""} ${ey + 543}`;
}

function countdownBadge(
  startStr: string | null,
  endStr: string | null
): { text: string; bg: string; color: string } | null {
  if (!startStr || !/^\d{4}-\d{2}-\d{2}$/.test(startStr)) return null;
  const nowBkk = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Bangkok" }));
  const todayUtc = Date.UTC(nowBkk.getFullYear(), nowBkk.getMonth(), nowBkk.getDate());
  const [sy, sm, sd] = startStr.split("-").map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const diffStart = Math.round((startUtc - todayUtc) / 86_400_000);
  if (endStr && /^\d{4}-\d{2}-\d{2}$/.test(endStr) && endStr >= startStr) {
    const [ey, em, ed] = endStr.split("-").map(Number);
    const endUtc = Date.UTC(ey, em - 1, ed);
    if (todayUtc >= startUtc && todayUtc <= endUtc) {
      return { text: "กำลังจัดกิจกรรม", bg: "#16a34a", color: "#ffffff" };
    }
    if (todayUtc > endUtc) {
      return { text: "ผ่านมาแล้ว", bg: "#94a3b8", color: "#ffffff" };
    }
  }
  if (diffStart === 0) return { text: "วันนี้!", bg: "#dc2626", color: "#ffffff" };
  if (diffStart > 0) return { text: `อีก ${diffStart} วัน`, bg: "#f59e0b", color: "#ffffff" };
  return { text: "ผ่านมาแล้ว", bg: "#94a3b8", color: "#ffffff" };
}

function toIsoDate(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function ThaiDateRangePicker({
  startDate,
  endDate,
  onChange,
}: {
  startDate: string;
  endDate: string;
  onChange: (start: string, end: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const now = new Date();
  const initialY = startDate ? Number(startDate.slice(0, 4)) : now.getFullYear();
  const initialM = startDate ? Number(startDate.slice(5, 7)) - 1 : now.getMonth();
  const [viewYear, setViewYear] = useState(initialY);
  const [viewMonth, setViewMonth] = useState(initialM);

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function pickDay(day: number) {
    const clicked = toIsoDate(viewYear, viewMonth, day);
    if (!startDate || (startDate && endDate)) {
      onChange(clicked, "");
    } else if (clicked === startDate) {
      onChange(clicked, "");
      setOpen(false);
    } else if (clicked < startDate) {
      onChange(clicked, "");
    } else {
      onChange(startDate, clicked);
    }
  }

  const displayLabel = formatThaiDateRange(startDate, endDate);

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          width: "100%",
          borderRadius: "10px",
          border: "1px solid #fda4af",
          background: "#ffffff",
          padding: "7px 8px",
          fontSize: "12px",
          fontWeight: displayLabel ? 700 : 400,
          color: displayLabel ? "#0f172a" : "#64748b",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "4px",
          cursor: "pointer",
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {displayLabel || "เลือกวันที่ / ช่วงวัน"}
        </span>
        <span aria-hidden="true">📅</span>
      </button>

      {open && (
        <div
          style={{
            marginTop: "6px",
            borderRadius: "14px",
            border: "1px solid #fda4af",
            background: "#ffffff",
            padding: "10px",
            boxShadow: "0 8px 20px rgba(136,19,55,0.14)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <button
              type="button"
              onClick={prevMonth}
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ‹
            </button>
            <strong style={{ fontSize: "12px", color: "#881337" }}>
              {THAI_MONTHS_FULL[viewMonth]} {viewYear + 543}
            </strong>
            <button
              type="button"
              onClick={nextMonth}
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ›
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px", textAlign: "center", marginBottom: "4px" }}>
            {THAI_DAYS.map((d) => (
              <span key={d} style={{ fontSize: "10px", fontWeight: 700, color: "#64748b" }}>
                {d}
              </span>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px" }}>
            {cells.map((day, idx) => {
              if (!day) return <span key={`empty-${idx}`} />;
              const iso = toIsoDate(viewYear, viewMonth, day);
              const isStart = iso === startDate;
              const isEnd = iso === endDate;
              const inRange = Boolean(startDate && endDate && iso > startDate && iso < endDate);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => pickDay(day)}
                  style={{
                    height: "30px",
                    borderRadius: "8px",
                    border: "none",
                    fontSize: "11px",
                    fontWeight: isStart || isEnd ? 800 : 600,
                    cursor: "pointer",
                    background: isStart || isEnd ? "#be123c" : inRange ? "#ffe4e6" : "transparent",
                    color: isStart || isEnd ? "#ffffff" : inRange ? "#9f1239" : "#0f172a",
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <p style={{ margin: "6px 0 0 0", fontSize: "10px", color: "#64748b", textAlign: "center" }}>
            แตะ 1 ครั้งเลือกวันเดียว · แตะวันเริ่มและวันสิ้นสุดเพื่อเลือกช่วงวัน
          </p>

          <div style={{ display: "flex", justifyContent: "space-between", gap: "6px", marginTop: "8px" }}>
            <button
              type="button"
              onClick={() => {
                onChange("", "");
                setOpen(false);
              }}
              style={{
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                padding: "4px 10px",
                fontSize: "11px",
                fontWeight: 700,
                color: "#475569",
                cursor: "pointer",
              }}
            >
              ล้าง
            </button>
            <button
              type="button"
              onClick={() => {
                const t = new Date();
                const iso = toIsoDate(t.getFullYear(), t.getMonth(), t.getDate());
                setViewYear(t.getFullYear());
                setViewMonth(t.getMonth());
                onChange(iso, "");
              }}
              style={{
                borderRadius: "8px",
                border: "1px solid #fecdd3",
                background: "#fff1f2",
                padding: "4px 10px",
                fontSize: "11px",
                fontWeight: 700,
                color: "#9f1239",
                cursor: "pointer",
              }}
            >
              วันนี้
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                borderRadius: "8px",
                border: "none",
                background: "#be123c",
                padding: "4px 12px",
                fontSize: "11px",
                fontWeight: 800,
                color: "#ffffff",
                cursor: "pointer",
              }}
            >
              ตกลง
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const IMG = {
  club: encodeURI("/images/ChatGPT Image Dec 24, 2026, 08_01_46 PM-1.webp"),
  uniform: encodeURI("/images/ChatGPT Image Dec 24, 2026, 08_01_47 PM-2.webp"),
  volunteer: encodeURI("/images/ChatGPT Image Dec 24, 2026, 08_01_48 PM-3.webp"),
  rotc: encodeURI("/images/ChatGPT Image Dec 24, 2026, 08_01_49 PM-4.webp"),
  myClass: encodeURI("/images/ChatGPT Image Dec 24, 2026, 08_01_51 PM-5.webp"),
  register: encodeURI("/images/ChatGPT Image Dec 24, 2026, 09_04_58 PM-2.webp"),
  news: encodeURI("/images/ChatGPT Image Dec 24, 2026, 09_04_56 PM-1.webp"),
  calendar: encodeURI("/images/ChatGPT Image Dec 24, 2026, 09_05_00 PM-4.webp"),
  evalClub: encodeURI("/images/ChatGPT Image Dec 24, 2026, 08_01_53 PM-7.webp"),
  evalUniform: encodeURI("/images/ChatGPT Image Dec 24, 2026, 08_01_54 PM-8.webp"),
  evalVolunteer: encodeURI("/images/ChatGPT Image Dec 24, 2026, 08_01_55 PM-9.webp"),
};

const teacherCore: MenuItem[] = [
  { label: "ชุมนุม", href: "/ckw-activity/work/club", symbol: "👥", tone: "blue", image: IMG.club },
  { label: "ลูกเสือ เนตรนารี", href: "/ckw-activity/work/uniform", symbol: "⚜️", tone: "amber", image: IMG.uniform },
  { label: "เพื่อสังคมฯ", href: "/ckw-activity/work/volunteer", symbol: "🌱", tone: "green", image: IMG.volunteer },
  { label: "นศท.", href: "/ckw-activity/work/rotc", symbol: "🛡️", tone: "sky", image: IMG.rotc },
  { label: "ห้องของฉัน", href: "/ckw-activity/work/my-class", symbol: "🏫", tone: "purple", image: IMG.myClass },
  { label: "ลงทะเบียนกิจกรรม", href: "/ckw-activity/register", symbol: "📋", tone: "amber", image: IMG.register },
  { label: "ประกาศ/ข่าวสาร", href: "#ckw-announcements", symbol: "📢", tone: "pink", image: IMG.news, action: "NEWS" },
  { label: "ปฏิทินกิจกรรม", href: "#ckw-announcements", symbol: "📅", tone: "green", image: IMG.calendar, action: "EVENT" },
];

const teacherEval: MenuItem[] = [
  { label: "ประเมินชุมนุม", href: "/ckw-activity/work/club-evaluation", symbol: "📋", tone: "blue", image: IMG.evalClub },
  { label: "ประเมินเครื่องแบบ", href: "/ckw-activity/work/uniform-evaluation", symbol: "🎓", tone: "pink", image: IMG.evalUniform },
  { label: "ประเมินเพื่อสังคมฯ", href: "/ckw-activity/work/volunteer-evaluation", symbol: "🤝", tone: "green", image: IMG.evalVolunteer },
];

const adminCore: MenuItem[] = [
  { label: "ติดตามชุมนุม", href: "/ckw-activity/work/club-monitor", symbol: "👥", tone: "blue", image: IMG.club },
  { label: "ลูกเสือ เนตรนารี", href: "/ckw-activity/work/uniform", symbol: "⚜️", tone: "amber", image: IMG.uniform },
  { label: "เพื่อสังคมฯ", href: "/ckw-activity/work/volunteer", symbol: "🌱", tone: "green", image: IMG.volunteer },
  { label: "นศท.", href: "/ckw-activity/work/rotc", symbol: "🛡️", tone: "sky", image: IMG.rotc },
  { label: "ห้องของฉัน", href: "/ckw-activity/work/my-class", symbol: "🏫", tone: "purple", image: IMG.myClass },
  { label: "ลงทะเบียนกิจกรรม", href: "/ckw-activity/register", symbol: "📋", tone: "amber", image: IMG.register },
  { label: "ประกาศ/ข่าวสาร", href: "#ckw-announcements", symbol: "📢", tone: "pink", image: IMG.news, action: "NEWS" },
  { label: "ปฏิทินกิจกรรม", href: "#ckw-announcements", symbol: "📅", tone: "green", image: IMG.calendar, action: "EVENT" },
];

const adminReports: MenuItem[] = [
  { label: "ผลประเมินชุมนุม", href: "/ckw-activity/work/admin-club-evaluation", symbol: "✅", tone: "blue", image: IMG.evalClub },
  { label: "ประเมินเครื่องแบบ", href: "/ckw-activity/work/uniform-evaluation", symbol: "🎓", tone: "pink", image: IMG.evalUniform },
  { label: "รายงานเพื่อสังคมฯ", href: "/ckw-activity/work/admin-volunteer-reports", symbol: "📑", tone: "green", image: IMG.evalVolunteer },
];

const studentCore: MenuItem[] = [
  { label: "ชุมนุม", href: "/ckw-activity/work/student-club", symbol: "👥", tone: "blue", image: IMG.club },
  { label: "ลูกเสือ เนตรนารี", href: "/student/uniform", symbol: "⚜️", tone: "amber", image: IMG.uniform },
  { label: "เพื่อสังคมฯ", href: "/ckw-activity/work/student-volunteer", symbol: "🌱", tone: "green", image: IMG.volunteer },
  { label: "นศท.", href: "/ckw-activity/work/rotc", symbol: "🛡️", tone: "sky", image: IMG.rotc },
  { label: "ภาพรวมของฉัน", href: "/ckw-activity/work/student-home", symbol: "📊", tone: "purple", image: IMG.myClass },
  { label: "ลงทะเบียนกิจกรรม", href: "/ckw-activity/register", symbol: "📋", tone: "amber", image: IMG.register },
  { label: "ประกาศ/ข่าวสาร", href: "#ckw-announcements", symbol: "📢", tone: "pink", image: IMG.news, action: "NEWS" },
  { label: "ปฏิทินกิจกรรม", href: "#ckw-announcements", symbol: "📅", tone: "green", image: IMG.calendar, action: "EVENT" },
];

const tileStyles: Record<Tone, { bg: string; border: string; shadow: string }> = {
  blue: { bg: "linear-gradient(180deg, #ffffff 0%, #eff6ff 58%, #93c5fd 100%)", border: "1.5px solid #60a5fa", shadow: "0 4px 10px rgba(59,130,246,0.16)" },
  amber: { bg: "linear-gradient(180deg, #ffffff 0%, #fffbeb 58%, #fcd34d 100%)", border: "1.5px solid #fbbf24", shadow: "0 4px 10px rgba(245,158,11,0.16)" },
  green: { bg: "linear-gradient(180deg, #ffffff 0%, #f0fdf4 58%, #86efac 100%)", border: "1.5px solid #4ade80", shadow: "0 4px 10px rgba(34,197,94,0.16)" },
  sky: { bg: "linear-gradient(180deg, #ffffff 0%, #f0f9ff 58%, #7dd3fc 100%)", border: "1.5px solid #38bdf8", shadow: "0 4px 10px rgba(14,165,233,0.16)" },
  purple: { bg: "linear-gradient(180deg, #ffffff 0%, #faf5ff 58%, #e9d5ff 100%)", border: "1.5px solid #c084fc", shadow: "0 4px 10px rgba(168,85,247,0.16)" },
  pink: { bg: "linear-gradient(180deg, #ffffff 0%, #fdf2f8 58%, #fbcfe8 100%)", border: "1.5px solid #f472b6", shadow: "0 4px 10px rgba(236,72,153,0.16)" },
  gold: { bg: "linear-gradient(135deg, #fef08a 0%, #facc15 55%, #f59e0b 100%)", border: "2px solid #f59e0b", shadow: "0 6px 14px rgba(245,158,11,0.28)" },
};

function NavIcon({ name, active }: { name: "home" | "calendar" | "grad" | "user" | "club" | "leaf"; active?: boolean }) {
  const fill = active ? "#ffffff" : "#2e1f5e";
  if (name === "home") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill={fill} aria-hidden="true">
        <path d="M12 3.2 3 10.6V21h6.2v-6.2h5.6V21H21V10.6L12 3.2Z" />
      </svg>
    );
  }
  if (name === "calendar") {
    return (
      <svg width="21" height="21" viewBox="0 0 24 24" fill={fill} aria-hidden="true">
        <path d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1.5A2.5 2.5 0 0 1 22 6.5v13A2.5 2.5 0 0 1 19.5 22h-15A2.5 2.5 0 0 1 2 19.5v-13A2.5 2.5 0 0 1 4.5 4H6V3a1 1 0 0 1 1-1Zm12.5 7h-15v10.5c0 .28.22.5.5.5h14a.5.5 0 0 0 .5-.5V9ZM7 11h2.5v2.5H7V11Zm4 0h2.5v2.5H11V11Zm4 0h2.5v2.5H15V11Zm-8 4h2.5v2.5H7V15Zm4 0h2.5v2.5H11V15Z" />
      </svg>
    );
  }
  if (name === "grad") {
    return (
      <svg width="23" height="23" viewBox="0 0 24 24" fill={fill} aria-hidden="true">
        <path d="M12 3 1 9l11 6 9-4.91V17h2V9L12 3Zm-6.5 9.8V17c0 2 3 3.5 6.5 3.5s6.5-1.5 6.5-3.5v-4.2L12 16.4l-6.5-3.6Z" />
      </svg>
    );
  }
  if (name === "club") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill={fill} aria-hidden="true">
        <path d="M16 11a3 3 0 1 0-2.99-3A3 3 0 0 0 16 11ZM8 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm0 2c-2.67 0-8 1.34-8 4v2.5h16V17c0-2.66-5.33-4-8-4Zm8 0c-.3 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45v3h6V17c0-2.66-4.33-4-7-4Z" />
      </svg>
    );
  }
  if (name === "leaf") {
    return (
      <svg width="21" height="21" viewBox="0 0 24 24" fill={fill} aria-hidden="true">
        <path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66.95-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8Z" />
      </svg>
    );
  }
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill={fill} aria-hidden="true">
      <path d="M12 12a4.5 4.5 0 1 0-4.5-4.5A4.5 4.5 0 0 0 12 12Zm0 2.2c-4.1 0-7.5 2.1-7.5 4.8V21h15v-2c0-2.7-3.4-4.8-7.5-4.8Z" />
    </svg>
  );
}

function GlossyTile({
  item,
  offline,
  onQuickJump,
}: {
  item: MenuItem;
  offline: boolean;
  onQuickJump?: (kind: "NEWS" | "EVENT") => void;
}) {
  const { account, userId } = useActivitySession();
  const [intent, setIntent] = useState(false);

  const start = () => {
    if (offline || account?.role !== "teacher") return;
    const path = initialPath(item.href);
    if (!path) return;
    void supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (session && session.user.id === userId) return openActivity(session.access_token, path);
      })
      .catch(() => {});
  };

  const style = tileStyles[item.tone];

  if (item.action && onQuickJump) {
    return (
      <button
        type="button"
        aria-label={item.label}
        onClick={() => onQuickJump(item.action!)}
        style={{
          borderRadius: "16px",
          overflow: "hidden",
          boxShadow: style.shadow,
          display: "block",
          position: "relative",
          aspectRatio: "1 / 0.98",
          background: "#ffffff",
          padding: 0,
          border: "none",
          cursor: "pointer",
          transition: "transform 0.12s ease",
        }}
        className="active:scale-95"
      >
        {item.image ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={item.image}
            alt={item.label}
            style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.04)", display: "block" }}
          />
        ) : (
          <span>{item.symbol}</span>
        )}
      </button>
    );
  }

  if (item.image) {
    return (
      <Link
        href={item.href}
        onClick={start}
        prefetch={intent && !offline ? null : false}
        onMouseEnter={() => setIntent(true)}
        onFocus={() => setIntent(true)}
        onTouchStart={() => setIntent(true)}
        aria-label={item.label}
        style={{
          borderRadius: "16px",
          overflow: "hidden",
          boxShadow: style.shadow,
          display: "block",
          position: "relative",
          aspectRatio: "1 / 0.98",
          background: "#ffffff",
          opacity: offline ? 0.6 : 1,
          transition: "transform 0.12s ease",
        }}
        className="active:scale-95"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.image}
          alt={item.label}
          style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.04)", display: "block" }}
        />
      </Link>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={start}
      prefetch={intent && !offline ? null : false}
      onMouseEnter={() => setIntent(true)}
      onFocus={() => setIntent(true)}
      onTouchStart={() => setIntent(true)}
      aria-label={item.label}
      style={{
        background: style.bg,
        border: style.border,
        boxShadow: style.shadow,
        borderRadius: "16px",
        aspectRatio: "1 / 0.98",
        padding: "8px 4px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        textAlign: "center",
        opacity: offline ? 0.6 : 1,
      }}
      className="active:scale-95"
    >
      <span style={{ fontSize: "26px", lineHeight: 1.1, marginTop: "6px" }} aria-hidden="true">
        {item.symbol}
      </span>
      <span
        style={{
          fontSize: "11px",
          fontWeight: 800,
          color: "#0f172a",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          maxWidth: "100%",
        }}
      >
        {item.label}
      </span>
    </Link>
  );
}

function RibbonSection({
  icon,
  title,
  items,
  cols,
  offline,
  onSeeAll,
  onQuickJump,
}: {
  icon: string;
  title: string;
  items: MenuItem[];
  cols: 3 | 4;
  offline: boolean;
  onSeeAll?: () => void;
  onQuickJump?: (kind: "NEWS" | "EVENT") => void;
}) {
  return (
    <section
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: "24px",
        border: "1px solid rgba(255,255,255,0.95)",
        background: "rgba(255,255,255,0.96)",
        paddingBottom: "16px",
        boxShadow: "0 8px 24px rgba(136,19,55,0.09)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "14px",
          paddingRight: "14px",
        }}
      >
        <div
          style={{
            background: "linear-gradient(90deg, #881337 0%, #be123c 80%, #e11d48 100%)",
            color: "#ffffff",
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 16px",
            borderTopLeftRadius: "24px",
            borderBottomRightRadius: "18px",
            boxShadow: "0 2px 8px rgba(136,19,55,0.22)",
          }}
        >
          <span aria-hidden="true" style={{ fontSize: "14px" }}>
            {icon}
          </span>
          <h2 style={{ fontSize: "12px", fontWeight: 800, margin: 0 }}>{title}</h2>
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            style={{
              borderRadius: "9999px",
              border: "1px solid #fbcfe8",
              background: "#fdf2f8",
              padding: "3px 10px",
              fontSize: "11px",
              fontWeight: 700,
              color: "#9f1239",
            }}
          >
            ดูทั้งหมด ›
          </button>
        )}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gap: "10px",
          padding: "0 14px",
          position: "relative",
          zIndex: 1,
        }}
      >
        {items.map((item) => (
          <GlossyTile key={item.href + item.label} item={item} offline={offline} onQuickJump={onQuickJump} />
        ))}
      </div>
    </section>
  );
}

export default function CkwActivityPage() {
  const { account, refresh, userId, tick } = useActivitySession();
  const [tab, setTab] = useState<Tab>("home");
  const [previewStudent, setPreviewStudent] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [installInfo, setInstallInfo] = useState(false);
  const seenTick = useRef(tick);
  const [period, setPeriod] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const installRef = useRef<InstallPromptEvent | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [annLoading, setAnnLoading] = useState(false);
  const [annFilter, setAnnFilter] = useState<AnnFilter>("ALL");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [savingAnn, setSavingAnn] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [annError, setAnnError] = useState("");
  const [fTitle, setFTitle] = useState("");
  const [fCategory, setFCategory] = useState<"EVENT" | "NEWS">("EVENT");
  const [fDate, setFDate] = useState("");
  const [fEndDate, setFEndDate] = useState("");
  const [fLocation, setFLocation] = useState("");
  const [fDetail, setFDetail] = useState("");
  const [fImage, setFImage] = useState("");

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine);
    const updateInstalled = () =>
      setInstalled(
        window.matchMedia("(display-mode: standalone)").matches ||
          ("standalone" in navigator &&
            (navigator as Navigator & { standalone?: boolean }).standalone === true)
      );
    const onInstall = (event: Event) => {
      event.preventDefault();
      installRef.current = event as InstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      installRef.current = null;
      setCanInstall(false);
      setInstalled(true);
    };
    updateConnection();
    updateInstalled();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator && window.location.protocol === "https:") {
      void navigator.serviceWorker
        .register("/ckw-activity-sw.js", { scope: "/ckw-activity" })
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!account?.role || !userId) return;
    const owner = userId + "-" + account.role;
    const prior = cachedPeriod(owner);
    const force = seenTick.current !== tick;
    seenTick.current = tick;
    if (!force && prior) {
      const show = setTimeout(() => setPeriod(prior), 0);
      return () => clearTimeout(show);
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session || session.user.id !== userId || controller.signal.aborted) return;
        const r = await fetch("/api/sa49/academic-calendar?view=period", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!r.ok) return;
        const body: { active?: ActivePeriod } = await r.json();
        if (controller.signal.aborted) return;
        const year = body.active?.academicYear;
        const semester = body.active?.semester;
        if (typeof year === "string" && /^25\d{2}$/.test(year) && (semester === 1 || semester === 2)) {
          const label = `ภาคเรียน ${semester}/${year}${body.active?.provisional ? " (ประมาณการ)" : ""}`;
          setPeriod(label);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ owner, label, expires: Date.now() + 300000 }));
          } catch {
            /* storage disabled */
          }
        }
      } catch {
        /* noncritical */
      }
    })();
    return () => controller.abort();
  }, [account?.role, userId, tick]);

  const loadAnnouncements = useCallback(async () => {
    if (!account?.role || !userId) return;
    setAnnLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch("/api/ckw-activity/announcements", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      if (!res.ok) return;
      const body = (await res.json().catch(() => null)) as { items?: Announcement[] } | null;
      if (body?.items) setAnnouncements(body.items);
    } catch {
      /* noncritical */
    } finally {
      setAnnLoading(false);
    }
  }, [account?.role, userId]);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements, tick]);

  const role = account?.role;
  const teacher = role === "teacher";
  const admin = role === "admin";
  const isStudent = role === "student";
  const viewAsStudent = isStudent || (admin && previewStudent);
  const roleTitle = viewAsStudent
    ? admin
      ? "นักเรียน (พรีวิว)"
      : "นักเรียน"
    : admin
    ? "ผู้ดูแลระบบ"
    : teacher
    ? "คุณครู"
    : "ผู้ใช้งาน";
  const initialChar = account?.name?.trim().charAt(0) || "C";

  const visibleAnnouncements = announcements.filter(
    (item) => annFilter === "ALL" || item.category === annFilter
  );

  function jumpToAnnouncements(kind: "NEWS" | "EVENT") {
    setTab("home");
    setAnnFilter(kind);
    setTimeout(() => {
      document.getElementById("ckw-announcements")?.scrollIntoView({ behavior: "smooth" });
    }, 60);
  }

  function resetAnnForm() {
    setEditingAnnId(null);
    setFTitle("");
    setFCategory("EVENT");
    setFDate("");
    setFEndDate("");
    setFLocation("");
    setFDetail("");
    setFImage("");
    setAnnError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function startEditAnnouncement(item: Announcement) {
    const { endDate, cleanDetail } = parseDetailWithEndDate(item.detail);
    setEditingAnnId(item.id);
    setFCategory(item.category);
    setFTitle(item.title);
    setFDate(item.event_date ?? "");
    setFEndDate(endDate ?? "");
    setFLocation(item.location ?? "");
    setFDetail(cleanDetail);
    setFImage(item.image_url ?? "");
    setAnnError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    setShowAddForm(true);
    setTimeout(() => {
      document.getElementById("ckw-announcements")?.scrollIntoView({ behavior: "smooth" });
    }, 40);
  }

  async function handleUploadCoverImage(file: File | null) {
    if (!file || uploadingImg) return;
    setAnnError("");

    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
      setAnnError("รองรับเฉพาะไฟล์รูปภาพ JPG, PNG, WebP หรือ GIF เท่านั้น");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAnnError("ขนาดรูปภาพต้องไม่เกิน 5 MB");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setUploadingImg(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("กรุณาเข้าสู่ระบบใหม่");

      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/ckw-activity/announcements/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: formData,
      });
      const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!res.ok || !body?.url) {
        throw new Error(body?.error || "อัปโหลดรูปภาพไม่สำเร็จ");
      }
      setFImage(body.url);
    } catch (err) {
      setAnnError(err instanceof Error ? err.message : "อัปโหลดรูปภาพไม่สำเร็จ");
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSaveAnnouncement(e: FormEvent) {
    e.preventDefault();
    if (savingAnn || uploadingImg || !fTitle.trim()) return;
    setSavingAnn(true);
    setAnnError("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const trimmedDetail = fDetail.trim();
      const packedDetail =
        fDate && fEndDate && fEndDate > fDate
          ? `[END:${fEndDate}]${trimmedDetail ? " " + trimmedDetail : ""}`
          : trimmedDetail || null;

      const isEdit = Boolean(editingAnnId);
      const res = await fetch("/api/ckw-activity/announcements", {
        method: isEdit ? "PATCH" : "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...(isEdit ? { id: editingAnnId } : {}),
          title: fTitle.trim(),
          category: fCategory,
          event_date: fDate || null,
          location: fLocation.trim() || null,
          detail: packedDetail,
          image_url: fImage.trim() || null,
        }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error || (isEdit ? "แก้ไขประกาศไม่สำเร็จ" : "เพิ่มประกาศไม่สำเร็จ"));
      resetAnnForm();
      setShowAddForm(false);
      await loadAnnouncements();
    } catch (err) {
      setAnnError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSavingAnn(false);
    }
  }

  async function handleDeleteAnnouncement(id: string) {
    if (!window.confirm("ต้องการลบประกาศนี้ใช่หรือไม่?")) return;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch(`/api/ckw-activity/announcements?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        if (editingAnnId === id) {
          resetAnnForm();
          setShowAddForm(false);
        }
        setAnnouncements((prev) => prev.filter((x) => x.id !== id));
      }
    } catch {
      /* ignore */
    }
  }

  async function installApp() {
    const pending = installRef.current;
    if (!pending) {
      setInstallInfo((v) => !v);
      return;
    }
    try {
      await pending.prompt();
      await pending.userChoice;
    } catch {
      setInstallInfo(true);
    } finally {
      installRef.current = null;
      setCanInstall(false);
    }
  }

  async function signOut() {
    if (signingOut) return;
    try {
      sessionStorage.removeItem(cacheKey);
    } catch {
      /* storage disabled */
    }
    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.assign("/ckw-activity");
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <main style={{ minHeight: "100dvh", background: "#e2e8f0", color: "#0f172a" }}>
      <div
        style={{
          margin: "0 auto",
          display: "flex",
          minHeight: "100dvh",
          maxWidth: "480px",
          flexDirection: "column",
          background: "linear-gradient(180deg, #fdf2f8 0%, #f5f3ff 52%, #fce7f3 100%)",
          boxShadow: "0 0 24px rgba(15,23,42,0.08)",
        }}
      >
        {/* ==================== TOP HEADER ==================== */}
        <header
          style={{
            position: "relative",
            overflow: "hidden",
            borderBottomLeftRadius: "28px",
            borderBottomRightRadius: "28px",
            background: "linear-gradient(135deg, #881337 0%, #be123c 55%, #db2777 100%)",
            color: "#ffffff",
            padding: "max(1rem, env(safe-area-inset-top)) 16px 42px 16px",
            boxShadow: "0 6px 16px rgba(136,19,55,0.22)",
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              width: "62%",
              backgroundImage: "url('/images/banner.jpg')",
              backgroundSize: "cover",
              backgroundPosition: "right center",
              opacity: 1,
              WebkitMaskImage:
                "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.85) 22%, #000 32%, #000 100%)",
              maskImage:
                "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.85) 22%, #000 32%, #000 100%)",
              pointerEvents: "none",
            }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 400 28"
            preserveAspectRatio="none"
            style={{ position: "absolute", bottom: 0, left: 0, width: "100%", height: "18px", pointerEvents: "none" }}
          >
            <path d="M0,18 Q120,0 240,16 T400,8 L400,28 L0,28 Z" fill="#f59e0b" fillOpacity="0.55" />
          </svg>

          <div
            style={{
              position: "relative",
              zIndex: 10,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
              <div
                style={{
                  flexShrink: 0,
                  borderRadius: "9999px",
                  background: "#ffffff",
                  padding: "2px",
                  border: "2px solid #fcd34d",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                }}
              >
                <Image
                  src="/ckw-activity/icon-192.png"
                  alt="ตราโรงเรียนเชียงคำวิทยาคม"
                  width={44}
                  height={44}
                  priority
                  style={{ borderRadius: "9999px", display: "block" }}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <h1
                  style={{
                    margin: 0,
                    fontSize: "21px",
                    fontWeight: 900,
                    fontStyle: "italic",
                    letterSpacing: "-0.02em",
                    textShadow: "0 2px 6px rgba(0,0,0,0.25)",
                  }}
                >
                  <span style={{ color: "#ffffff" }}>CKW </span>
                  <span style={{ color: "#fde047" }}>Activity</span>
                </h1>
                <p
                  style={{
                    margin: 0,
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "11px",
                    fontWeight: 600,
                    color: "#fff1f2",
                    textShadow: "0 1px 3px rgba(0,0,0,0.3)",
                  }}
                >
                  <span
                    style={{
                      display: "inline-block",
                      width: "8px",
                      height: "8px",
                      borderRadius: "9999px",
                      background: online ? "#4ade80" : "#fcd34d",
                    }}
                  />
                  <span>โรงเรียนเชียงคำวิทยาคม</span>
                </p>
              </div>
            </div>

            {role && (
              <button
                type="button"
                aria-label="เมนูเพิ่มเติม"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                style={{
                  width: "40px",
                  height: "40px",
                  flexShrink: 0,
                  borderRadius: "12px",
                  border: "1px solid rgba(255,255,255,0.45)",
                  background: "linear-gradient(135deg, #be123c 0%, #881337 100%)",
                  color: "#ffffff",
                  fontSize: "18px",
                  fontWeight: 700,
                  boxShadow: "0 3px 10px rgba(0,0,0,0.25)",
                }}
              >
                {menuOpen ? "✕" : "☰"}
              </button>
            )}
          </div>

          {menuOpen && role && (
            <div
              style={{
                position: "relative",
                zIndex: 20,
                marginTop: "12px",
                borderRadius: "16px",
                background: "rgba(0,0,0,0.45)",
                padding: "8px",
                fontSize: "12px",
                display: "flex",
                flexDirection: "column",
                gap: "4px",
              }}
            >
              <Link
                href={admin ? "/admin" : teacher ? "/teacher" : "/student"}
                prefetch={false}
                onClick={() => setMenuOpen(false)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "10px",
                  color: "#ffffff",
                  fontWeight: 600,
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>💻 เปิดเว็บไซต์ระบบหลัก</span>
                <span>↗</span>
              </Link>
              {admin && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewStudent((v) => !v);
                      setTab("home");
                      setMenuOpen(false);
                    }}
                    style={{ padding: "8px 12px", borderRadius: "10px", color: "#fde047", fontWeight: 700, textAlign: "left" }}
                  >
                    {previewStudent ? "← กลับมุมมองแอดมิน" : "👁️ สลับดูมุมมองนักเรียน"}
                  </button>
                  <Link
                    href="/admin/registration-links"
                    prefetch={false}
                    onClick={() => setMenuOpen(false)}
                    style={{
                      padding: "8px 12px",
                      borderRadius: "10px",
                      color: "#ffffff",
                      fontWeight: 600,
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>📝 จัดการลิงก์ลงทะเบียนกิจกรรม</span>
                    <span>↗</span>
                  </Link>
                </>
              )}
              {!installed && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void installApp();
                  }}
                  style={{ padding: "8px 12px", borderRadius: "10px", color: "#ffffff", fontWeight: 600, textAlign: "left" }}
                >
                  📲 {canInstall ? "ติดตั้งแอปบนมือถือ" : "วิธีเพิ่มแอปลงหน้าจอโฮม"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  refresh();
                }}
                style={{ padding: "8px 12px", borderRadius: "10px", color: "#ffffff", fontWeight: 600, textAlign: "left" }}
              >
                ↻ รีเฟรชสิทธิ์และปีการศึกษา
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void signOut()}
                style={{ padding: "8px 12px", borderRadius: "10px", color: "#fecdd3", fontWeight: 600, textAlign: "left" }}
              >
                🚪 {signingOut ? "กำลังออกจากระบบ…" : "ออกจากระบบ"}
              </button>
            </div>
          )}
        </header>

        {/* ==================== BODY CONTENT ==================== */}
        <div
          style={{
            position: "relative",
            zIndex: 10,
            marginTop: "-26px",
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: "14px",
            padding: "0 14px 108px 14px",
          }}
        >
          {account === undefined ? (
            <section
              role="status"
              aria-label="กำลังเปิดเมนู"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                borderRadius: "24px",
                background: "#ffffff",
                padding: "14px",
                boxShadow: "0 6px 20px rgba(136,19,55,0.10)",
              }}
            >
              <div className="h-12 w-12 animate-pulse rounded-full bg-slate-200" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
              </div>
            </section>
          ) : !role ? (
            <section
              style={{
                borderRadius: "24px",
                background: "#ffffff",
                padding: "24px",
                textAlign: "center",
                boxShadow: "0 6px 20px rgba(136,19,55,0.10)",
              }}
              className="space-y-3"
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-2xl">
                🔐
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">เข้าสู่ระบบ CKW Activity</h2>
              <p className="text-xs leading-5 text-slate-500">ใช้บัญชี Google Workspace ของโรงเรียนเชียงคำวิทยาคม</p>
              {account?.note && (
                <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900">{account.note}</p>
              )}
              <Link
                prefetch={false}
                href="/login?activity=ckw.activity"
                style={{ background: "linear-gradient(135deg, #be123c 0%, #881337 100%)" }}
                className="block rounded-full py-3 text-sm font-bold text-white shadow-md"
              >
                เข้าสู่ระบบด้วยบัญชีโรงเรียน
              </Link>
              <button type="button" className="text-xs font-semibold text-rose-800 underline" onClick={refresh}>
                ตรวจสอบสิทธิ์อีกครั้ง
              </button>
            </section>
          ) : (
            <>
              {/* การ์ดโปรไฟล์ */}
              <section
                style={{
                  position: "relative",
                  overflow: "hidden",
                  borderRadius: "24px",
                  border: "1px solid #ffffff",
                  background: "#ffffff",
                  padding: "12px 14px",
                  boxShadow: "0 6px 20px rgba(136,19,55,0.10)",
                }}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 160 64"
                  style={{ position: "absolute", bottom: 0, right: 0, width: "145px", height: "58px", pointerEvents: "none" }}
                >
                  <path d="M0,64 Q75,54 160,26 L160,64 Z" fill="#f59e0b" fillOpacity="0.4" />
                  <path d="M25,64 Q100,56 160,38 L160,64 Z" fill="#be123c" fillOpacity="0.88" />
                  <circle cx="132" cy="18" r="4" fill="#be123c" fillOpacity="0.7" />
                  <path d="M126,24 L134,24 L139,34 L134,36 L131,29 L126,38 L122,36 Z" fill="#be123c" fillOpacity="0.7" />
                  <circle cx="110" cy="24" r="3.2" fill="#e11d48" fillOpacity="0.55" />
                  <path d="M105,29 L112,29 L116,37 L112,38 L109,33 L105,40 L102,38 Z" fill="#e11d48" fillOpacity="0.55" />
                  <circle cx="92" cy="30" r="2.5" fill="#f43f5e" fillOpacity="0.4" />
                  <path d="M88,34 L94,34 L97,40 L94,41 L91,37 L88,43 L86,41 Z" fill="#f43f5e" fillOpacity="0.4" />
                </svg>

                <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: "12px" }}>
                  <div
                    style={{
                      width: "46px",
                      height: "46px",
                      flexShrink: 0,
                      borderRadius: "9999px",
                      background: "linear-gradient(135deg, #e11d48 0%, #881337 100%)",
                      color: "#ffffff",
                      fontSize: "18px",
                      fontWeight: 800,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow: "0 4px 10px rgba(190,18,60,0.28)",
                    }}
                  >
                    {initialChar}
                  </div>
                  <div style={{ minWidth: 0, flex: 1, paddingRight: "32px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
                      <span
                        style={{
                          borderRadius: "9999px",
                          background: viewAsStudent ? "#dcfce7" : "#fce7f3",
                          color: viewAsStudent ? "#166534" : "#9f1239",
                          padding: "2px 10px",
                          fontSize: "10px",
                          fontWeight: 800,
                        }}
                      >
                        {roleTitle}
                      </span>
                      {period && (
                        <span
                          style={{
                            borderRadius: "9999px",
                            background: "#dbeafe",
                            color: "#1e3a8a",
                            padding: "2px 10px",
                            fontSize: "10px",
                            fontWeight: 700,
                          }}
                        >
                          {period}
                        </span>
                      )}
                      {admin && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewStudent((v) => !v);
                            setTab("home");
                          }}
                          style={{
                            borderRadius: "9999px",
                            border: previewStudent ? "1px solid #881337" : "1px solid #f59e0b",
                            background: previewStudent ? "#881337" : "#fffbeb",
                            color: previewStudent ? "#ffffff" : "#92400e",
                            padding: "2px 10px",
                            fontSize: "10px",
                            fontWeight: 800,
                            cursor: "pointer",
                          }}
                        >
                          {previewStudent ? "← กลับมุมมองแอดมิน" : "👁️ ดูมุมมองนักเรียน"}
                        </button>
                      )}
                    </div>
                    <h2
                      style={{
                        margin: "4px 0 0 0",
                        fontSize: "15px",
                        fontWeight: 800,
                        color: "#0f172a",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {account.name}
                    </h2>
                  </div>
                </div>
              </section>

              {!online && (
                <div
                  role="status"
                  style={{
                    borderRadius: "16px",
                    border: "1px solid #fcd34d",
                    background: "#fffbeb",
                    padding: "10px 14px",
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#78350f",
                  }}
                >
                  ⚠️ ออฟไลน์ — กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนบันทึกข้อมูล
                </div>
              )}

              {installInfo && !installed && (
                <div
                  style={{
                    borderRadius: "16px",
                    border: "1px solid #fbcfe8",
                    background: "#ffffff",
                    padding: "12px 14px",
                    fontSize: "12px",
                    color: "#334155",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                    <span>📲 วิธีติดตั้งแอปบนหน้าจอมือถือ</span>
                    <button type="button" onClick={() => setInstallInfo(false)}>
                      ✕
                    </button>
                  </div>
                  <p style={{ margin: "6px 0 0 0", lineHeight: 1.5 }}>
                    • <strong>iPhone/iPad:</strong> Safari → ปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม
                    <br />• <strong>Android:</strong> Chrome → เมนู ⋮ → ติดตั้งแอป
                  </p>
                </div>
              )}

              {/* ==================== MAIN TAB VIEWS ==================== */}
              {tab === "account" ? (
                <section
                  style={{
                    borderRadius: "24px",
                    background: "#ffffff",
                    padding: "16px",
                    boxShadow: "0 8px 24px rgba(136,19,55,0.08)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>บัญชีและการตั้งค่า</h2>
                  <Link
                    href={admin ? "/admin" : teacher ? "/teacher" : "/student"}
                    prefetch={false}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderRadius: "14px",
                      border: "1px solid #e2e8f0",
                      padding: "12px 14px",
                      fontSize: "13px",
                      fontWeight: 600,
                    }}
                  >
                    <span>💻 เปิดเว็บไซต์ระบบหลัก (เดสก์ท็อป)</span>
                    <span>↗</span>
                  </Link>
                  {admin && (
                    <Link
                      href="/admin/registration-links"
                      prefetch={false}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderRadius: "14px",
                        border: "1px solid #fde68a",
                        background: "#fffbeb",
                        color: "#92400e",
                        padding: "12px 14px",
                        fontSize: "13px",
                        fontWeight: 700,
                      }}
                    >
                      <span>📝 จัดการลิงก์ลงทะเบียนกิจกรรม</span>
                      <span>↗</span>
                    </Link>
                  )}
                  {!installed && (
                    <button
                      type="button"
                      onClick={() => void installApp()}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderRadius: "14px",
                        border: "1px solid #fecdd3",
                        background: "#fff1f2",
                        color: "#881337",
                        padding: "12px 14px",
                        fontSize: "13px",
                        fontWeight: 600,
                      }}
                    >
                      <span>📲 {canInstall ? "ติดตั้งแอป CKW Activity" : "วิธีเพิ่มแอปลงหน้าจอโฮม"}</span>
                      <span>›</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={refresh}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderRadius: "14px",
                      border: "1px solid #e2e8f0",
                      padding: "12px 14px",
                      fontSize: "13px",
                      fontWeight: 600,
                    }}
                  >
                    <span>↻ รีเฟรชสิทธิ์บัญชี</span>
                    <span>›</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    disabled={signingOut}
                    style={{
                      borderRadius: "14px",
                      border: "1px solid #fecdd3",
                      background: "#fff1f2",
                      color: "#9f1239",
                      padding: "12px 14px",
                      fontSize: "13px",
                      fontWeight: 700,
                    }}
                  >
                    {signingOut ? "กำลังออกจากระบบ…" : "🚪 ออกจากระบบบนอุปกรณ์นี้"}
                  </button>
                </section>
              ) : (
                <>
                  {viewAsStudent ? (
                    <RibbonSection
                      icon="🏆"
                      title="กิจกรรมของฉัน"
                      items={studentCore}
                      cols={4}
                      offline={!online}
                      onQuickJump={jumpToAnnouncements}
                    />
                  ) : admin ? (
                    <>
                      {(tab === "home" || tab === "attendance") && (
                        <RibbonSection
                          icon="🏆"
                          title="งานกิจกรรมหลัก"
                          items={adminCore}
                          cols={4}
                          offline={!online}
                          onSeeAll={tab === "home" ? () => setTab("attendance") : undefined}
                          onQuickJump={jumpToAnnouncements}
                        />
                      )}
                      {(tab === "home" || tab === "results") && (
                        <RibbonSection
                          icon="📊"
                          title="ประเมินผล / รายงาน"
                          items={adminReports}
                          cols={3}
                          offline={!online}
                          onSeeAll={tab === "home" ? () => setTab("results") : undefined}
                        />
                      )}
                    </>
                  ) : (
                    <>
                      {(tab === "home" || tab === "attendance") && (
                        <RibbonSection
                          icon="🏆"
                          title="งานกิจกรรมหลัก"
                          items={teacherCore}
                          cols={4}
                          offline={!online}
                          onSeeAll={tab === "home" ? () => setTab("attendance") : undefined}
                          onQuickJump={jumpToAnnouncements}
                        />
                      )}
                      {(tab === "home" || tab === "results") && (
                        <RibbonSection
                          icon="📊"
                          title="ประเมินผล"
                          items={teacherEval}
                          cols={3}
                          offline={!online}
                          onSeeAll={tab === "home" ? () => setTab("results") : undefined}
                        />
                      )}
                    </>
                  )}

                  {/* ==================== กิจกรรมที่กำลังจะมาถึง & ประกาศ (Supabase) ==================== */}
                  {tab === "home" && (
                    <section
                      id="ckw-announcements"
                      style={{
                        position: "relative",
                        overflow: "hidden",
                        borderRadius: "24px",
                        border: "1px solid rgba(255,255,255,0.95)",
                        background: "rgba(255,255,255,0.96)",
                        paddingBottom: "14px",
                        boxShadow: "0 8px 24px rgba(136,19,55,0.09)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          marginBottom: "12px",
                          paddingRight: "12px",
                        }}
                      >
                        <div
                          style={{
                            background: "linear-gradient(90deg, #881337 0%, #be123c 80%, #e11d48 100%)",
                            color: "#ffffff",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "6px 14px",
                            borderTopLeftRadius: "24px",
                            borderBottomRightRadius: "18px",
                            boxShadow: "0 2px 8px rgba(136,19,55,0.22)",
                          }}
                        >
                          <span aria-hidden="true" style={{ fontSize: "14px" }}>
                            📢
                          </span>
                          <h2 style={{ fontSize: "12px", fontWeight: 800, margin: 0 }}>กิจกรรมและประกาศล่าสุด</h2>
                        </div>
                        {admin && !viewAsStudent && (
                          <button
                            type="button"
                            onClick={() => {
                              if (showAddForm) {
                                resetAnnForm();
                                setShowAddForm(false);
                              } else {
                                resetAnnForm();
                                setShowAddForm(true);
                              }
                            }}
                            style={{
                              borderRadius: "9999px",
                              background: showAddForm ? "#e2e8f0" : "linear-gradient(135deg, #be123c 0%, #881337 100%)",
                              color: showAddForm ? "#334155" : "#ffffff",
                              border: "none",
                              padding: "4px 12px",
                              fontSize: "11px",
                              fontWeight: 800,
                              cursor: "pointer",
                            }}
                          >
                            {showAddForm ? "✕ ปิด" : "+ เพิ่มประกาศ"}
                          </button>
                        )}
                      </div>

                      {/* แท็บกรอง */}
                      <div style={{ display: "flex", gap: "6px", padding: "0 14px 10px 14px" }}>
                        {(
                          [
                            { id: "ALL", label: "ทั้งหมด" },
                            { id: "EVENT", label: "📅 ปฏิทินกิจกรรม" },
                            { id: "NEWS", label: "📣 ข่าวประกาศ" },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setAnnFilter(f.id)}
                            style={{
                              borderRadius: "9999px",
                              border: annFilter === f.id ? "1px solid #be123c" : "1px solid #e2e8f0",
                              background: annFilter === f.id ? "#fff1f2" : "#f8fafc",
                              color: annFilter === f.id ? "#9f1239" : "#475569",
                              padding: "3px 10px",
                              fontSize: "11px",
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      {/* ฟอร์มเพิ่ม / แก้ไขประกาศสำหรับแอดมิน */}
                      {admin && !viewAsStudent && showAddForm && (
                        <form
                          onSubmit={handleSaveAnnouncement}
                          style={{
                            margin: "0 14px 12px 14px",
                            padding: "12px",
                            borderRadius: "16px",
                            background: editingAnnId ? "#eff6ff" : "#fff1f2",
                            border: editingAnnId ? "1px solid #93c5fd" : "1px solid #fecdd3",
                            display: "flex",
                            flexDirection: "column",
                            gap: "8px",
                          }}
                        >
                          {editingAnnId && (
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                fontSize: "11px",
                                fontWeight: 800,
                                color: "#1d4ed8",
                              }}
                            >
                              <span>✏️ กำลังแก้ไขประกาศเดิม</span>
                              <button
                                type="button"
                                onClick={() => {
                                  resetAnnForm();
                                  setShowAddForm(false);
                                }}
                                style={{
                                  border: "none",
                                  background: "transparent",
                                  color: "#64748b",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  textDecoration: "underline",
                                }}
                              >
                                ยกเลิกการแก้ไข
                              </button>
                            </div>
                          )}
                          <select
                            value={fCategory}
                            onChange={(e) => setFCategory(e.target.value as "EVENT" | "NEWS")}
                            style={{
                              borderRadius: "10px",
                              border: "1px solid #fda4af",
                              background: "#fff",
                              padding: "7px 8px",
                              fontSize: "12px",
                              fontWeight: 700,
                            }}
                          >
                            <option value="EVENT">📅 ปฏิทินกิจกรรม</option>
                            <option value="NEWS">📣 ข่าวประกาศ</option>
                          </select>
                          <ThaiDateRangePicker
                            key={editingAnnId ?? "new"}
                            startDate={fDate}
                            endDate={fEndDate}
                            onChange={(s, e) => {
                              setFDate(s);
                              setFEndDate(e);
                            }}
                          />
                          <input
                            required
                            value={fTitle}
                            onChange={(e) => setFTitle(e.target.value)}
                            placeholder="ชื่อประกาศ / กิจกรรม เช่น ส่งผลประเมิน ผ/มผ"
                            style={{
                              borderRadius: "10px",
                              border: "1px solid #fda4af",
                              background: "#fff",
                              padding: "8px 10px",
                              fontSize: "12px",
                            }}
                          />
                          <input
                            value={fLocation}
                            onChange={(e) => setFLocation(e.target.value)}
                            placeholder="สถานที่ / หมายเหตุสั้น (ไม่บังคับ)"
                            style={{
                              borderRadius: "10px",
                              border: "1px solid #fda4af",
                              background: "#fff",
                              padding: "8px 10px",
                              fontSize: "12px",
                            }}
                          />
                          <textarea
                            rows={2}
                            value={fDetail}
                            onChange={(e) => setFDetail(e.target.value)}
                            placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
                            style={{
                              borderRadius: "10px",
                              border: "1px solid #fda4af",
                              background: "#fff",
                              padding: "8px 10px",
                              fontSize: "12px",
                            }}
                          />

                          {/* อัปโหลดรูปภาพปกประกาศ */}
                          <div
                            style={{
                              borderRadius: "12px",
                              border: "1px dashed #fda4af",
                              background: "#ffffff",
                              padding: "8px 10px",
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                            }}
                          >
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              disabled={uploadingImg || savingAnn}
                              onChange={(e) => void handleUploadCoverImage(e.target.files?.[0] ?? null)}
                              style={{ display: "none" }}
                            />
                            {fImage ? (
                              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={fImage}
                                  alt="ตัวอย่างภาพปก"
                                  style={{
                                    width: "76px",
                                    height: "54px",
                                    objectFit: "cover",
                                    borderRadius: "8px",
                                    border: "1px solid #e2e8f0",
                                    flexShrink: 0,
                                  }}
                                />
                                <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: "6px" }}>
                                  <button
                                    type="button"
                                    disabled={uploadingImg || savingAnn}
                                    onClick={() => fileInputRef.current?.click()}
                                    style={{
                                      borderRadius: "8px",
                                      border: "1px solid #fda4af",
                                      background: "#fff1f2",
                                      color: "#9f1239",
                                      padding: "5px 10px",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                    }}
                                  >
                                    {uploadingImg ? "⏳ กำลังอัปโหลด…" : "📷 เปลี่ยนรูปปก"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={uploadingImg || savingAnn}
                                    onClick={() => setFImage("")}
                                    style={{
                                      borderRadius: "8px",
                                      border: "1px solid #e2e8f0",
                                      background: "#f8fafc",
                                      color: "#475569",
                                      padding: "5px 10px",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                    }}
                                  >
                                    🗑️ ลบรูป
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={uploadingImg || savingAnn}
                                onClick={() => fileInputRef.current?.click()}
                                style={{
                                  width: "100%",
                                  borderRadius: "10px",
                                  border: "none",
                                  background: "#fff1f2",
                                  color: "#9f1239",
                                  padding: "8px 10px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: "6px",
                                  opacity: uploadingImg ? 0.6 : 1,
                                }}
                              >
                                <span>{uploadingImg ? "⏳ กำลังอัปโหลดรูปภาพ…" : "📷 อัปโหลดรูปภาพปก (ไม่บังคับ · สูงสุด 5 MB)"}</span>
                              </button>
                            )}
                          </div>

                          {annError && (
                            <p style={{ margin: 0, fontSize: "11px", color: "#be123c", fontWeight: 700 }}>{annError}</p>
                          )}
                          <button
                            type="submit"
                            disabled={savingAnn || uploadingImg || !fTitle.trim()}
                            style={{
                              borderRadius: "12px",
                              border: "none",
                              background: editingAnnId
                                ? "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)"
                                : "linear-gradient(135deg, #be123c 0%, #881337 100%)",
                              color: "#ffffff",
                              padding: "9px",
                              fontSize: "12px",
                              fontWeight: 800,
                              opacity: savingAnn || uploadingImg ? 0.6 : 1,
                              cursor: "pointer",
                            }}
                          >
                            {savingAnn
                              ? "กำลังบันทึก..."
                              : editingAnnId
                              ? "💾 บันทึกการแก้ไข"
                              : "💾 เผยแพร่ประกาศ"}
                          </button>
                        </form>
                      )}

                      {/* รายการการ์ดกิจกรรม/ประกาศ */}
                      <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "0 14px" }}>
                        {annLoading ? (
                          <p style={{ margin: "8px 0", textAlign: "center", fontSize: "12px", color: "#64748b" }}>
                            กำลังโหลดประกาศ...
                          </p>
                        ) : visibleAnnouncements.length === 0 ? (
                          <div
                            style={{
                              borderRadius: "16px",
                              border: "1px dashed #cbd5e1",
                              background: "#f8fafc",
                              padding: "16px 12px",
                              textAlign: "center",
                              fontSize: "12px",
                              color: "#64748b",
                            }}
                          >
                            ยังไม่มีประกาศหรือกำหนดการในหมวดนี้
                            {admin && !viewAsStudent && " — กดปุ่ม + เพิ่มประกาศ ด้านบนได้เลย"}
                          </div>
                        ) : (
                          visibleAnnouncements.map((item) => {
                            const { endDate, cleanDetail } = parseDetailWithEndDate(item.detail);
                            const badge = countdownBadge(item.event_date, endDate);
                            const thaiDate = formatThaiDateRange(item.event_date, endDate);
                            const isBeingEdited = editingAnnId === item.id;
                            return (
                              <article
                                key={item.id}
                                style={{
                                  display: "flex",
                                  gap: "10px",
                                  borderRadius: "18px",
                                  border: isBeingEdited ? "1.5px solid #2563eb" : "1px solid #fce7f3",
                                  background: isBeingEdited
                                    ? "linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)"
                                    : "linear-gradient(135deg, #ffffff 0%, #fff1f2 100%)",
                                  padding: "10px",
                                  boxShadow: "0 3px 10px rgba(136,19,55,0.06)",
                                  alignItems: "center",
                                }}
                              >
                                <div
                                  style={{
                                    width: "84px",
                                    height: "70px",
                                    flexShrink: 0,
                                    borderRadius: "12px",
                                    overflow: "hidden",
                                    background: "#f1f5f9",
                                    border: "1px solid #ffffff",
                                  }}
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={item.image_url || "/images/banner.jpg"}
                                    alt={item.title}
                                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                                  />
                                </div>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" }}>
                                    <span
                                      style={{
                                        borderRadius: "9999px",
                                        background: item.category === "EVENT" ? "#dbeafe" : "#fce7f3",
                                        color: item.category === "EVENT" ? "#1e40af" : "#9f1239",
                                        padding: "1px 8px",
                                        fontSize: "10px",
                                        fontWeight: 800,
                                      }}
                                    >
                                      {item.category === "EVENT" ? "ปฏิทิน" : "ประกาศ"}
                                    </span>
                                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                                      {badge && (
                                        <span
                                          style={{
                                            borderRadius: "9999px",
                                            background: badge.bg,
                                            color: badge.color,
                                            padding: "1px 8px",
                                            fontSize: "10px",
                                            fontWeight: 800,
                                          }}
                                        >
                                          {badge.text}
                                        </span>
                                      )}
                                      {admin && !viewAsStudent && (
                                        <>
                                          <button
                                            type="button"
                                            aria-label="แก้ไขประกาศ"
                                            title="แก้ไขประกาศ"
                                            onClick={() => startEditAnnouncement(item)}
                                            style={{
                                              border: "none",
                                              background: "transparent",
                                              color: "#2563eb",
                                              fontSize: "12px",
                                              fontWeight: 800,
                                              cursor: "pointer",
                                              padding: "0 2px",
                                            }}
                                          >
                                            ✏️
                                          </button>
                                          <button
                                            type="button"
                                            aria-label="ลบประกาศ"
                                            title="ลบประกาศ"
                                            onClick={() => void handleDeleteAnnouncement(item.id)}
                                            style={{
                                              border: "none",
                                              background: "transparent",
                                              color: "#be123c",
                                              fontSize: "12px",
                                              fontWeight: 800,
                                              cursor: "pointer",
                                              padding: "0 2px",
                                            }}
                                          >
                                            🗑️
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                  <h3
                                    style={{
                                      margin: "3px 0 0 0",
                                      fontSize: "13px",
                                      fontWeight: 800,
                                      color: "#0f172a",
                                      lineHeight: 1.3,
                                    }}
                                  >
                                    {item.title}
                                  </h3>
                                  {(item.location || thaiDate) && (
                                    <p style={{ margin: "3px 0 0 0", fontSize: "11px", color: "#475569", lineHeight: 1.35 }}>
                                      {item.location && <span>📍 {item.location}</span>}
                                      {item.location && thaiDate && <span> · </span>}
                                      {thaiDate && <span>📅 {thaiDate}</span>}
                                    </p>
                                  )}
                                  {cleanDetail && (
                                    <p style={{ margin: "3px 0 0 0", fontSize: "11px", color: "#64748b", lineHeight: 1.35 }}>
                                      {cleanDetail}
                                    </p>
                                  )}
                                </div>
                              </article>
                            );
                          })
                        )}
                      </div>
                    </section>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* ==================== FIXED BOTTOM NAV ==================== */}
        {role && (
          <nav
            aria-label="แถบนำทางแอปมือถือ"
            style={{
              position: "fixed",
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 30,
              margin: "0 auto",
              maxWidth: "480px",
              padding: "10px 10px max(10px, env(safe-area-inset-bottom)) 10px",
              background: "linear-gradient(135deg, #881337 0%, #be123c 60%, #9f1239 100%)",
              borderTop: "3px solid #f59e0b",
              boxShadow: "0 -6px 20px rgba(136,19,55,0.28)",
            }}
          >
            <div
              style={{
                borderRadius: "9999px",
                background: "#ffffff",
                padding: "4px",
                boxShadow: "0 4px 14px rgba(0,0,0,0.18)",
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                alignItems: "center",
              }}
            >
              {viewAsStudent ? (
                <>
                  <button
                    type="button"
                    onClick={() => setTab("home")}
                    style={{
                      minHeight: "48px",
                      borderRadius: "9999px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "2px",
                      fontSize: "11px",
                      fontWeight: 800,
                      background:
                        tab === "home" ? "linear-gradient(180deg, #f43f5e 0%, #be123c 65%, #9f1239 100%)" : "transparent",
                      color: tab === "home" ? "#ffffff" : "#2e1f5e",
                      boxShadow: tab === "home" ? "0 3px 10px rgba(225,29,72,0.45)" : "none",
                    }}
                  >
                    <NavIcon name="home" active={tab === "home"} />
                    <span>หน้าหลัก</span>
                  </button>
                  <Link
                    href="/ckw-activity/work/student-club"
                    style={{
                      minHeight: "44px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "2px",
                      fontSize: "11px",
                      fontWeight: 800,
                      color: "#2e1f5e",
                      borderRight: "1px solid #e2e8f0",
                    }}
                  >
                    <NavIcon name="club" />
                    <span>ชุมนุม</span>
                  </Link>
                  <Link
                    href="/ckw-activity/work/student-volunteer"
                    style={{
                      minHeight: "44px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "2px",
                      fontSize: "11px",
                      fontWeight: 800,
                      color: "#2e1f5e",
                      borderRight: tab === "account" ? "none" : "1px solid #e2e8f0",
                    }}
                  >
                    <NavIcon name="leaf" />
                    <span>เพื่อสังคมฯ</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTab("account")}
                    style={{
                      minHeight: "48px",
                      borderRadius: "9999px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "2px",
                      fontSize: "11px",
                      fontWeight: 800,
                      background:
                        tab === "account" ? "linear-gradient(180deg, #f43f5e 0%, #be123c 65%, #9f1239 100%)" : "transparent",
                      color: tab === "account" ? "#ffffff" : "#2e1f5e",
                      boxShadow: tab === "account" ? "0 3px 10px rgba(225,29,72,0.45)" : "none",
                    }}
                  >
                    <NavIcon name="user" active={tab === "account"} />
                    <span>บัญชี</span>
                  </button>
                </>
              ) : (
                (
                  [
                    { id: "home", icon: "home", label: "หน้าหลัก" },
                    { id: "attendance", icon: "calendar", label: "กิจกรรม" },
                    { id: "results", icon: "grad", label: admin ? "รายงาน" : "ประเมิน" },
                    { id: "account", icon: "user", label: "บัญชี" },
                  ] as const
                ).map((x, idx, arr) => {
                  const active = tab === x.id;
                  const nextActive = arr[idx + 1] && tab === arr[idx + 1].id;
                  return (
                    <button
                      type="button"
                      key={x.id}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setTab(x.id)}
                      style={{
                        minHeight: active ? "48px" : "42px",
                        borderRadius: active ? "9999px" : "0px",
                        borderRight: !active && !nextActive && idx < arr.length - 1 ? "1px solid #cbd5e1" : "none",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "2px",
                        fontSize: "11px",
                        fontWeight: 800,
                        background: active
                          ? "linear-gradient(180deg, #f43f5e 0%, #be123c 65%, #9f1239 100%)"
                          : "transparent",
                        color: active ? "#ffffff" : "#2e1f5e",
                        boxShadow: active ? "0 3px 10px rgba(225,29,72,0.45)" : "none",
                      }}
                    >
                      <NavIcon name={x.icon} active={active} />
                      <span>{x.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </nav>
        )}
      </div>
    </main>
  );
}
