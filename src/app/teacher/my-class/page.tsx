"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Student = { student_card: string; name: string; no: number | null };
type Room = { grade: string; room: string; students: Student[] };
type Result = { academicYear: string; rooms: Room[] };

export default function MyClassPage() {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;

  const [result, setResult] = useState<Result | null>(null);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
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
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (seq !== request.current) return;
      if (authError || !auth.user) {
        setError("กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน");
        return;
      }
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
        console.error("My class RPC", rpcError.code);
        return;
      }
      if (!data || !Array.isArray(data.rooms)) {
        setError("ไม่สามารถโหลดข้อมูลได้");
        return;
      }
      const next = data as Result;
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
  const q = search.trim().toLowerCase();
  const students = (room?.students ?? []).filter(
    (s) =>
      !q ||
      String(s.student_card).includes(q) ||
      String(s.name).toLowerCase().includes(q) ||
      String(s.no ?? "") === q
  );

  /* ==================== โหมดแอปฯ มือถือ (/ckw-activity) ==================== */
  if (isAppMode) {
    return (
      <main
        style={{
          maxWidth: "100%",
          padding: "12px 12px 28px",
          color: "#0f172a",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        {/* แถบสรุปด้านบน + ปุ่มรีเฟรช */}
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
            <h1
              style={{
                margin: 0,
                fontSize: "16px",
                fontWeight: 800,
                color: "#881337",
                lineHeight: 1.25,
              }}
            >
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
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            ↻ รีเฟรช
          </button>
        </div>

        {/* สถานะโหลด / Error / ไม่มีห้อง */}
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
            กำลังโหลดรายชื่อห้องเรียน…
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
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
            }}
          >
            <span>{error}</span>
            <Link
              href="/ckw-activity"
              style={{
                color: "#881337",
                fontWeight: 700,
                textDecoration: "underline",
              }}
            >
              กลับหน้าแรกแอปฯ
            </Link>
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
          result && (
            <>
              {/* การ์ดตัวกรอง: Dropdown เลือกห้อง + ช่องค้นหา */}
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f0",
                  padding: "12px",
                  boxShadow: "0 2px 8px rgba(15,23,42,0.04)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <label
                    htmlFor="my-class-room-select"
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#475569",
                    }}
                  >
                    เลือกห้องเรียน ({result.rooms.length} ห้อง)
                  </label>
                  <select
                    id="my-class-room-select"
                    value={selected}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      setSearch("");
                    }}
                    style={{
                      width: "100%",
                      height: "42px",
                      borderRadius: "12px",
                      border: "1.5px solid #fda4af",
                      background: "#fff1f2",
                      color: "#881337",
                      padding: "0 12px",
                      fontSize: "14px",
                      fontWeight: 700,
                      outline: "none",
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
                </div>

                {/* ช่องค้นหา */}
                {room && (
                  <div style={{ position: "relative" }}>
                    <input
                      aria-label="ค้นหานักเรียน"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="ค้นหาเลขที่ รหัส หรือชื่อนักเรียน…"
                      style={{
                        width: "100%",
                        height: "40px",
                        borderRadius: "12px",
                        border: "1px solid #cbd5e1",
                        background: "#f8fafc",
                        padding: search ? "0 36px 0 12px" : "0 12px",
                        fontSize: "14px",
                        color: "#0f172a",
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                    {search && (
                      <button
                        type="button"
                        aria-label="ล้างคำค้นหา"
                        onClick={() => setSearch("")}
                        style={{
                          position: "absolute",
                          right: "8px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          width: "24px",
                          height: "24px",
                          borderRadius: "9999px",
                          border: "none",
                          background: "#e2e8f0",
                          color: "#475569",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* รายชื่อนักเรียน: 1 คนต่อ 1 แถว */}
              {room && (
                <section
                  style={{
                    background: "#ffffff",
                    borderRadius: "16px",
                    border: "1px solid #e2e8f0",
                    overflow: "hidden",
                    boxShadow: "0 2px 8px rgba(15,23,42,0.04)",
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
                    <h2 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>
                      รายชื่อนักเรียน ม.{room.grade}/{room.room}
                    </h2>
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 700,
                        background: "rgba(255,255,255,0.2)",
                        padding: "2px 8px",
                        borderRadius: "9999px",
                      }}
                    >
                      {q ? `${students.length}/${room.students.length} คน` : `${room.students.length} คน`}
                    </span>
                  </div>

                  {students.length === 0 ? (
                    <div
                      style={{
                        padding: "28px 16px",
                        textAlign: "center",
                        fontSize: "14px",
                        color: "#64748b",
                      }}
                    >
                      ไม่พบรายชื่อนักเรียน
                    </div>
                  ) : (
                    <div>
                      {students.map((s, idx) => (
                        <div
                          key={s.student_card}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            padding: "10px 12px",
                            borderBottom:
                              idx < students.length - 1 ? "1px solid #f1f5f9" : "none",
                            background: idx % 2 === 0 ? "#ffffff" : "#fcfcfd",
                          }}
                        >
                          {/* เลขที่ */}
                          <span
                            style={{
                              flexShrink: 0,
                              minWidth: "30px",
                              height: "30px",
                              borderRadius: "10px",
                              background: "#fff1f2",
                              border: "1px solid #fecdd3",
                              color: "#881337",
                              fontSize: "13px",
                              fontWeight: 800,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {s.no ?? "—"}
                          </span>

                          {/* ชื่อ–นามสกุล */}
                          <div
                            title={s.name}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              fontSize: "14px",
                              fontWeight: 600,
                              color: "#0f172a",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {s.name}
                          </div>

                          {/* รหัสนักเรียน */}
                          <span
                            style={{
                              flexShrink: 0,
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "#475569",
                              background: "#f1f5f9",
                              border: "1px solid #e2e8f0",
                              borderRadius: "8px",
                              padding: "3px 8px",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {s.student_card}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )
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
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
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
                      selected === key
                        ? "border-red-700 bg-red-50"
                        : "bg-white hover:border-red-300"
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
                      {students.map((s) => (
                        <tr key={s.student_card} className="border-t">
                          <td className="px-4 py-3">{s.no ?? "—"}</td>
                          <td className="px-4 py-3">{s.student_card}</td>
                          <td className="px-4 py-3">{s.name}</td>
                        </tr>
                      ))}
                      {students.length === 0 && (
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
