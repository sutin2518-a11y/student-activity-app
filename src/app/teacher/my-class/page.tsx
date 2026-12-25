"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Verdict = "PASS" | "FAIL" | "NOT_EVALUATED";

type StudentProgress = {
  student_card: string;
  name: string;
  no: number | null;
  club: {
    name: string | null;
    attendance: { present: number; absent: number; leave: number; late: number; total: number } | null;
    evaluation: Verdict;
  };
  uniform: {
    name: string | null;
    attendance: { present: number; absent: number; leave: number; sick: number; total: number } | null;
    evaluation: Verdict;
  } | null;
  volunteer: {
    approvedMinutes: number;
    approvedCount: number;
    pendingCount: number;
    evaluation: Verdict;
  };
  rotc: {
    trainingYear: number | null;
    company: string | null;
    platoon: string | null;
    squad: string | null;
    present: number;
    absent: number;
    leave: number;
    totalSessions: number;
    volunteerMinutes: number;
  } | null;
};

type RoomProgress = {
  grade: string;
  room: string;
  withUniform: boolean;
  students: StudentProgress[];
};

type ProgressResult = {
  academicYear: string;
  semester: 1 | 2 | null;
  rooms: RoomProgress[];
};

type FilterKey = "all" | "no_club" | "vol_incomplete" | "attention";

function fmtHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0 && m === 0) return "0 ชม.";
  return m > 0 ? `${h} ชม. ${m} น.` : `${h} ชม.`;
}

function getVolTargetHours(grade: string, semester: 1 | 2 | null): number {
  const g = Number(grade);
  const isLower = g >= 1 && g <= 3;
  if (isLower) {
    if (semester === 1) return 7;
    if (semester === 2) return 8;
    return 15;
  }
  return semester === 1 || semester === 2 ? 10 : 20;
}

function verdictBadge(v: Verdict) {
  if (v === "PASS") {
    return { text: "ผ", bg: "#dcfce7", color: "#166534", border: "#bbf7d0" };
  }
  if (v === "FAIL") {
    return { text: "มผ", bg: "#fee2e2", color: "#991b1b", border: "#fecaca" };
  }
  return { text: "รอประเมิน", bg: "#f1f5f9", color: "#475569", border: "#e2e8f0" };
}

function csvCell(val: unknown) {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export default function MyClassPage() {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;

  const [result, setResult] = useState<ProgressResult | null>(null);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [activeStudent, setActiveStudent] = useState<StudentProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef(0);

  const load = useCallback(async () => {
    const seq = ++request.current;
    setResult(null);
    setLoading(true);
    setError("");
    setSearch("");
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (seq !== request.current) return;
      if (sessionError || !session?.access_token) {
        setError("กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน");
        return;
      }

      const res = await fetch("/api/teacher/my-class-progress", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (seq !== request.current) return;
      if (!res.ok) {
        setError(typeof body.error === "string" ? body.error : "โหลดข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง");
        return;
      }
      const next = body as ProgressResult;
      setResult(next);
      setSelected((old) =>
        next.rooms.some((r) => `${r.grade}/${r.room}` === old)
          ? old
          : next.rooms[0]
            ? `${next.rooms[0].grade}/${next.rooms[0].room}`
            : ""
      );
    } catch {
      if (seq === request.current) setError("โหลดข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      if (seq === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let owner: string | null | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      if (owner === next && event !== "USER_UPDATED") return;
      owner = next;
      request.current++;
      clearTimeout(timer);
      setResult(null);
      setSearch("");
      setSelected("");
      if (!next) {
        setLoading(false);
        setError("กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน");
        return;
      }
      setLoading(true);
      timer = setTimeout(() => void load(), 0);
    });
    return () => {
      request.current++;
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [load]);

  const room = result?.rooms.find((r) => `${r.grade}/${r.room}` === selected);
  const allStudents = room?.students ?? [];
  const volTargetHours = room ? getVolTargetHours(room.grade, result?.semester ?? null) : 10;
  const volTargetMinutes = volTargetHours * 60;
  const q = search.trim().toLowerCase();

  const filteredStudents = allStudents.filter((s) => {
    const matchSearch =
      !q ||
      String(s.student_card).includes(q) ||
      String(s.name).toLowerCase().includes(q) ||
      String(s.no ?? "") === q ||
      (s.club.name ?? "").toLowerCase().includes(q);
    if (!matchSearch) return false;

    if (filter === "no_club") return !s.club.name;
    if (filter === "vol_incomplete") return s.volunteer.approvedMinutes < volTargetMinutes;
    if (filter === "attention") {
      return (
        !s.club.name ||
        s.volunteer.approvedMinutes < volTargetMinutes ||
        s.club.evaluation === "FAIL" ||
        s.volunteer.evaluation === "FAIL" ||
        s.uniform?.evaluation === "FAIL"
      );
    }
    return true;
  });

  // สถิติสรุปห้อง
  const clubJoinedCount = allStudents.filter((s) => Boolean(s.club.name)).length;
  const volPassHoursCount = allStudents.filter(
    (s) => s.volunteer.approvedMinutes >= volTargetMinutes
  ).length;
  const rotcCount = allStudents.filter((s) => Boolean(s.rotc)).length;
  const uniformJoinedCount = allStudents.filter((s) => Boolean(s.uniform?.name)).length;
  const attentionCount = allStudents.filter(
    (s) =>
      !s.club.name ||
      s.volunteer.approvedMinutes < volTargetMinutes ||
      s.club.evaluation === "FAIL" ||
      s.volunteer.evaluation === "FAIL" ||
      s.uniform?.evaluation === "FAIL"
  ).length;

  // ฟังก์ชันดาวน์โหลด Excel (CSV UTF-8 BOM เปิดภาษาไทยใน Excel ได้ทันที)
  const downloadExcel = () => {
    if (!room || !result) return;
    const headers = [
      "เลขที่",
      "รหัสนักเรียน",
      "ชื่อ-สกุล",
      "ชุมนุม",
      "เวลาเรียนชุมนุม (มา/ทั้งหมด)",
      "ผลประเมินชุมนุม",
      ...(room.withUniform ? ["กิจกรรมเครื่องแบบ", "เวลาเรียนเครื่องแบบ", "ผลประเมินเครื่องแบบ"] : []),
      `เพื่อสังคมฯ (เกณฑ์ ${volTargetHours} ชม.)`,
      "เพื่อสังคมฯ (รอตรวจ)",
      "ผลประเมินเพื่อสังคมฯ",
      "นศท.",
      "เวลาเรียน นศท.",
    ];

    const rows = filteredStudents.map((s) => [
      s.no ?? "",
      s.student_card,
      s.name,
      s.club.name ?? "ยังไม่เลือกชุมนุม",
      s.club.attendance ? `${s.club.attendance.present}/${s.club.attendance.total}` : "-",
      verdictBadge(s.club.evaluation).text,
      ...(room.withUniform
        ? [
            s.uniform?.name ?? "-",
            s.uniform?.attendance ? `${s.uniform.attendance.present}/${s.uniform.attendance.total}` : "-",
            s.uniform ? verdictBadge(s.uniform.evaluation).text : "-",
          ]
        : []),
      `${fmtHours(s.volunteer.approvedMinutes)} / ${volTargetHours} ชม.`,
      s.volunteer.pendingCount,
      verdictBadge(s.volunteer.evaluation).text,
      s.rotc ? `นศท. ปี ${s.rotc.trainingYear ?? "-"}` : "-",
      s.rotc && s.rotc.totalSessions > 0 ? `${s.rotc.present}/${s.rotc.totalSessions}` : "-",
    ]);

    const csv =
      "\uFEFF" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ห้องเรียนของฉัน_ม.${room.grade}-${room.room}_ปี${result.academicYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* ==================== โหมดแอปฯ มือถือ (/ckw-activity) ==================== */
  if (isAppMode) {
    return (
      <main
        style={{
          maxWidth: "100%",
          padding: "12px 12px 32px",
          color: "#0f172a",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
        }}
      >
        {/* หัวการ์ด + ปุ่มรีเฟรช */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            background: "#ffffff",
            borderRadius: "16px",
            border: "1px solid #f1f5f9",
            padding: "12px 14px",
            boxShadow: "0 2px 8px rgba(15,23,42,0.05)",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#881337" }}>
              ห้องเรียนของฉัน
            </h1>
            {result && (
              <span
                style={{
                  display: "inline-block",
                  marginTop: "4px",
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#9f1239",
                  background: "#fff1f2",
                  border: "1px solid #fecdd3",
                  borderRadius: "9999px",
                  padding: "2px 8px",
                }}
              >
                ปีการศึกษา {result.academicYear}
                {result.semester ? ` · ภาคเรียนที่ ${result.semester}` : ""}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            style={{
              flexShrink: 0,
              borderRadius: "12px",
              border: "1px solid #fecdd3",
              background: "#fff1f2",
              color: "#881337",
              padding: "8px 12px",
              fontSize: "13px",
              fontWeight: 700,
              opacity: loading ? 0.5 : 1,
            }}
          >
            ↻ รีเฟรช
          </button>
        </div>

        {loading ? (
          <div
            role="status"
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              border: "1px solid #e2e8f0",
              padding: "28px 16px",
              textAlign: "center",
              fontSize: "14px",
              color: "#64748b",
            }}
          >
            กำลังโหลดข้อมูลความก้าวหน้ากิจกรรมทั้งห้อง…
          </div>
        ) : error ? (
          <div
            role="alert"
            style={{
              background: "#fef2f2",
              borderRadius: "16px",
              border: "1px solid #fecaca",
              padding: "14px",
              fontSize: "13px",
              color: "#991b1b",
            }}
          >
            {error}
          </div>
        ) : result?.rooms.length === 0 ? (
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              border: "1px solid #e2e8f0",
              padding: "28px 16px",
              textAlign: "center",
              fontSize: "14px",
              color: "#64748b",
            }}
          >
            ยังไม่มีห้องเรียนที่ได้รับมอบหมาย
          </div>
        ) : (
          result &&
          room && (
            <>
              {/* ตัวเลือกห้อง + ค้นหา */}
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f0",
                  padding: "12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <select
                  aria-label="เลือกห้องเรียน"
                  value={selected}
                  onChange={(e) => {
                    setSelected(e.target.value);
                    setSearch("");
                    setFilter("all");
                  }}
                  style={{
                    width: "100%",
                    height: "40px",
                    borderRadius: "12px",
                    border: "1.5px solid #fda4af",
                    background: "#fff1f2",
                    color: "#881337",
                    padding: "0 12px",
                    fontSize: "14px",
                    fontWeight: 800,
                  }}
                >
                  {result.rooms.map((r) => {
                    const key = `${r.grade}/${r.room}`;
                    return (
                      <option key={key} value={key}>
                        ม.{key} ({r.students.length} คน)
                      </option>
                    );
                  })}
                </select>

                <div style={{ position: "relative" }}>
                  <input
                    aria-label="ค้นหานักเรียน"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="ค้นหาเลขที่ รหัส ชื่อ หรือชื่อชุมนุม…"
                    style={{
                      width: "100%",
                      height: "38px",
                      borderRadius: "12px",
                      border: "1px solid #cbd5e1",
                      background: "#f8fafc",
                      padding: search ? "0 34px 0 12px" : "0 12px",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      style={{
                        position: "absolute",
                        right: "8px",
                        top: "50%",
                        transform: "translateY(-50%)",
                        width: "22px",
                        height: "22px",
                        borderRadius: "9999px",
                        border: "none",
                        background: "#e2e8f0",
                        color: "#475569",
                        fontSize: "11px",
                        fontWeight: 700,
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* การ์ดสรุป 4 ช่อง */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div style={{ background: "#ffffff", borderRadius: "14px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>👥 มีชุมนุมแล้ว</div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#881337" }}>
                    {clubJoinedCount}/{allStudents.length}
                  </div>
                </div>
                <div style={{ background: "#ffffff", borderRadius: "14px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                    🌱 ครบเกณฑ์ ({volTargetHours} ชม.)
                  </div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#15803d" }}>
                    {volPassHoursCount}/{allStudents.length}
                  </div>
                </div>
                <div style={{ background: "#ffffff", borderRadius: "14px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                    {room.withUniform ? "🎓 เครื่องแบบ (ม.ต้น)" : "🎖️ สมัคร นศท."}
                  </div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#1d4ed8" }}>
                    {room.withUniform ? `${uniformJoinedCount}/${allStudents.length}` : rotcCount}
                  </div>
                </div>
                <div
                  style={{
                    background: attentionCount > 0 ? "#fffbeb" : "#f0fdf4",
                    borderRadius: "14px",
                    border: `1px solid ${attentionCount > 0 ? "#fde68a" : "#bbf7d0"}`,
                    padding: "10px 12px",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>⚠️ ต้องติดตาม</div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: attentionCount > 0 ? "#b45309" : "#15803d" }}>
                    {attentionCount} คน
                  </div>
                </div>
              </div>

              {/* ปุ่มกรองด่วน */}
              <div style={{ display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "2px" }}>
                {(
                  [
                    { key: "all", label: `ทั้งหมด (${allStudents.length})` },
                    { key: "attention", label: `ต้องติดตาม (${attentionCount})` },
                    { key: "no_club", label: `ไม่มีชุมนุม (${allStudents.length - clubJoinedCount})` },
                    {
                      key: "vol_incomplete",
                      label: `เพื่อสังคมฯ ไม่ครบ (${allStudents.length - volPassHoursCount})`,
                    },
                  ] as { key: FilterKey; label: string }[]
                ).map((f) => {
                  const active = filter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setFilter(f.key)}
                      style={{
                        flexShrink: 0,
                        borderRadius: "10px",
                        padding: "5px 10px",
                        fontSize: "11px",
                        fontWeight: 700,
                        border: active ? "1px solid #be123c" : "1px solid #e2e8f0",
                        background: active ? "#fff1f2" : "#f8fafc",
                        color: active ? "#881337" : "#475569",
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {/* ตารางภาพรวมแบบคอลัมน์ (เลื่อนซ้าย-ขวาได้) */}
              <section
                style={{
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    background: "linear-gradient(90deg, #881337 0%, #be123c 100%)",
                    color: "#ffffff",
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: "13px", fontWeight: 800 }}>
                    ตารางความก้าวหน้า ม.{room.grade}/{room.room}
                  </h2>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      background: "rgba(255,255,255,0.2)",
                      padding: "2px 8px",
                      borderRadius: "9999px",
                    }}
                  >
                    {filteredStudents.length} คน
                  </span>
                </div>

                <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", minWidth: "640px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569" }}>
                        <th style={{ padding: "8px 6px", textAlign: "center", width: "44px" }}>เลขที่</th>
                        <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "145px" }}>ชื่อ–สกุล</th>
                        <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "140px" }}>ชุมนุม</th>
                        {room.withUniform && (
                          <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "110px" }}>เครื่องแบบ</th>
                        )}
                        <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "125px" }}>
                          เพื่อสังคมฯ ({volTargetHours} ชม.)
                        </th>
                        <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "90px" }}>นศท.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.map((s, idx) => {
                        const clubV = verdictBadge(s.club.evaluation);
                        const volV = verdictBadge(s.volunteer.evaluation);
                        const uniV = s.uniform ? verdictBadge(s.uniform.evaluation) : null;
                        const volPass = s.volunteer.approvedMinutes >= volTargetMinutes;
                        return (
                          <tr
                            key={s.student_card}
                            onClick={() => setActiveStudent(s)}
                            style={{
                              borderBottom: "1px solid #f1f5f9",
                              background: idx % 2 === 0 ? "#ffffff" : "#fcfcfd",
                              cursor: "pointer",
                            }}
                          >
                            <td style={{ padding: "8px 6px", textAlign: "center", fontWeight: 800, color: "#881337" }}>
                              {s.no ?? "—"}
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              <div style={{ fontWeight: 700, color: "#0f172a" }}>{s.name}</div>
                              <div style={{ fontSize: "10px", color: "#64748b" }}>{s.student_card}</div>
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              <div style={{ fontWeight: 600, color: s.club.name ? "#0f172a" : "#dc2626" }}>
                                {s.club.name ?? "ยังไม่เลือก"}
                              </div>
                              {s.club.name && (
                                <div style={{ fontSize: "11px", color: "#64748b" }}>
                                  มา {s.club.attendance?.present ?? 0}/{s.club.attendance?.total ?? 0}{" "}
                                  <strong style={{ color: clubV.color }}>[{clubV.text}]</strong>
                                </div>
                              )}
                            </td>
                            {room.withUniform && (
                              <td style={{ padding: "8px 8px" }}>
                                <div style={{ fontWeight: 600 }}>{s.uniform?.name ?? "—"}</div>
                                {s.uniform?.name && uniV && (
                                  <div style={{ fontSize: "11px", color: "#64748b" }}>
                                    มา {s.uniform.attendance?.present ?? 0}/{s.uniform.attendance?.total ?? 0}{" "}
                                    <strong style={{ color: uniV.color }}>[{uniV.text}]</strong>
                                  </div>
                                )}
                              </td>
                            )}
                            <td style={{ padding: "8px 8px" }}>
                              <div style={{ fontWeight: 700, color: volPass ? "#15803d" : "#b45309" }}>
                                {fmtHours(s.volunteer.approvedMinutes)} / {volTargetHours} ชม.
                              </div>
                              <div style={{ fontSize: "11px", color: "#64748b" }}>
                                {s.volunteer.pendingCount > 0 ? `รอตรวจ ${s.volunteer.pendingCount} · ` : ""}
                                <strong style={{ color: volV.color }}>[{volV.text}]</strong>
                              </div>
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              {s.rotc ? (
                                <>
                                  <div style={{ fontWeight: 700, color: "#1e40af" }}>
                                    ปี {s.rotc.trainingYear ?? "—"}
                                  </div>
                                  {s.rotc.totalSessions > 0 && (
                                    <div style={{ fontSize: "11px", color: "#64748b" }}>
                                      มา {s.rotc.present}/{s.rotc.totalSessions}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span style={{ color: "#94a3b8" }}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredStudents.length === 0 && (
                        <tr>
                          <td colSpan={room.withUniform ? 6 : 5} style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
                            ไม่พบรายชื่อนักเรียน
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )
        )}

        {/* Modal รายละเอียดรายบุคคล */}
        {activeStudent && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setActiveStudent(null)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 60,
              background: "rgba(15,23,42,0.55)",
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              padding: "12px",
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: "480px",
                maxHeight: "85vh",
                overflowY: "auto",
                background: "#ffffff",
                borderRadius: "20px",
                padding: "16px",
                boxShadow: "0 12px 32px rgba(0,0,0,0.25)",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#881337" }}>
                    {activeStudent.name}
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                    เลขที่ {activeStudent.no ?? "—"} · รหัส {activeStudent.student_card} · ม.{room?.grade}/{room?.room}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStudent(null)}
                  style={{ border: "none", background: "#f1f5f9", color: "#334155", borderRadius: "9999px", width: "30px", height: "30px", fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#881337" }}>1. ชุมนุม</div>
                <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "2px" }}>
                  {activeStudent.club.name ?? "ยังไม่เลือกชุมนุม"}
                </div>
                {activeStudent.club.attendance && (
                  <div style={{ fontSize: "12px", color: "#475569" }}>
                    มา {activeStudent.club.attendance.present} · ขาด {activeStudent.club.attendance.absent} · ลา {activeStudent.club.attendance.leave} · สาย {activeStudent.club.attendance.late} (รวม {activeStudent.club.attendance.total} ครั้ง)
                  </div>
                )}
                <div style={{ fontSize: "12px" }}>
                  ผลประเมิน: <strong>{verdictBadge(activeStudent.club.evaluation).text}</strong>
                </div>
              </div>
              {activeStudent.uniform && (
                <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#1d4ed8" }}>2. เครื่องแบบ (ม.ต้น)</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "2px" }}>{activeStudent.uniform.name ?? "—"}</div>
                  {activeStudent.uniform.attendance && (
                    <div style={{ fontSize: "12px", color: "#475569" }}>
                      มา {activeStudent.uniform.attendance.present} · ขาด {activeStudent.uniform.attendance.absent} · ลา {activeStudent.uniform.attendance.leave} · ป่วย {activeStudent.uniform.attendance.sick}
                    </div>
                  )}
                  <div style={{ fontSize: "12px" }}>
                    ผลประเมิน: <strong>{verdictBadge(activeStudent.uniform.evaluation).text}</strong>
                  </div>
                </div>
              )}
              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#15803d" }}>
                  3. เพื่อสังคมและสาธารณประโยชน์ (เกณฑ์ {volTargetHours} ชม.)
                </div>
                <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "2px" }}>
                  สะสม {fmtHours(activeStudent.volunteer.approvedMinutes)} / {volTargetHours} ชม. (อนุมัติ {activeStudent.volunteer.approvedCount} · รอตรวจ {activeStudent.volunteer.pendingCount})
                </div>
                <div style={{ fontSize: "12px" }}>
                  ผลประเมิน: <strong>{verdictBadge(activeStudent.volunteer.evaluation).text}</strong>
                </div>
              </div>
              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#1e40af" }}>4. นศท.</div>
                {activeStudent.rotc ? (
                  <>
                    <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "2px" }}>
                      นศท. ปี {activeStudent.rotc.trainingYear ?? "—"} {activeStudent.rotc.company ? `· กองร้อย ${activeStudent.rotc.company}` : ""}
                    </div>
                    <div style={{ fontSize: "12px", color: "#475569" }}>
                      มา {activeStudent.rotc.present} · ขาด {activeStudent.rotc.absent} · ลา {activeStudent.rotc.leave} · จิตอาสา นศท. {fmtHours(activeStudent.rotc.volunteerMinutes)}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: "12px", color: "#64748b" }}>ไม่ได้ลงทะเบียน นศท.</div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  /* ==================== โหมดเดสก์ท็อป (ตารางครบ 4 ด้าน + ปุ่มดาวน์โหลด Excel) ==================== */
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-4 text-slate-900 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm">
        <div>
          <Link href="/" className="text-sm text-slate-600 hover:underline">
            ← หน้าหลักระบบกิจกรรม
          </Link>
          <h1 className="mt-1 text-xl font-bold">ห้องเรียนของฉัน · ภาพรวมกิจกรรมพัฒนาผู้เรียน</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {result && (
            <span className="rounded-full bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-900">
              ปีการศึกษา {result.academicYear}
              {result.semester ? ` · ภาคเรียนที่ ${result.semester}` : ""}
            </span>
          )}
          {room && (
            <button
              type="button"
              onClick={downloadExcel}
              className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-800"
            >
              📥 ดาวน์โหลด Excel
            </button>
          )}
          <button
            onClick={() => void load()}
            disabled={loading}
            className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            รีเฟรช
          </button>
        </div>
      </header>

      {loading ? (
        <div className="rounded-2xl border bg-white p-6 text-center text-sm" role="status">
          กำลังโหลดข้อมูลความก้าวหน้ากิจกรรม…
        </div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}{" "}
          <Link href="/login" className="ml-2 underline">
            เข้าสู่ระบบ
          </Link>
        </div>
      ) : result?.rooms.length === 0 ? (
        <div className="rounded-2xl border bg-white p-6 text-center text-slate-600">
          ยังไม่มีห้องเรียนที่ได้รับมอบหมาย
        </div>
      ) : (
        result && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {result.rooms.map((r) => {
                const key = `${r.grade}/${r.room}`;
                return (
                  <button
                    key={key}
                    onClick={() => {
                      setSelected(key);
                      setSearch("");
                    }}
                    aria-pressed={selected === key}
                    className={`rounded-2xl border p-4 text-left shadow-sm ${
                      selected === key ? "border-red-700 bg-red-50" : "bg-white hover:border-red-300"
                    }`}
                  >
                    <div className="text-lg font-bold">ม.{key}</div>
                    <div className="text-sm text-slate-600">{r.students.length} คน</div>
                  </button>
                );
              })}
            </div>

            {room && (
              <section className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                  <h2 className="font-bold">
                    ม.{room.grade}/{room.room} · {filteredStudents.length}/{room.students.length} คน · เกณฑ์เพื่อสังคมฯ {volTargetHours} ชม.
                  </h2>
                  <input
                    aria-label="ค้นหานักเรียน"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="ค้นหารหัส ชื่อ หรือชุมนุม…"
                    className="w-full rounded-xl border px-3 py-2 text-sm sm:w-72"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="px-3 py-3 text-center">เลขที่</th>
                        <th className="px-3 py-3">ชื่อ–สกุล</th>
                        <th className="px-3 py-3">ชุมนุม</th>
                        {room.withUniform && <th className="px-3 py-3">เครื่องแบบ (ม.ต้น)</th>}
                        <th className="px-3 py-3">เพื่อสังคมฯ ({volTargetHours} ชม.)</th>
                        <th className="px-3 py-3">นศท.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.map((s) => {
                        const clubV = verdictBadge(s.club.evaluation);
                        const volV = verdictBadge(s.volunteer.evaluation);
                        const uniV = s.uniform ? verdictBadge(s.uniform.evaluation) : null;
                        const volPass = s.volunteer.approvedMinutes >= volTargetMinutes;
                        return (
                          <tr key={s.student_card} className="border-t hover:bg-slate-50">
                            <td className="px-3 py-3 text-center font-bold">{s.no ?? "—"}</td>
                            <td className="px-3 py-3">
                              <div className="font-semibold">{s.name}</div>
                              <div className="text-xs text-slate-500">{s.student_card}</div>
                            </td>
                            <td className="px-3 py-3">
                              <div className={s.club.name ? "font-medium" : "font-semibold text-red-600"}>
                                {s.club.name ?? "ยังไม่เลือกชุมนุม"}
                              </div>
                              {s.club.name && (
                                <div className="text-xs text-slate-500">
                                  มา {s.club.attendance?.present ?? 0}/{s.club.attendance?.total ?? 0} ·{" "}
                                  <span style={{ color: clubV.color, fontWeight: 700 }}>{clubV.text}</span>
                                </div>
                              )}
                            </td>
                            {room.withUniform && (
                              <td className="px-3 py-3">
                                <div className="font-medium">{s.uniform?.name ?? "—"}</div>
                                {s.uniform?.name && uniV && (
                                  <div className="text-xs text-slate-500">
                                    มา {s.uniform.attendance?.present ?? 0}/{s.uniform.attendance?.total ?? 0} ·{" "}
                                    <span style={{ color: uniV.color, fontWeight: 700 }}>{uniV.text}</span>
                                  </div>
                                )}
                              </td>
                            )}
                            <td className="px-3 py-3">
                              <div
                                className={
                                  volPass
                                    ? "font-semibold text-emerald-700"
                                    : "font-semibold text-amber-700"
                                }
                              >
                                {fmtHours(s.volunteer.approvedMinutes)} / {volTargetHours} ชม.
                              </div>
                              <div className="text-xs text-slate-500">
                                {s.volunteer.pendingCount > 0 ? `รอตรวจ ${s.volunteer.pendingCount} · ` : ""}
                                <span style={{ color: volV.color, fontWeight: 700 }}>{volV.text}</span>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              {s.rotc ? (
                                <>
                                  <div className="font-semibold text-blue-800">
                                    นศท. ปี {s.rotc.trainingYear ?? "—"}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    มา {s.rotc.present}/{s.rotc.totalSessions}
                                  </div>
                                </>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredStudents.length === 0 && (
                        <tr>
                          <td colSpan={room.withUniform ? 6 : 5} className="p-6 text-center text-slate-500">
                            ไม่พบรายชื่อนักเรียน
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )
      )}
    </main>
  );
}
