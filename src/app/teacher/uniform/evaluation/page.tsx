"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import { SearchableSelect } from "@/components/sa/ClubChoicePicker";

type Evaluation = "PASS" | "FAIL" | "PENDING";
type Activity = {
  id: string;
  activity_name: string;
  grade_level: string;
  grade: string;
  assignment_role: "TEACHER" | "ADMIN";
};
type Student = {
  id: string;
  name: string;
  grade: string;
  room: string;
  no: number | string | null;
  level_1: string;
  level_2: string;
  level_3: string;
  counts: { present: number; absent: number; leave: number; sick: number; unrecorded: number };
  result: Evaluation;
};
type Report = {
  item: Activity;
  year: string;
  semester: number;
  from: string;
  to: string;
  rows: Student[];
  sessionCount: number;
  unmatched: number;
  duplicateCollapsed: number;
  revision: number;
  updatedAt: string | null;
  evidenceFrom: string | null;
  evidenceTo: string | null;
  historicalEvaluations: number;
};
type Identity = {
  year: string;
  teacherName: string;
  admin: boolean;
  items: Activity[];
  review: number;
  initial?: Report;
  defaultSemester?: number;
  registryReady?: boolean;
};

const label: Record<Evaluation, string> = { PASS: "ผ", FAIL: "มผ", PENDING: "รอ" };
const choices: [Evaluation, string][] = [
  ["PASS", "ผ"],
  ["FAIL", "มผ"],
  ["PENDING", "รอ"],
];
const api = "/api/teacher/uniform-evaluation";

function message(e: unknown) {
  return e instanceof Error ? e.message : "เกิดข้อผิดพลาด กรุณาลองใหม่";
}

function evalColor(v: Evaluation) {
  if (v === "PASS") return "border-emerald-300 bg-emerald-50 text-emerald-900";
  if (v === "FAIL") return "border-rose-300 bg-rose-50 text-rose-900";
  return "border-slate-300 bg-white text-slate-700";
}

export default function UniformEvaluationPage() {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;
  const [menuOpen, setMenuOpen] = useState(false);

  const [identity, setIdentity] = useState<Identity | null>(null);
  const [selected, setSelected] = useState("");
  const [semester, setSemester] = useState("2");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [results, setResults] = useState<Record<string, Evaluation>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");
  const active = useRef(0);
  const userId = useRef<string | null>(null);

  async function call(params: URLSearchParams, payload?: unknown) {
    const { data, error: authError } = await supabase.auth.getSession();
    if (authError || !data.session?.access_token) throw Error("กรุณาเข้าสู่ระบบ Google โรงเรียน");
    if (payload && userId.current !== data.session.user.id) {
      throw Error("บัญชีผู้ใช้เปลี่ยน กรุณาโหลดข้อมูลใหม่");
    }
    userId.current = data.session.user.id;
    const response = await fetch(api + "?" + params.toString(), {
      method: payload ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        ...(payload ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) {
      throw Error(body?.error || `ไม่สามารถอ่าน/บันทึกข้อมูล (${response.status})`);
    }
    return body;
  }

  function receive(value: Report) {
    setReport(value);
    setSelected(value.item.id);
    setSemester(String(value.semester));
    setFrom(value.from);
    setTo(value.to);
    setResults(Object.fromEntries(value.rows.map((r) => [r.id, r.result])));
    setDirty(false);
  }

  async function boot() {
    const n = ++active.current;
    setLoading(true);
    setError("");
    setIdentity(null);
    setReport(null);
    setDirty(false);
    try {
      const data = (await call(new URLSearchParams({ initial: "1" }))) as Identity;
      if (n !== active.current) return;
      setIdentity(data);
      setSemester(String(data.defaultSemester ?? 2));
      if (data.initial) receive(data.initial);
    } catch (e) {
      if (n === active.current) setError(message(e));
    } finally {
      if (n === active.current) setLoading(false);
    }
  }

  useEffect(() => {
    void boot();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" && userId.current !== null && userId.current !== session?.user.id) ||
        event === "USER_UPDATED"
      ) {
        ++active.current;
        userId.current = session?.user.id ?? null;
        setReport(null);
        setIdentity(null);
        setDirty(false);
        setError("บัญชีเปลี่ยน กรุณากดโหลดข้อมูลใหม่");
        setLoading(false);
      }
    });
    return () => {
      ++active.current;
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function confirmDiscard() {
    if (!dirty) return true;
    const ask = await Swal.fire({
      icon: "warning",
      title: "ยังไม่ได้บันทึกผลประเมิน",
      text: "การเปลี่ยนรายการจะทิ้งค่าที่แก้ไว้",
      showCancelButton: true,
      confirmButtonText: "เปลี่ยนรายการ",
      cancelButtonText: "กลับไปบันทึก",
      confirmButtonColor: "#991b1b",
    });
    return ask.isConfirmed;
  }

  async function load(id: string, nextTerm = semester, start = from, end = to) {
    if (!id || loading || saving || !(await confirmDiscard())) return;
    const n = ++active.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ id, semester: nextTerm });
      if (start) params.set("from", start);
      if (end) params.set("to", end);
      const value = (await call(params)) as Report;
      if (n === active.current) receive(value);
    } catch (e) {
      if (n === active.current) setError(message(e));
    } finally {
      if (n === active.current) setLoading(false);
    }
  }

  function edit(id: string, value: Evaluation) {
    if (loading || saving || !report) return;
    setResults((old) => ({ ...old, [id]: value }));
    setDirty(true);
  }

  async function bulk(onlyPending: boolean) {
    if (!report || loading || saving) return;
    const chosen = report.rows.filter((row) => !onlyPending || results[row.id] === "PENDING");
    const changed = chosen.filter((row) => results[row.id] !== "PASS");
    if (!changed.length) return;
    const replacingFail = changed.filter((row) => results[row.id] === "FAIL").length;
    const question = await Swal.fire({
      icon: "question",
      title: onlyPending ? "ให้ ผ เฉพาะคนที่ยังไม่ประเมิน" : "ประเมินผ่านทั้งหมด",
      html: `แก้ไข <b>${changed.length} คน</b>${
        replacingFail ? `<br><strong style="color:#b91c1c">จะเปลี่ยนผล มผ เดิม ${replacingFail} คน</strong>` : ""
      }<br>ยังต้องกดบันทึกผลด้านล่าง`,
      showCancelButton: true,
      confirmButtonText: "ยืนยันแก้ไข",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#991b1b",
    });
    if (!question.isConfirmed) return;
    setResults((old) => ({ ...old, ...Object.fromEntries(chosen.map((row) => [row.id, "PASS" as Evaluation])) }));
    setDirty(true);
  }

  async function save() {
    if (!report || !dirty || loading || saving || report.unmatched > 0) return;
    if (from !== report.from || to !== report.to || semester !== String(report.semester)) {
      setError("ช่วงหลักฐานหรือภาคเรียนเปลี่ยน กรุณากดดูหลักฐานก่อนบันทึกผล");
      return;
    }
    const counts = { PASS: 0, FAIL: 0, PENDING: 0 };
    for (const row of report.rows) counts[results[row.id] ?? "PENDING"]++;
    const c = await Swal.fire({
      icon: "question",
      title: "ยืนยันผลประเมินกิจกรรมเครื่องแบบ",
      html: `${report.item.activity_name} ${report.item.grade_level} ภาคเรียนที่ ${semester}<br><b>ผ ${counts.PASS} / มผ ${counts.FAIL} / รอ ${counts.PENDING}</b>`,
      showCancelButton: true,
      confirmButtonText: "บันทึกผลประเมิน",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#991b1b",
    });
    if (!c.isConfirmed) return;
    const n = ++active.current;
    setSaving(true);
    setError("");
    try {
      await call(new URLSearchParams(), {
        id: report.item.id,
        semester,
        from,
        to,
        revision: report.revision,
        confirmed: true,
        results: report.rows.map((r) => ({ id: r.id, result: results[r.id] })),
      });
      const latest = (await call(new URLSearchParams({ id: report.item.id, semester, from, to }))) as Report;
      if (n === active.current) {
        receive(latest);
        await Swal.fire({ icon: "success", title: "บันทึกผลประเมินสำเร็จ", confirmButtonColor: "#991b1b" });
      }
    } catch (e) {
      if (n === active.current) {
        setError(message(e));
        await Swal.fire({ icon: "error", title: "บันทึกไม่สำเร็จ", text: message(e), confirmButtonColor: "#991b1b" });
      }
    } finally {
      if (n === active.current) setSaving(false);
    }
  }

  const visible =
    report?.rows.filter((r) =>
      `${r.name} ${r.id} ${r.room} ${r.no}`.toLowerCase().includes(query.trim().toLowerCase())
    ) ?? [];
  const totals = { PASS: 0, FAIL: 0, PENDING: 0 };
  for (const row of report?.rows ?? []) totals[results[row.id] ?? "PENDING"]++;

  return (
    <main
      data-ckw-dirty={dirty}
      data-ckw-saving={saving}
      className={isAppMode ? "space-y-2.5 text-slate-800" : "mx-auto max-w-6xl space-y-3 p-3 pb-24 text-slate-800"}
    >
      {!isAppMode && (
        <>
          <header className="rounded-xl bg-red-800 p-3 text-white shadow-sm sm:p-4">
            <Link href="/" prefetch={false} className="text-xs underline">
              ← กลับหน้าหลักระบบกิจกรรม
            </Link>
            <h1 className="mt-1 text-lg font-bold">⚜️ ประเมินผลกิจกรรมเครื่องแบบ ผ/มผ</h1>
            <p className="text-xs text-red-100">แยกภาคเรียน · ครูประเมินเอง · ไม่ใช้ผลเช็กชื่อคำนวณผ่านอัตโนมัติ</p>
          </header>
          <nav className="flex flex-wrap gap-2 text-xs">
            <Link className="rounded-lg border bg-white px-3 py-2" href="/teacher/uniform" prefetch={false}>
              เช็กชื่อเครื่องแบบ
            </Link>
            <Link className="rounded-lg border bg-white px-3 py-2" href="/teacher/club/evaluation" prefetch={false}>
              ประเมินชุมนุม
            </Link>
            <Link className="rounded-lg border bg-white px-3 py-2" href="/teacher/evaluations" prefetch={false}>
              ภาพรวมการประเมิน
            </Link>
          </nav>
        </>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 sm:text-sm">
          {error}
          <button type="button" className="ml-3 underline" onClick={() => void boot()}>
            โหลดใหม่
          </button>
        </div>
      )}

      <section className="rounded-xl border bg-white p-2.5 shadow-sm sm:p-3">
        {isAppMode ? (
          <>
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <SearchableSelect
                  label="กิจกรรม"
                  items={(identity?.items ?? []).map((x) => ({
                    value: x.id,
                    label: `${x.activity_name} (${x.grade_level})`,
                  }))}
                  value={selected}
                  onChange={(v) => void load(v)}
                  disabled={loading || saving || !identity?.items.length}
                />
              </div>
              <select
                aria-label="ภาคเรียน"
                value={semester}
                onChange={(e) => void load(selected, e.target.value, "", "")}
                disabled={loading || saving || !selected}
                className="min-h-10 shrink-0 rounded-lg border px-2 text-xs font-bold"
              >
                <option value="1">เทอม 1</option>
                <option value="2">เทอม 2</option>
              </select>
              <button
                type="button"
                aria-label="เมนูเพิ่มเติม"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-lg font-bold text-slate-700"
              >
                {menuOpen ? "✕" : "☰"}
              </button>
            </div>

            {menuOpen && (
              <div className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-xs">
                <p className="px-1 text-[11px] text-slate-500">
                  {identity?.teacherName || "บัญชีครู"} · ปี {identity?.year || "—"}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="date"
                    aria-label="หลักฐานตั้งแต่"
                    className="rounded-lg border p-1.5 text-xs"
                    value={from}
                    disabled={loading || saving}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                  <input
                    type="date"
                    aria-label="ถึงวันที่"
                    className="rounded-lg border p-1.5 text-xs"
                    value={to}
                    disabled={loading || saving}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={loading || saving || !selected}
                    onClick={() => {
                      setMenuOpen(false);
                      void load(selected, semester, from, to);
                    }}
                    className="min-h-9 rounded-lg bg-slate-700 px-2 font-semibold text-white disabled:opacity-50"
                  >
                    ↻ โหลดตามวันที่
                  </button>
                  <button
                    type="button"
                    disabled={saving || !report || report.unmatched > 0}
                    onClick={() => {
                      setMenuOpen(false);
                      void bulk(true);
                    }}
                    className="min-h-9 rounded-lg bg-green-700 px-2 font-semibold text-white disabled:opacity-50"
                  >
                    ให้ ผ ที่เหลือ
                  </button>
                  <button
                    type="button"
                    disabled={saving || !report || report.unmatched > 0}
                    onClick={() => {
                      setMenuOpen(false);
                      void bulk(false);
                    }}
                    className="col-span-2 min-h-9 rounded-lg border border-red-200 px-2 font-semibold text-red-800 disabled:opacity-50"
                  >
                    ผ่านทั้งหมด (รวมแก้ มผ)
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {identity?.registryReady === false && (
              <p className="mb-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
                ปีทะเบียนไม่ตรงปีการศึกษาปัจจุบัน ระบบป้องกันการบันทึกผลลงปีเก่า กรุณาติดต่อแอดมิน
              </p>
            )}
            <p className="mb-2 text-xs text-slate-600">
              {identity?.teacherName || "กำลังตรวจสอบบัญชี"} · ปีการศึกษา {identity?.year || "—"}
              {identity?.admin ? " · ผู้ดูแลระบบ" : ""}
            </p>
            <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end">
              <SearchableSelect
                label="กิจกรรม / ระดับชั้น"
                items={(identity?.items ?? []).map((x) => ({
                  value: x.id,
                  label: `${x.activity_name} (${x.grade_level})`,
                }))}
                value={selected}
                onChange={(v) => void load(v)}
                disabled={loading || saving || !identity?.items.length}
              />
              <label className="text-xs font-semibold">
                ภาคเรียน
                <select
                  value={semester}
                  onChange={(e) => void load(selected, e.target.value, "", "")}
                  disabled={loading || saving || !selected}
                  className="mt-1 w-full rounded-lg border px-2 py-2 text-sm"
                >
                  <option value="1">ภาคเรียนที่ 1</option>
                  <option value="2">ภาคเรียนที่ 2</option>
                </select>
              </label>
              <label className="text-xs font-semibold">
                หลักฐานตั้งแต่
                <input
                  type="date"
                  className="mt-1 w-full rounded-lg border p-2 text-sm"
                  value={from}
                  disabled={loading || saving}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="text-xs font-semibold">
                ถึงวันที่
                <input
                  type="date"
                  className="mt-1 w-full rounded-lg border p-2 text-sm"
                  value={to}
                  disabled={loading || saving}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
              <button
                className="rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                disabled={loading || saving || !selected}
                onClick={() => void load(selected, semester, from, to)}
              >
                ดูหลักฐาน
              </button>
            </div>
          </>
        )}
      </section>

      {loading && (
        <p role="status" className="text-center text-xs text-slate-500 sm:text-sm">
          กำลังโหลดรายชื่อและผลประเมิน...
        </p>
      )}
      {identity && !identity.items.length && !loading && (
        <p className="rounded-xl border bg-amber-50 p-3 text-sm">ยังไม่พบกิจกรรมเครื่องแบบที่บัญชีนี้ได้รับสิทธิ์</p>
      )}

      {report && !loading && (
        <section className="space-y-2.5 rounded-xl border bg-white p-2.5 shadow-sm sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold">{report.rows.length} คน</span>
            <div className="flex gap-1.5">
              <span className="rounded-md bg-green-50 px-2 py-1 font-semibold text-green-800">ผ {totals.PASS}</span>
              <span className="rounded-md bg-red-50 px-2 py-1 font-semibold text-red-800">มผ {totals.FAIL}</span>
              <span className="rounded-md bg-slate-100 px-2 py-1 font-semibold">รอ {totals.PENDING}</span>
            </div>
          </div>

          {report.unmatched > 0 && (
            <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
              พบข้อมูลนักเรียนไม่ตรงทะเบียนกลาง {report.unmatched} รายการ จึงปิดการบันทึกชั่วคราว
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!isAppMode && (
              <>
                <button
                  type="button"
                  onClick={() => void bulk(false)}
                  disabled={saving || report.unmatched > 0}
                  className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-800"
                >
                  ผ่านทั้งหมด (รวมแก้ มผ)
                </button>
                <button
                  type="button"
                  onClick={() => void bulk(true)}
                  disabled={saving || report.unmatched > 0}
                  className="rounded-lg bg-green-700 px-3 py-2 text-xs font-semibold text-white"
                >
                  ให้ ผ เฉพาะที่ยังไม่ประเมิน
                </button>
              </>
            )}
            <input
              aria-label="ค้นหานักเรียน"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อ / รหัส / ห้อง"
              className="w-full rounded-lg border px-2.5 py-2 text-xs sm:ml-auto sm:max-w-xs sm:text-sm"
            />
          </div>

          <div className="overflow-x-auto rounded-lg border">
            {isAppMode ? (
              <table className="w-full min-w-[320px] table-fixed text-xs">
                <thead className="bg-slate-100 text-slate-800">
                  <tr>
                    <th className="w-[46%] p-1.5 text-left">ชื่อ-สกุล</th>
                    <th className="w-[26%] p-1.5 text-center">มา/ลา/ขาด</th>
                    <th className="w-[28%] p-1.5 text-center">ประเมิน</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visible.map((row, index) => {
                    const val = results[row.id] ?? "PENDING";
                    return (
                      <tr key={row.id} className="odd:bg-white even:bg-slate-50">
                        <td className="break-words p-1.5">
                          <span className="font-semibold text-slate-900">
                            {index + 1}. {row.name}
                          </span>
                          <span className="block text-[10px] text-slate-500">
                            ม.{row.grade}/{row.room} · เลขที่ {row.no ?? "—"}
                          </span>
                        </td>
                        <td className="p-1.5 text-center text-[11px] tabular-nums text-slate-700">
                          {row.counts.present}/{row.counts.leave + row.counts.sick}/{row.counts.absent}
                        </td>
                        <td className="p-1">
                          <select
                            aria-label={`${row.name} ผลประเมิน`}
                            disabled={saving}
                            value={val}
                            onChange={(e) => edit(row.id, e.target.value as Evaluation)}
                            className={`min-h-10 w-full rounded-md border px-1.5 text-sm font-bold ${evalColor(val)}`}
                          >
                            {choices.map(([value, text]) => (
                              <option key={value} value={value}>
                                {text}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full min-w-[830px] table-fixed text-sm">
                <thead className="bg-slate-50 text-xs text-slate-800">
                  <tr>
                    <th className="w-[5%] px-1 py-2 text-center">ลำดับ</th>
                    <th className="w-[29%] px-2 py-2 text-left">ชื่อ-สกุล</th>
                    <th className="w-[9%] px-1 py-2 text-center">ชั้น/ห้อง</th>
                    <th className="w-[7%] px-1 py-2 text-center">เลขที่</th>
                    <th className="w-[6%] px-1 py-2 text-center">มา</th>
                    <th className="w-[6%] px-1 py-2 text-center">ลา</th>
                    <th className="w-[6%] px-1 py-2 text-center">ป่วย</th>
                    <th className="w-[6%] px-1 py-2 text-center">ขาด</th>
                    <th className="w-[9%] px-1 py-2 text-center">ยังไม่บันทึก</th>
                    <th className="w-[17%] px-1 py-2 text-center">ผลประเมิน</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row, index) => (
                    <tr key={row.id} className="border-t">
                      <td className="px-1 py-2 text-center text-slate-600">{index + 1}</td>
                      <td className="break-words px-2 py-2 font-medium">{row.name}</td>
                      <td className="px-1 py-2 text-center">
                        ม.{row.grade}/{row.room}
                      </td>
                      <td className="px-1 py-2 text-center">{row.no ?? "—"}</td>
                      <td className="text-center">{row.counts.present}</td>
                      <td className="text-center">{row.counts.leave}</td>
                      <td className="text-center">{row.counts.sick}</td>
                      <td className="text-center">{row.counts.absent}</td>
                      <td className="text-center text-slate-500">{row.counts.unrecorded}</td>
                      <td className="px-1 py-2">
                        <div className="flex justify-center gap-1">
                          {choices.map(([value, text]) => (
                            <button
                              key={value}
                              type="button"
                              disabled={saving}
                              onClick={() => edit(row.id, value)}
                              aria-label={`${row.name} ${label[value]}`}
                              aria-pressed={results[row.id] === value}
                              className={`rounded-lg border px-2 py-1 text-xs font-semibold ${
                                results[row.id] === value
                                  ? value === "PASS"
                                    ? "border-green-700 bg-green-700 text-white"
                                    : value === "FAIL"
                                    ? "border-red-700 bg-red-700 text-white"
                                    : "border-slate-600 bg-slate-600 text-white"
                                  : "bg-white text-slate-600"
                              }`}
                            >
                              {text}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t bg-white/95 py-2 backdrop-blur-sm">
            <span className="text-xs text-slate-500">{dirty ? "ยังไม่บันทึกการแก้ไข" : "บันทึกแล้ว"}</span>
            <button
              type="button"
              className="min-h-10 rounded-xl bg-red-800 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!dirty || loading || saving || report.unmatched > 0}
              onClick={() => void save()}
            >
              {saving ? "กำลังบันทึก..." : "💾 บันทึกผล"}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
