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

type TabKey = "overview" | "club" | "uniform" | "volunteer" | "rotc";
type FilterKey = "all" | "no_club" | "zero_vol" | "attention";

function fmtHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0 && m === 0) return "0 ชม.";
  return m > 0 ? `${h} ชม. ${m} น.` : `${h} ชม.`;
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

export default function MyClassPage() {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;

  const [result, setResult] = useState<ProgressResult | null>(null);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<TabKey>("overview");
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

      if (isAppMode) {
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
      } else {
        const { data, error: rpcError } = await supabase.rpc("sa_advisor_my_class_23a");
        if (seq !== request.current) return;
        if (rpcError) {
          const code = rpcError.message;
          setError(
            code === "SA23A_LOGIN"
              ? "กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน"
              : code === "SA23A_YEAR"
                ? "ยังไม่ได้กำหนดปีการศึกษาปัจจุบัน"
                : "โหลดข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง"
          );
          return;
        }
        if (!data || !Array.isArray(data.rooms)) {
          setError("ไม่สามารถโหลดข้อมูลได้");
          return;
        }
        const next: ProgressResult = {
          academicYear: data.academicYear,
          semester: null,
          rooms: data.rooms.map(
            (r: { grade: string; room: string; students: { student_card: string; name: string; no: number | null }[] }) => ({
              grade: r.grade,
              room: r.room,
              withUniform: false,
              students: r.students.map((s) => ({
                ...s,
                club: { name: null, attendance: null, evaluation: "NOT_EVALUATED" as Verdict },
                uniform: null,
                volunteer: { approvedMinutes: 0, approvedCount: 0, pendingCount: 0, evaluation: "NOT_EVALUATED" as Verdict },
                rotc: null,
              })),
            })
          ),
        };
        setResult(next);
        setSelected((old) =>
          next.rooms.some((r) => `${r.grade}/${r.room}` === old)
            ? old
            : next.rooms[0]
              ? `${next.rooms[0].grade}/${next.rooms[0].room}`
              : ""
        );
      }
    } catch {
      if (seq === request.current) setError("โหลดข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      if (seq === request.current) setLoading(false);
    }
  }, [isAppMode]);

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
    if (filter === "zero_vol") return s.volunteer.approvedMinutes === 0;
    if (filter === "attention") {
      return (
        !s.club.name ||
        s.club.evaluation === "FAIL" ||
        s.volunteer.evaluation === "FAIL" ||
        s.uniform?.evaluation === "FAIL"
      );
    }
    return true;
  });

  // สถิติสรุปห้อง
  const clubJoinedCount = allStudents.filter((s) => Boolean(s.club.name)).length;
  const volHasHoursCount = allStudents.filter((s) => s.volunteer.approvedMinutes > 0).length;
  const rotcCount = allStudents.filter((s) => Boolean(s.rotc)).length;
  const uniformJoinedCount = allStudents.filter((s) => Boolean(s.uniform?.name)).length;
  const attentionCount = allStudents.filter(
    (s) =>
      !s.club.name ||
      s.club.evaluation === "FAIL" ||
      s.volunteer.evaluation === "FAIL" ||
      s.uniform?.evaluation === "FAIL"
  ).length;

  /* ==================== โหมดแอปฯ มือถือ (/ckw-activity) ==================== */
  if (isAppMode) {
    const tabs: { key: TabKey; label: string }[] = [
      { key: "overview", label: "ภาพรวม" },
      { key: "club", label: "ชุมนุม" },
      ...(room?.withUniform ? [{ key: "uniform" as TabKey, label: "เครื่องแบบ" }] : []),
      { key: "volunteer", label: "เพื่อสังคมฯ" },
      { key: "rotc", label: `นศท.${rotcCount > 0 ? ` (${rotcCount})` : ""}` },
    ];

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
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" }}>
                <span
                  style={{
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
              </div>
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
                    setTab("overview");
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

              {/* การ์ดสรุปภาพรวมห้อง (4 ช่อง) */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "14px",
                    border: "1px solid #e2e8f0",
                    padding: "10px 12px",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>👥 มีชุมนุมแล้ว</div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#881337", marginTop: "2px" }}>
                    {clubJoinedCount}/{allStudents.length}{" "}
                    <span style={{ fontSize: "11px", fontWeight: 600, color: "#64748b" }}>คน</span>
                  </div>
                </div>
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "14px",
                    border: "1px solid #e2e8f0",
                    padding: "10px 12px",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>🌱 มีชั่วโมงจิตอาสา</div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#15803d", marginTop: "2px" }}>
                    {volHasHoursCount}/{allStudents.length}{" "}
                    <span style={{ fontSize: "11px", fontWeight: 600, color: "#64748b" }}>คน</span>
                  </div>
                </div>
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "14px",
                    border: "1px solid #e2e8f0",
                    padding: "10px 12px",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                    {room.withUniform ? "🎓 เครื่องแบบ (ม.ต้น)" : "🎖️ สมัคร นศท."}
                  </div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#1d4ed8", marginTop: "2px" }}>
                    {room.withUniform ? `${uniformJoinedCount}/${allStudents.length}` : rotcCount}{" "}
                    <span style={{ fontSize: "11px", fontWeight: 600, color: "#64748b" }}>คน</span>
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
                  <div
                    style={{
                      fontSize: "18px",
                      fontWeight: 800,
                      color: attentionCount > 0 ? "#b45309" : "#15803d",
                      marginTop: "2px",
                    }}
                  >
                    {attentionCount}{" "}
                    <span style={{ fontSize: "11px", fontWeight: 600, color: "#64748b" }}>คน</span>
                  </div>
                </div>
              </div>

              {/* แถบแท็บสลับมุมมอง */}
              <div
                style={{
                  display: "flex",
                  gap: "6px",
                  overflowX: "auto",
                  paddingBottom: "2px",
                }}
              >
                {tabs.map((t) => {
                  const active = tab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setTab(t.key)}
                      style={{
                        flexShrink: 0,
                        borderRadius: "9999px",
                        padding: "7px 14px",
                        fontSize: "12px",
                        fontWeight: 700,
                        border: active ? "1px solid #881337" : "1px solid #e2e8f0",
                        background: active ? "#881337" : "#ffffff",
                        color: active ? "#ffffff" : "#334155",
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* ปุ่มกรองด่วน */}
              <div style={{ display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "2px" }}>
                {(
                  [
                    { key: "all", label: `ทั้งหมด (${allStudents.length})` },
                    { key: "attention", label: `ต้องติดตาม (${attentionCount})` },
                    { key: "no_club", label: `ไม่มีชุมนุม (${allStudents.length - clubJoinedCount})` },
                    { key: "zero_vol", label: `จิตอาสา 0 ชม. (${allStudents.length - volHasHoursCount})` },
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

              {/* รายชื่อนักเรียน 1 คนต่อ 1 แถว */}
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
                    ม.{room.grade}/{room.room} · แตะชื่อเพื่อดูรายละเอียดครบทุกด้าน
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

                {filteredStudents.length === 0 ? (
                  <div style={{ padding: "28px 16px", textAlign: "center", fontSize: "13px", color: "#64748b" }}>
                    ไม่พบรายชื่อนักเรียนตามเงื่อนไขที่เลือก
                  </div>
                ) : (
                  <div>
                    {filteredStudents.map((s, idx) => {
                      const clubV = verdictBadge(s.club.evaluation);
                      const volV = verdictBadge(s.volunteer.evaluation);
                      const uniV = s.uniform ? verdictBadge(s.uniform.evaluation) : null;

                      return (
                        <button
                          key={s.student_card}
                          type="button"
                          onClick={() => setActiveStudent(s)}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            border: "none",
                            borderBottom: idx < filteredStudents.length - 1 ? "1px solid #f1f5f9" : "none",
                            background: idx % 2 === 0 ? "#ffffff" : "#fcfcfd",
                            padding: "10px 12px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                            cursor: "pointer",
                          }}
                        >
                          {/* บรรทัดบน: เลขที่ + ชื่อ + รหัส */}
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", width: "100%" }}>
                            <span
                              style={{
                                flexShrink: 0,
                                minWidth: "28px",
                                height: "28px",
                                borderRadius: "9px",
                                background: "#fff1f2",
                                border: "1px solid #fecdd3",
                                color: "#881337",
                                fontSize: "12px",
                                fontWeight: 800,
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              {s.no ?? "—"}
                            </span>
                            <div
                              style={{
                                flex: 1,
                                minWidth: 0,
                                fontSize: "14px",
                                fontWeight: 700,
                                color: "#0f172a",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {s.name}
                            </div>
                            <span
                              style={{
                                flexShrink: 0,
                                fontSize: "11px",
                                fontWeight: 600,
                                color: "#64748b",
                                background: "#f1f5f9",
                                borderRadius: "6px",
                                padding: "2px 6px",
                              }}
                            >
                              {s.student_card}
                            </span>
                          </div>

                          {/* บรรทัดล่าง: ป้ายข้อมูลตามแท็บที่เลือก */}
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "5px", paddingLeft: "36px" }}>
                            {(tab === "overview" || tab === "club") && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  padding: "2px 8px",
                                  borderRadius: "8px",
                                  background: s.club.name ? "#f8fafc" : "#fef2f2",
                                  border: `1px solid ${s.club.name ? "#e2e8f0" : "#fecaca"}`,
                                  color: s.club.name ? "#334155" : "#991b1b",
                                }}
                              >
                                👥 {s.club.name ?? "ยังไม่เลือกชุมนุม"}
                                {s.club.attendance ? ` · มา ${s.club.attendance.present}/${s.club.attendance.total}` : ""}
                                {tab === "club" && s.club.attendance
                                  ? ` (ขาด ${s.club.attendance.absent} ลา ${s.club.attendance.leave} สาย ${s.club.attendance.late})`
                                  : ""}
                                {s.club.name && (
                                  <strong style={{ marginLeft: "4px", color: clubV.color }}>[{clubV.text}]</strong>
                                )}
                              </span>
                            )}

                            {(tab === "overview" || tab === "uniform") && s.uniform && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  padding: "2px 8px",
                                  borderRadius: "8px",
                                  background: "#f8fafc",
                                  border: "1px solid #e2e8f0",
                                  color: "#334155",
                                }}
                              >
                                🎓 {s.uniform.name ?? "ไม่มีข้อมูลเครื่องแบบ"}
                                {s.uniform.attendance
                                  ? ` · มา ${s.uniform.attendance.present}/${s.uniform.attendance.total}`
                                  : ""}
                                {uniV && <strong style={{ marginLeft: "4px", color: uniV.color }}>[{uniV.text}]</strong>}
                              </span>
                            )}

                            {(tab === "overview" || tab === "volunteer") && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  padding: "2px 8px",
                                  borderRadius: "8px",
                                  background: s.volunteer.approvedMinutes > 0 ? "#f0fdf4" : "#fffbeb",
                                  border: `1px solid ${s.volunteer.approvedMinutes > 0 ? "#bbf7d0" : "#fde68a"}`,
                                  color: s.volunteer.approvedMinutes > 0 ? "#166534" : "#92400e",
                                }}
                              >
                                🌱 {fmtHours(s.volunteer.approvedMinutes)}
                                {s.volunteer.pendingCount > 0 ? ` · รอตรวจ ${s.volunteer.pendingCount}` : ""}
                                <strong style={{ marginLeft: "4px", color: volV.color }}>[{volV.text}]</strong>
                              </span>
                            )}

                            {(tab === "overview" || tab === "rotc") && s.rotc && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  padding: "2px 8px",
                                  borderRadius: "8px",
                                  background: "#eff6ff",
                                  border: "1px solid #bfdbfe",
                                  color: "#1e40af",
                                }}
                              >
                                🎖️ นศท.{s.rotc.trainingYear ? ` ปี ${s.rotc.trainingYear}` : ""}
                                {s.rotc.totalSessions > 0 ? ` · มา ${s.rotc.present}/${s.rotc.totalSessions}` : ""}
                                {s.rotc.volunteerMinutes > 0 ? ` · จิตอาสา ${fmtHours(s.rotc.volunteerMinutes)}` : ""}
                              </span>
                            )}

                            {tab === "rotc" && !s.rotc && (
                              <span style={{ fontSize: "11px", color: "#94a3b8" }}>ไม่ได้ลงทะเบียน นศท.</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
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
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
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
                  style={{
                    border: "none",
                    background: "#f1f5f9",
                    color: "#334155",
                    borderRadius: "9999px",
                    width: "30px",
                    height: "30px",
                    fontWeight: 700,
                  }}
                >
                  ✕
                </button>
              </div>

              {/* 1. ชุมนุม */}
              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#881337" }}>1. กิจกรรมชุมนุม</div>
                <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "4px" }}>
                  {activeStudent.club.name ?? "ยังไม่พบชื่อในทะเบียนชุมนุม"}
                </div>
                {activeStudent.club.attendance && (
                  <div style={{ fontSize: "12px", color: "#475569", marginTop: "2px" }}>
                    มา {activeStudent.club.attendance.present} · ขาด {activeStudent.club.attendance.absent} · ลา{" "}
                    {activeStudent.club.attendance.leave} · สาย {activeStudent.club.attendance.late} (รวม{" "}
                    {activeStudent.club.attendance.total} ครั้ง)
                  </div>
                )}
                <div style={{ fontSize: "12px", marginTop: "4px" }}>
                  ผลประเมิน: <strong>{verdictBadge(activeStudent.club.evaluation).text}</strong>
                </div>
              </div>

              {/* 2. เครื่องแบบ (ม.ต้น) */}
              {activeStudent.uniform && (
                <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#1d4ed8" }}>
                    2. กิจกรรมเครื่องแบบ (ม.ต้น)
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "4px" }}>
                    {activeStudent.uniform.name ?? "ยังไม่พบสังกัดเครื่องแบบ"}
                  </div>
                  {activeStudent.uniform.attendance && (
                    <div style={{ fontSize: "12px", color: "#475569", marginTop: "2px" }}>
                      มา {activeStudent.uniform.attendance.present} · ขาด {activeStudent.uniform.attendance.absent} · ลา{" "}
                      {activeStudent.uniform.attendance.leave} · ป่วย {activeStudent.uniform.attendance.sick} (รวม{" "}
                      {activeStudent.uniform.attendance.total} ครั้ง)
                    </div>
                  )}
                  <div style={{ fontSize: "12px", marginTop: "4px" }}>
                    ผลประเมิน: <strong>{verdictBadge(activeStudent.uniform.evaluation).text}</strong>
                  </div>
                </div>
              )}

              {/* 3. เพื่อสังคมฯ */}
              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#15803d" }}>
                  3. กิจกรรมเพื่อสังคมและสาธารณประโยชน์
                </div>
                <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "4px" }}>
                  สะสม {fmtHours(activeStudent.volunteer.approvedMinutes)} (อนุมัติ{" "}
                  {activeStudent.volunteer.approvedCount} รายการ · รอตรวจ {activeStudent.volunteer.pendingCount})
                </div>
                <div style={{ fontSize: "12px", marginTop: "4px" }}>
                  ผลประเมิน: <strong>{verdictBadge(activeStudent.volunteer.evaluation).text}</strong>
                </div>
              </div>

              {/* 4. นศท. */}
              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#1e40af" }}>4. กิจกรรม นศท.</div>
                {activeStudent.rotc ? (
                  <>
                    <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "4px" }}>
                      นศท. ชั้นปีที่ {activeStudent.rotc.trainingYear ?? "—"}
                      {activeStudent.rotc.company ? ` · กองร้อย ${activeStudent.rotc.company}` : ""}
                      {activeStudent.rotc.platoon ? ` หมวด ${activeStudent.rotc.platoon}` : ""}
                      {activeStudent.rotc.squad ? ` หมู่ ${activeStudent.rotc.squad}` : ""}
                    </div>
                    <div style={{ fontSize: "12px", color: "#475569", marginTop: "2px" }}>
                      เช็กชื่อ: มา {activeStudent.rotc.present} · ขาด {activeStudent.rotc.absent} · ลา{" "}
                      {activeStudent.rotc.leave} (รวม {activeStudent.rotc.totalSessions} ครั้ง)
                    </div>
                    <div style={{ fontSize: "12px", color: "#475569", marginTop: "2px" }}>
                      จิตอาสา นศท.: {fmtHours(activeStudent.rotc.volunteerMinutes)}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                    ไม่ได้ลงทะเบียนกิจกรรม นศท. ในปีการศึกษานี้
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  /* ==================== โหมดเดสก์ท็อป (คงเดิม 100%) ==================== */
  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4 text-slate-900 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm">
        <div>
          <Link href="/" className="text-sm text-slate-600 hover:underline">
            ← หน้าหลักระบบกิจกรรม
          </Link>
          <h1 className="mt-1 text-xl font-bold">ห้องเรียนของฉัน</h1>
        </div>
        <div className="flex items-center gap-3">
          {result && <span className="text-sm">ปีการศึกษา {result.academicYear}</span>}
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
          กำลังโหลดข้อมูล…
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
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <h2 className="font-bold">
                    ม.{room.grade}/{room.room} · {room.students.length} คน
                  </h2>
                  <input
                    aria-label="ค้นหานักเรียน"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="ค้นหารหัสหรือชื่อ"
                    className="w-full rounded-xl border px-3 py-2 text-sm sm:w-72"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="px-4 py-3">เลขที่</th>
                        <th className="px-4 py-3">รหัสนักเรียน</th>
                        <th className="px-4 py-3">ชื่อ–นามสกุล</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.map((s) => (
                        <tr key={s.student_card} className="border-t">
                          <td className="px-4 py-3">{s.no ?? "—"}</td>
                          <td className="px-4 py-3">{s.student_card}</td>
                          <td className="px-4 py-3">{s.name}</td>
                        </tr>
                      ))}
                      {filteredStudents.length === 0 && (
                        <tr>
                          <td colSpan={3} className="p-6 text-center text-slate-500">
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
