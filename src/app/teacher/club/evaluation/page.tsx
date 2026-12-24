"use client";

import { saConfirm } from "@/lib/sa-dialog";
import { singleRead } from "@/lib/ckw-perf/pending";
import { SearchableSelect } from "@/components/sa/ClubChoicePicker";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { ClubAccessItem } from "@/lib/sa-club-access";
import { buildPassAllDraft, type Evaluation } from "@/lib/sa-club-evaluation-bulk";

const evaluations: Evaluation[] = ["PASS", "FAIL", "PENDING"];
const resultLabel: Record<Evaluation, string> = { PASS: "ผ", FAIL: "มผ", PENDING: "รอ" };
type Status = "PRESENT" | "ABSENT" | "LEAVE" | "LATE";
type Identity = {
  items: ClubAccessItem[];
  year: string;
  today: string;
  teacherName: string;
  admin: boolean;
  defaultSemester?: number;
  termStart?: string;
  termEnd?: string;
  termWindows?: Record<string, { startsOn: string; endsOn: string }>;
  registryReady?: boolean;
};
type Student = {
  student_id: string;
  full_name: string;
  grade_level: string;
  classroom: string;
  no: number | string | null;
  counts: Record<Status, number>;
  recorded: number;
  missing: number;
};
type Report = {
  year: string;
  club: ClubAccessItem;
  start: string;
  end: string;
  sessionCount: number;
  rows: Student[];
  unmatched: number;
  duplicateCollapsed: number;
  historicalMarks: number;
  invalidMarks: number;
  semester: number;
  results: Record<string, Evaluation>;
  revision: number;
  updatedAt: string | null;
  evidenceFrom: string | null;
  evidenceTo: string | null;
  canEdit: boolean;
  historicalEvaluations: number;
};

const statuses = ["PRESENT", "ABSENT", "LEAVE", "LATE"] as const;
const label = (item: ClubAccessItem, items: ClubAccessItem[]) =>
  items.filter((x) => x.club_name === item.club_name).length > 1
    ? `${item.club_name} · ${item.sourceTitle}`
    : item.club_name;
const endpoint = "/api/teacher/club-attendance";

function evalColor(v: Evaluation) {
  if (v === "PASS") return "border-emerald-300 bg-emerald-50 text-emerald-900";
  if (v === "FAIL") return "border-rose-300 bg-rose-50 text-rose-900";
  return "border-slate-300 bg-white text-slate-700";
}

export default function ClubEvaluation() {
  const router = useRouter();
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;
  const [menuOpen, setMenuOpen] = useState(false);

  const [identity, setIdentity] = useState<Identity | null>(null);
  const [id, setId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [semester, setSemester] = useState("");
  const [results, setResults] = useState<Record<string, Evaluation>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const seq = useRef(0);
  const account = useRef<string | null>(null);

  async function request(params: URLSearchParams, n: number, payload?: unknown) {
    const { data, error } = await supabase.auth.getSession();
    if (n !== seq.current) return null;
    if (error || !data.session) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");
    if (payload && account.current !== data.session.user.id) {
      throw new Error("บัญชีเปลี่ยนแปลง กรุณาโหลดสิทธิ์ใหม่ก่อนบันทึก");
    }
    account.current = data.session.user.id;
    const token = data.session.access_token;
    const run = async () => {
      const res = await fetch(endpoint + "?" + params.toString(), {
        method: payload ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(payload ? { "Content-Type": "application/json" } : {}),
        },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) throw new Error(body?.error || "โหลดข้อมูลไม่สำเร็จ");
      return body;
    };
    return payload ? run() : singleRead(token, endpoint + "?" + params.toString(), run);
  }

  async function init() {
    const n = ++seq.current;
    setLoading(true);
    setError("");
    setIdentity(null);
    setReport(null);
    setResults({});
    setSaving(false);
    setNotice("");
    setId("");
    try {
      const body = (await request(new URLSearchParams(), n)) as Identity | null;
      if (n !== seq.current || !body) return;
      setIdentity(body);
      const params = new URLSearchParams(window.location.search);
      const chosen = params.get("id");
      const term = params.get("semester");
      setId(
        body.admin && body.items.some((i) => i.id === chosen)
          ? chosen!
          : body.items.length === 1
          ? body.items[0].id
          : ""
      );
      setFrom(body.termStart ?? "");
      setTo(body.termEnd && body.termEnd < body.today ? body.termEnd : body.today);
      setSemester(body.admin && (term === "1" || term === "2") ? term : String(body.defaultSemester ?? ""));
    } catch (e) {
      if (n === seq.current) setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }

  useEffect(() => {
    void init();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      if (
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" && account.current !== null && account.current !== next) ||
        event === "USER_UPDATED"
      ) {
        ++seq.current;
        setIdentity(null);
        setReport(null);
        setResults({});
        setSaving(false);
        setNotice("");
        setId("");
        setLoading(false);
        setError("บัญชีเปลี่ยนแปลง กรุณาโหลดสิทธิ์ใหม่");
      }
      account.current = next;
    });
    return () => {
      ++seq.current;
      subscription.unsubscribe();
    };
  }, []);

  async function load() {
    const n = ++seq.current;
    setReport(null);
    setError("");
    setLoading(true);
    setQuery("");
    try {
      const body = (await request(
        new URLSearchParams({ mode: "evaluation", id, semester, from, to }),
        n
      )) as Report | null;
      if (n === seq.current && body) {
        setReport(body);
        setResults(body.results);
        setNotice("");
      }
    } catch (e) {
      if (n === seq.current) setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }

  const dirty = !!report && report.rows.some((r) => results[r.student_id] !== report.results[r.student_id]);
  async function canLeave() {
    return !saving && (!dirty || (await saConfirm("มีผลที่ยังไม่บันทึก ต้องการออกหรือไม่?")));
  }
  function reset() {
    setReport(null);
    setResults({});
    setError("");
    setNotice("");
    setQuery("");
  }

  useEffect(() => {
    if (!dirty && !saving) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, saving]);

  async function save() {
    if (!report || !report.canEdit || saving || !dirty) return;
    if (
      !(await saConfirm(
        "ยืนยันบันทึกผลประเมินภาคเรียน " +
          semester +
          " ตามการพิจารณาของ" +
          (identity?.admin ? "แอดมินแทนครู" : "ครู") +
          "?"
      ))
    ) {
      return;
    }
    const n = ++seq.current;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const body = await request(new URLSearchParams(), n, {
        mode: "evaluation",
        id,
        semester,
        from: report.start,
        to: report.end,
        revision: report.revision,
        confirmed: true,
        results: report.rows.map((r) => ({
          student_id: r.student_id,
          result: results[r.student_id] ?? "PENDING",
        })),
      });
      if (n === seq.current && body) {
        setReport({
          ...report,
          results: { ...results },
          revision: body.revision,
          updatedAt: body.updatedAt,
          evidenceFrom: report.start,
          evidenceTo: report.end,
        });
        setNotice("บันทึกผลประเมินเรียบร้อย");
      }
    } catch (e) {
      if (n === seq.current) setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      if (n === seq.current) setSaving(false);
    }
  }

  const passAllAvailable = !!report?.canEdit && !saving && report.rows.some((r) => results[r.student_id] !== "PASS");
  async function passAll() {
    if (!report) return;
    const draft = buildPassAllDraft(report.rows, results, report.canEdit, saving);
    if (!draft) return;
    const warning = draft.failed ? `\nมีผล มผ ${draft.failed} คนที่จะถูกเปลี่ยนเป็น ผ` : "";
    if (
      !(await saConfirm(
        `กำหนดผล ผ ให้ทั้งชุมนุม ${report.club.club_name} ภาคเรียน ${report.semester} จำนวน ${draft.total} คน\nเปลี่ยนผล ${draft.changed} คน${warning}\nยืนยันหรือไม่?`
      ))
    ) {
      return;
    }
    setResults(draft.results);
    setNotice(`กำหนดผล ผ ทั้งชุมนุม ${draft.total} คนแล้ว กรุณากดบันทึก`);
  }

  async function passPending() {
    if (!report?.canEdit || saving) return;
    const ids = report.rows.filter((r) => (results[r.student_id] ?? "PENDING") === "PENDING").map((r) => r.student_id);
    if (
      !ids.length ||
      !(await saConfirm(
        `กำหนด ผ เฉพาะ ${ids.length} คนที่ยังไม่ประเมินใน ${report.club.club_name} ภาคเรียน ${report.semester}?`
      ))
    ) {
      return;
    }
    setResults((old) => ({ ...old, ...Object.fromEntries(ids.map((sid) => [sid, "PASS" as const])) }));
    setNotice(`กำหนด ผ ให้ ${ids.length} คนแล้ว กรุณากดบันทึก`);
  }

  const visible =
    report?.rows.filter((r) =>
      `${r.full_name} ${r.student_id} ${r.grade_level}/${r.classroom}`.toLowerCase().includes(query.trim().toLowerCase())
    ) ?? [];

  return (
    <main
      data-ckw-dirty={dirty}
      data-ckw-saving={saving}
      className={isAppMode ? "min-h-0 bg-transparent text-slate-800" : "min-h-screen bg-slate-50 p-2 text-slate-800 sm:p-4"}
    >
      <div className={isAppMode ? "space-y-2.5" : "mx-auto max-w-5xl space-y-3"}>
        {!isAppMode && (
          <header className="rounded-xl bg-red-800 px-4 py-3 text-white">
            <Link
              href="/teacher/club"
              onClick={async (e) => {
                if (!dirty && !saving) return;
                e.preventDefault();
                const url = e.currentTarget.href;
                if (await canLeave()) router.push(url);
              }}
              prefetch={false}
              className="text-xs underline"
            >
              ← กลับหน้าเช็กชื่อ
            </Link>
            {identity?.admin && (
              <Link
                href="/admin/club-attendance"
                onClick={async (e) => {
                  if (!dirty && !saving) return;
                  e.preventDefault();
                  const url = e.currentTarget.href;
                  if (await canLeave()) router.push(url);
                }}
                prefetch={false}
                className="ml-4 text-xs underline"
              >
                ติดตามรายวัน
              </Link>
            )}
            {identity?.admin && (
              <Link
                href="/admin/club-evaluation"
                onClick={async (e) => {
                  if (!dirty && !saving) return;
                  e.preventDefault();
                  const url = e.currentTarget.href;
                  if (await canLeave()) router.push(url);
                }}
                prefetch={false}
                className="ml-4 text-xs underline"
              >
                ติดตามผลประเมินทุกชุมนุม
              </Link>
            )}
            <h1 className="text-lg font-bold">ประเมินผลกิจกรรมชุมนุม ผ/มผ</h1>
            <p className="text-xs opacity-90">
              {identity ? `${identity.teacherName} · ปี ${identity.year}` : "โรงเรียนเชียงคำวิทยาคม"}
            </p>
          </header>
        )}

        {notice && (
          <p role="status" className="rounded-lg bg-emerald-50 p-2 text-xs font-semibold text-emerald-800 sm:text-sm">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs text-red-800 sm:text-sm">
            {error}
          </p>
        )}
        {!identity && !loading && (
          <button onClick={() => void init()} className="rounded-lg border bg-white px-4 py-2 text-sm">
            โหลดสิทธิ์ใหม่
          </button>
        )}

        {identity && (
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-3">
            {isAppMode ? (
              <>
                <div className="flex items-center gap-1.5">
                  <div className="min-w-0 flex-1">
                    {identity.items.length === 1 ? (
                      <p className="truncate px-1 text-sm font-bold text-slate-900">
                        {label(identity.items[0], identity.items)}
                      </p>
                    ) : (
                      <SearchableSelect
                        label="ชุมนุม"
                        items={[
                          { value: "", label: "— เลือกชุมนุม —" },
                          ...identity.items.map((i) => ({
                            value: i.id,
                            label: label(i, identity.items),
                            search: String(i.orderNo ?? ""),
                          })),
                        ]}
                        value={id}
                        onChange={async (next) => {
                          if (await canLeave()) {
                            setId(next);
                            reset();
                          }
                        }}
                        disabled={loading || saving}
                      />
                    )}
                  </div>

                  <select
                    aria-label="ภาคเรียน"
                    value={semester}
                    disabled={loading || saving}
                    onChange={async (e) => {
                      const v = e.target.value;
                      if (await canLeave()) {
                        setSemester(v);
                        const bounds = identity.termWindows?.[v];
                        if (bounds) {
                          setFrom(bounds.startsOn);
                          setTo(bounds.endsOn < identity.today ? bounds.endsOn : identity.today);
                        }
                        reset();
                      }
                    }}
                    className="min-h-10 shrink-0 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                  >
                    <option value="">เทอม</option>
                    <option value="1">เทอม 1</option>
                    <option value="2">เทอม 2</option>
                  </select>

                  <button
                    type="button"
                    disabled={loading || saving || !semester || !id || !from || !to || from > to}
                    onClick={async () => {
                      if (await canLeave()) void load();
                    }}
                    className="min-h-10 shrink-0 rounded-lg bg-red-800 px-3 text-xs font-bold text-white disabled:opacity-40"
                  >
                    {loading ? "..." : "โหลด"}
                  </button>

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
                  <div className="space-y-2 border-t border-slate-100 pt-2 text-xs">
                    <p className="px-1 text-[11px] text-slate-500">
                      {identity.teacherName} · ปี {identity.year}
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="text-[11px] font-semibold text-slate-600">
                        ตั้งแต่
                        <input
                          type="date"
                          value={from}
                          min={`${Number(identity.year) - 543}-03-01`}
                          max={identity.today}
                          disabled={loading || saving}
                          onChange={async (e) => {
                            const v = e.target.value;
                            if (await canLeave()) {
                              setFrom(v);
                              reset();
                            }
                          }}
                          className="mt-0.5 w-full rounded-lg border border-slate-300 p-1.5 text-xs"
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-600">
                        ถึงวันที่
                        <input
                          type="date"
                          value={to}
                          min={from || `${Number(identity.year) - 543}-03-01`}
                          max={identity.today}
                          disabled={loading || saving}
                          onChange={async (e) => {
                            const v = e.target.value;
                            if (await canLeave()) {
                              setTo(v);
                              reset();
                            }
                          }}
                          className="mt-0.5 w-full rounded-lg border border-slate-300 p-1.5 text-xs"
                        />
                      </label>
                    </div>
                    {report?.canEdit && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={saving || !report.rows.some((r) => (results[r.student_id] ?? "PENDING") === "PENDING")}
                          onClick={() => {
                            setMenuOpen(false);
                            void passPending();
                          }}
                          className="min-h-9 rounded-lg border border-emerald-700 px-2 font-semibold text-emerald-800 disabled:opacity-40"
                        >
                          ให้ ผ ที่เหลือ
                        </button>
                        <button
                          type="button"
                          disabled={!passAllAvailable}
                          onClick={() => {
                            setMenuOpen(false);
                            void passAll();
                          }}
                          className="min-h-9 rounded-lg bg-emerald-700 px-2 font-semibold text-white disabled:opacity-40"
                        >
                          ผ่านทั้งหมด ({report.rows.length})
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                {identity.items.length === 1 ? (
                  <h2 className="font-bold">{label(identity.items[0], identity.items)}</h2>
                ) : (
                  <label className="block text-sm font-medium">
                    ชุมนุม
                    <SearchableSelect
                      label="ชุมนุม"
                      items={[
                        { value: "", label: "— เลือกชุมนุม —" },
                        ...identity.items.map((i) => ({
                          value: i.id,
                          label: label(i, identity.items),
                          search: String(i.orderNo ?? ""),
                        })),
                      ]}
                      value={id}
                      onChange={async (next) => {
                        if (await canLeave()) {
                          setId(next);
                          reset();
                        }
                      }}
                      disabled={loading || saving}
                    />
                  </label>
                )}
                {identity.registryReady === false && (
                  <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
                    ปีทะเบียนชุมนุมไม่ตรงปฏิทินปัจจุบัน ไม่สามารถบันทึกผลลงปีเก่าได้
                  </p>
                )}
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-sm">
                    ภาคเรียน
                    <select
                      value={semester}
                      disabled={loading || saving}
                      onChange={async (e) => {
                        const v = e.target.value;
                        if (await canLeave()) {
                          setSemester(v);
                          const bounds = identity.termWindows?.[v];
                          if (bounds) {
                            setFrom(bounds.startsOn);
                            setTo(bounds.endsOn < identity.today ? bounds.endsOn : identity.today);
                          }
                          reset();
                        }
                      }}
                      className="block rounded-lg border border-slate-300 p-2"
                    >
                      <option value="">— เลือก —</option>
                      <option value="1">1</option>
                      <option value="2">2</option>
                    </select>
                  </label>
                  <label className="text-sm">
                    ตั้งแต่วันที่
                    <input
                      type="date"
                      value={from}
                      min={`${Number(identity.year) - 543}-03-01`}
                      max={identity.today}
                      disabled={loading || saving}
                      onChange={async (e) => {
                        const v = e.target.value;
                        if (await canLeave()) {
                          setFrom(v);
                          reset();
                        }
                      }}
                      className="block rounded-lg border border-slate-300 p-2"
                    />
                  </label>
                  <label className="text-sm">
                    ถึงวันที่
                    <input
                      type="date"
                      value={to}
                      min={from || `${Number(identity.year) - 543}-03-01`}
                      max={identity.today}
                      disabled={loading || saving}
                      onChange={async (e) => {
                        const v = e.target.value;
                        if (await canLeave()) {
                          setTo(v);
                          reset();
                        }
                      }}
                      className="block rounded-lg border border-slate-300 p-2"
                    />
                  </label>
                  <button
                    disabled={loading || saving || !semester || !id || !from || !to || from > to}
                    onClick={async () => {
                      if (await canLeave()) void load();
                    }}
                    className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
                  >
                    {loading ? "กำลังโหลด..." : "แสดงผล"}
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {loading && (
          <p role="status" className="text-center text-xs text-slate-500 sm:text-sm">
            กำลังโหลดข้อมูล...
          </p>
        )}

        {report && (
          <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
              <span className="font-bold">{report.rows.length} คน</span>
              {evaluations.map((v) => (
                <span key={v} className="text-slate-600">
                  {resultLabel[v]}:{" "}
                  <strong className="text-slate-900">
                    {report.rows.filter((r) => (results[r.student_id] ?? "PENDING") === v).length}
                  </strong>
                </span>
              ))}
              {!isAppMode && report.canEdit && (
                <div className="ml-auto flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!passAllAvailable}
                    onClick={passAll}
                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    ผ่านทั้งหมด (ผ)
                  </button>
                  <button
                    type="button"
                    disabled={saving || !report.rows.some((r) => (results[r.student_id] ?? "PENDING") === "PENDING")}
                    onClick={passPending}
                    className="rounded-lg border border-emerald-700 px-3 py-1.5 text-xs font-semibold text-emerald-800 disabled:opacity-40"
                  >
                    ให้ ผ ที่เหลือ
                  </button>
                </div>
              )}
            </div>

            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อ / รหัส / ชั้น"
              aria-label="ค้นหานักเรียน"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs sm:text-sm"
            />

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              {isAppMode ? (
                <table className="w-full min-w-[320px] table-fixed text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="w-[46%] p-1.5 text-left">ชื่อ-สกุล</th>
                      <th className="w-[26%] p-1.5 text-center">มา/ขาด/ลา</th>
                      <th className="w-[28%] p-1.5 text-center">ประเมิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visible.map((r, i) => {
                      const val = results[r.student_id] ?? "PENDING";
                      return (
                        <tr key={r.student_id} className="odd:bg-white even:bg-slate-50">
                          <td className="break-words p-1.5">
                            <span className="font-semibold text-slate-900">
                              {i + 1}. {r.full_name}
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              ม.{String(r.grade_level).replace(/^ม\.?\s*/, "")}/{r.classroom}
                            </span>
                          </td>
                          <td className="p-1.5 text-center text-[11px] tabular-nums text-slate-700">
                            {r.counts.PRESENT}/{r.counts.ABSENT}/{r.counts.LEAVE}
                          </td>
                          <td className="p-1">
                            <select
                              aria-label={`ผลประเมิน ${r.full_name}`}
                              value={val}
                              disabled={!report.canEdit || saving}
                              onChange={(e) => {
                                const value = e.target.value;
                                if (value === "PASS" || value === "FAIL" || value === "PENDING") {
                                  setResults((old) => ({ ...old, [r.student_id]: value }));
                                }
                              }}
                              className={`min-h-10 w-full rounded-md border px-1.5 text-sm font-bold ${evalColor(val)}`}
                            >
                              {evaluations.map((v) => (
                                <option key={v} value={v}>
                                  {resultLabel[v]}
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
                <table className="w-full whitespace-nowrap text-sm">
                  <thead className="bg-slate-100">
                    <tr>
                      {["นักเรียน", "ชั้น/ห้อง", "มา", "ขาด", "ลา", "สาย", "บันทึกแล้ว", "ไม่มีสถานะ", "ผลประเมิน"].map(
                        (x) => (
                          <th key={x} className="p-2 text-left">
                            {x}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.student_id} className="border-b border-slate-200">
                        <td className="p-2">
                          <strong>{r.full_name}</strong>
                          <p className="text-xs text-slate-500">{r.student_id}</p>
                        </td>
                        <td className="p-2">
                          ม.{String(r.grade_level).replace(/^ม\.?\s*/, "")}/{r.classroom}
                        </td>
                        {statuses.map((s) => (
                          <td key={s} className="p-2 tabular-nums">
                            {r.counts[s]}
                          </td>
                        ))}
                        <td className="p-2 tabular-nums">
                          {r.recorded}/{report.sessionCount}
                        </td>
                        <td className="p-2 tabular-nums">{r.missing}</td>
                        <td className="p-2">
                          <select
                            aria-label={`ผลประเมิน ${r.full_name}`}
                            value={results[r.student_id] ?? "PENDING"}
                            disabled={!report.canEdit || saving}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === "PASS" || value === "FAIL" || value === "PENDING") {
                                setResults((old) => ({ ...old, [r.student_id]: value }));
                              }
                            }}
                            className="rounded-lg border border-slate-300 p-2"
                          >
                            {evaluations.map((v) => (
                              <option key={v} value={v}>
                                {resultLabel[v]}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {!visible.length && <p className="p-4 text-center text-xs text-slate-500">ไม่พบรายชื่อ</p>}
            </div>

            {report.canEdit && (
              <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-slate-200 bg-white/95 py-2 backdrop-blur-sm">
                <span className="text-xs text-slate-500">{dirty ? "ยังไม่บันทึกการแก้ไข" : "บันทึกแล้ว"}</span>
                <button
                  disabled={saving || !dirty}
                  onClick={() => void save()}
                  className="min-h-10 rounded-xl bg-red-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                >
                  {saving ? "กำลังบันทึก..." : "💾 บันทึกผล"}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
