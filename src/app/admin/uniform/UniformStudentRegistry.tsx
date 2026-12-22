"use client";
import { SearchableSelect } from "@/components/sa/ClubChoicePicker";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import Swal from "sweetalert2";
import StudentCombobox from "./StudentCombobox";
import {
  type Student,
  type Unit,
  type Operation,
  gradeKey,
  unitKey,
  unitLabel,
  operationChoices,
} from "@/lib/sa-uniform-students";
type Audit = {
  name?: string;
  id: string;
  student_master_id: string | number;
  before_scope: Partial<Unit>;
  after_scope: Unit;
  actor_email: string;
  created_at: string;
  reason: string;
  batch_id: string;
};
type Data = {
  students: Student[];
  units: Unit[];
  orphanRows: number;
  counts: Record<Student["status"], number>;
  active: number;
  total: number;
};
const field =
    "rounded-xl border border-slate-300 bg-white p-2.5 text-sm w-full",
  btn =
    "rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-40",
  primary =
    "rounded-xl bg-blue-700 text-white px-4 py-2.5 text-sm font-bold disabled:opacity-40";
const labels = {
  READY: "พร้อมย้าย",
  MISSING: "ไม่มีสังกัด",
  MULTIPLE: "มีหลายแถว / รอตรวจ",
  MISMATCH: "ข้อมูลไม่ตรงทะเบียน",
};
const cardStyles = {
  READY: "border-emerald-200 text-emerald-800 hover:bg-emerald-50",
  MISSING: "border-amber-200 text-amber-800 hover:bg-amber-50",
  MULTIPLE: "border-red-200 text-red-800 hover:bg-red-50",
  MISMATCH: "border-slate-300 text-slate-700 hover:bg-slate-100",
};
const statusStyles = {
  READY: "bg-emerald-50 text-emerald-800",
  MISSING: "bg-amber-50 text-amber-800",
  MULTIPLE: "bg-red-50 text-red-800",
  MISMATCH: "bg-slate-100 text-slate-700",
};
function ScopeDetails({ student: s }: { student: Student }) {
  if (!s.scopes.length)
    return <span className="text-slate-500">ไม่มีสังกัด · 0 แถว</span>;
  if (s.status === "READY" && s.current)
    return (
      <span>
        {s.current.activity} · {unitLabel(s.current)}
      </span>
    );
  return (
    <div className="space-y-1.5">
      <span className="font-semibold text-slate-700">
        {s.scopes.length} แถวในทะเบียนกิจกรรม
      </span>
      {s.scopes.map((r, i) => (
        <div
          key={`${r.id}-${i}`}
          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5"
        >
          <div>
            <span className="font-semibold">
              {i + 1}. {r.activity || "ไม่ระบุกิจกรรม"}
            </span>{" "}
            · ม.{gradeKey(r.grade) || "—"}/{r.room || "—"}
          </div>
          <div className="text-xs text-slate-600">{unitLabel(r)}</div>
        </div>
      ))}
      {s.legacyResult && (
        <div className="text-xs text-amber-800">พบผลหรือประวัติในทะเบียนเดิม</div>
      )}
    </div>
  );
}
async function request(
  body?: unknown,
  path = "",
  signal?: AbortSignal,
  search = "",
) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw Error("กรุณาเข้าสู่ระบบแอดมิน");
  const res = await fetch("/api/admin/uniform/students" + path, {
    signal,
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(search ? { "X-SA50-Search": encodeURIComponent(search) } : {}),
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const out = await res.json();
  if (!res.ok) throw Error(out.error || "เกิดข้อผิดพลาด");
  return out;
}
export default function UniformStudentRegistry() {
  const [data, setData] = useState<Data | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [picked, setPicked] = useState<Student[]>([]),
    [target, setTarget] = useState(""),
    [reason, setReason] = useState(""),
    [status, setStatus] = useState("all"),
    [grade, setGrade] = useState(""),
    [mode, setMode] = useState("manage"),
    [operation, setOperation] = useState<Operation>("move");
  const resultsRef = useRef<HTMLDivElement>(null),
    scrollRef = useRef<HTMLDivElement>(null);
  const [reviewJump, setReviewJump] = useState(0);
  useEffect(() => {
    if (reviewJump > 0) {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      resultsRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [reviewJump]);
  const [page, setPage] = useState(1),
    [room, setRoom] = useState(""),
    [audit, setAudit] = useState<Audit[]>([]);
  const [tick, setTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const key = JSON.stringify([grade, status, room, query, page, mode, tick]);
  const current = loadedKey === key;
  const waiting = loading || !current;
  const selected = picked.map((s) => s.id);
  const force = useRef(false);
  const previousQuery = useRef("");
  function resetPage() {
    setPage(1);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }
  function reviewStatus(next: Student["status"] | "all") {
    setMode("manage");
    setGrade("");
    setRoom("");
    setStatus(next);
    setQuery("");
    resetPage();
    setReviewJump((n) => n + 1);
  }
  function load() {
    force.current = true;
    setPicked([]);
    setTarget("");
    setQuery("");
    resetPage();
    setTick((t) => t + 1);
  }
  useEffect(() => {
    const ctrl = new AbortController();
    const delay =
      query !== previousQuery.current && query ? 300 : room ? 150 : 0;
    previousQuery.current = query;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      const auditMode = mode === "audit";
      const path = auditMode
        ? "?view=audit"
        : "?" +
          new URLSearchParams({
            view: "page",
            page: String(page),
            grade,
            status,
            room,
            fresh: force.current ? "1" : "0",
          });
      try {
        const out = await request(
          undefined,
          path,
          ctrl.signal,
          auditMode ? "" : query,
        );
        if (ctrl.signal.aborted) return;
        if (auditMode) setAudit(out.audit);
        else {
          if (page > 1 && out.total <= (page - 1) * 50) {
            setPage(Math.max(1, Math.ceil(out.total / 50)));
            return;
          }
          setData(out);
          force.current = false;
        }
      } catch (e) {
        if (!ctrl.signal.aborted) {
          setMode("manage");
          setData(null);
          setAudit([]);
          setPicked([]);
          setTarget("");
          setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
        }
      } finally {
        if (!ctrl.signal.aborted) {
          setLoading(false);
          setLoadedKey(key);
        }
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, mode, grade, status, room, query, page]);
  const visible: Student[] = current ? (data?.students ?? []) : [];
  const options = operationChoices(operation, picked, data?.units ?? []);
  const dest = options.find((u) => unitKey(u) === target);
  const actionLabel =
    operation === "assign"
      ? "เพิ่มสังกัด"
      : operation === "change"
        ? "เปลี่ยนกิจกรรม"
        : "ย้ายหน่วย";
  function choose(id: string) {
    if (!id) return;
    if (selected.includes(id)) return;
    if (selected.length >= 30) {
      setError("เลือกได้ไม่เกิน 30 คนต่อครั้ง");
      return;
    }
    const row = visible.find((s) => s.id === id);
    if (!row || waiting) return;
    setPicked((old) => [...old, row]);
    if (query) {
      setQuery("");
      resetPage();
    }
    setTarget("");
    setError("");
  }
  async function save() {
    if (
      !dest ||
      busy ||
      waiting ||
      query ||
      reason.trim().length < 3 ||
      picked.length !== selected.length ||
      !picked.length
    )
      return;
    const result = await Swal.fire({
      icon: "question",
      title: `ยืนยัน${actionLabel} ${picked.length} คน`,
      text: `${dest.activity} ม.${dest.grade} → ${unitLabel(dest)} · ไม่แก้ประวัติเดิม`,
      showCancelButton: true,
      confirmButtonText: `ยืนยัน${actionLabel}`,
      cancelButtonText: "ยกเลิก",
    });
    if (!result.isConfirmed) return;
    setBusy(true);
    setError("");
    try {
      const out = await request({
        operation,
        students: picked.map((s) => ({ master_id: s.id, expected: s.current })),
        target: dest,
        reason: reason.trim(),
      });
      setReason("");
      load();
      await Swal.fire({
        icon: "success",
        title: `บันทึกสำเร็จ ${Number(out.moved) || 0} คน`,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap items-center">
        <h2 className="font-bold text-lg flex-1">จัดการสังกัดนักเรียน · ปี 2569</h2>
        <button
          className={btn}
          disabled={busy || waiting}
          onClick={() => void load()}
        >
          รีเฟรช
        </button>
        <button
          className={mode === "audit" ? primary : btn}
          disabled={busy || waiting || !data}
          onClick={() => setMode(mode === "audit" ? "manage" : "audit")}
        >
          {mode === "audit" ? "กลับไปจัดการ" : "ประวัติย้ายสังกัด"}
        </button>
      </div>
      {error && (
        <p role="alert" className="bg-red-50 rounded-xl p-3 text-red-800">
          {error}
        </p>
      )}
      {waiting && <p>กำลังโหลดทะเบียนนักเรียน...</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {(Object.keys(labels) as Student["status"][]).map((k) => (
              <button
                type="button"
                key={k}
                disabled={busy || waiting}
                aria-pressed={mode === "manage" && status === k && !grade}
                className={`rounded-xl border bg-white p-3 text-left transition focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50 ${cardStyles[k]} ${mode === "manage" && status === k && !grade ? "ring-2 ring-blue-600 ring-offset-1" : ""}`}
                onClick={() => reviewStatus(k)}
              >
                <div className="text-xs font-semibold">{labels[k]}</div>
                <div className="mt-1 text-2xl font-bold tabular-nums">
                  {data.counts[k].toLocaleString("th-TH")}
                </div>
                <div className="mt-2 flex items-center justify-between gap-1 text-xs">
                  <span>ดูรายชื่อทุกระดับชั้น</span>
                  <span aria-hidden="true">→</span>
                </div>
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-600">
            ทะเบียนนักเรียน ม.1–ม.3 ที่ใช้งาน {data.active} คน ·
            แถวกิจกรรมที่ไม่พบรหัสในทะเบียนนักเรียนที่ใช้งาน {data.orphanRows} แถว
            (ไม่แก้ไขอัตโนมัติ)
          </p>
          {mode === "audit" ? (
            <div className="space-y-2">
              {!waiting &&
                audit.map((a) => (
                  <div key={a.id} className="border rounded-xl p-3 text-sm">
                    <b>{a.name || `#${a.student_master_id}`}</b>
                    <div>
                      {a.before_scope.activity
                        ? `${a.before_scope.activity} · ${unitLabel({ l1: a.before_scope.l1 ?? null, l2: a.before_scope.l2 ?? null, l3: a.before_scope.l3 ?? null })}`
                        : "ไม่มีสังกัดเดิม"}{" "}
                      → {a.after_scope.activity} · {unitLabel(a.after_scope)}
                    </div>
                    <div>{a.reason}</div>
                    <div className="text-xs text-slate-500">
                      {a.actor_email} ·{" "}
                      {new Date(a.created_at).toLocaleString("th-TH")}
                    </div>
                  </div>
                ))}
              {!audit.length && !waiting && <p>ยังไม่มีประวัติการย้ายสังกัด</p>}
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-slate-50 border p-4 space-y-3">
                <p className="text-sm text-slate-700">
                  เลือกประเภทการดำเนินการก่อน · ใช้หน่วยที่มีอยู่จริงในระดับชั้นเดิม ·
                  ไม่แก้ประวัติเช็กชื่อหรือผลประเมิน
                </p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["move", "ย้ายกลุ่ม กอง หมู่"],
                      ["assign", "เพิ่มสังกัดครั้งแรก"],
                      ["change", "เปลี่ยนประเภทกิจกรรม"],
                    ] as const
                  ).map(([op, label]) => (
                    <button
                      key={op}
                      type="button"
                      className={operation === op ? primary : btn}
                      disabled={busy || waiting}
                      onClick={() => {
                        setOperation(op);
                        setPicked([]);
                        setTarget("");
                        setQuery("");
                        setReason("");
                        resetPage();
                        setStatus(op === "assign" ? "MISSING" : "READY");
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-600">
                  การเพิ่มหรือเปลี่ยนกิจกรรมจะถูกปฏิเสธถ้าพบประวัติเครื่องแบบหรือผลประเมินเดิม
                  รายการหลายแถวให้ตรวจสอบโดยยังไม่ลบข้อมูล
                </p>
                <div className="grid sm:grid-cols-3 gap-2">
                  <select
                    className={field}
                    value={grade}
                    onChange={(e) => {
                      resetPage();
                      setGrade(e.target.value);
                    }}
                    aria-label="กรองชั้น"
                  >
                    <option value="">ทุกระดับชั้น</option>
                    {[1, 2, 3].map((g) => (
                      <option key={g} value={g}>
                        ม.{g}
                      </option>
                    ))}
                  </select>
                  <select
                    className={field}
                    value={status}
                    onChange={(e) => {
                      resetPage();
                      setStatus(e.target.value);
                    }}
                    aria-label="กรองสถานะ"
                  >
                    <option value="all">ทุกสถานะ</option>
                    {Object.entries(labels).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="กรองห้อง"
                    className={field}
                    placeholder="ทุกห้อง"
                    value={room}
                    inputMode="numeric"
                    onChange={(e) => {
                      if (/^\d{0,3}$/.test(e.target.value)) {
                        resetPage();
                        setRoom(e.target.value);
                      }
                    }}
                  />
                </div>
                <StudentCombobox
                  students={visible.filter((s) => !selected.includes(s.id))}
                  selectedId=""
                  query={query}
                  onQueryChange={(value) => {
                    resetPage();
                    setQuery(value.slice(0, 120));
                  }}
                  onSelect={choose}
                  allowClear={false}
                  disabled={busy}
                />
                <div className="flex justify-between items-center">
                  <b>เลือก {picked.length}/30 คน</b>
                  <button
                    className={btn}
                    disabled={busy}
                    onClick={() => {
                      setPicked([]);
                      setTarget("");
                      setQuery("");
                    }}
                  >
                    ล้างที่เลือก
                  </button>
                </div>
                {picked.map((s) => (
                  <div
                    key={s.id}
                    className="flex gap-2 items-center rounded-lg bg-white border p-3 text-sm"
                  >
                    <div className="flex-1">
                      <b>{s.name}</b> · {s.card} · ม.{s.grade}/{s.room}
                      <div className="text-xs text-slate-600">
                        {s.current
                          ? `${s.current.activity} · ${unitLabel(s.current)}`
                          : `${s.count} แถว`}{" "}
                        · {labels[s.status]}
                      </div>
                      {s.status === "MULTIPLE" && (
                        <div className="mt-2">
                          <ScopeDetails student={s} />
                        </div>
                      )}
                      {s.legacyResult && s.status !== "MULTIPLE" && (
                        <div className="text-xs text-amber-800">
                          พบผลหรือประวัติในทะเบียนเดิม
                        </div>
                      )}
                    </div>
                    <button
                      className={btn}
                      disabled={busy}
                      onClick={() => {
                        setPicked((old) => old.filter((x) => x.id !== s.id));
                        setTarget("");
                      }}
                    >
                      นำออก
                    </button>
                  </div>
                ))}
                {picked.length > 0 && (
                  <>
                    <label className="block text-sm font-semibold">
                      กลุ่ม กอง หมู่ปลายทาง
                      <SearchableSelect
                        label="หน่วยปลายทาง"
                        items={[
                          { value: "", label: "— เลือกหน่วยปลายทาง —" },
                          ...options.map((u) => ({
                            value: unitKey(u),
                            label: `${u.activity} ม.${u.grade} · ${unitLabel(u)}`,
                          })),
                        ]}
                        value={target}
                        onChange={(next) => setTarget(next)}
                        disabled={!options.length || busy}
                      />
                    </label>
                    {!options.length && (
                      <p className="text-sm text-amber-800">
                        ไม่พบปลายทางที่ใช้ร่วมกันได้ ตรวจประเภทการดำเนินการ ระดับชั้น
                        สังกัดซ้ำ หรือประวัติเดิม
                      </p>
                    )}
                    <label className="block text-sm font-semibold">
                      เหตุผลการดำเนินการ
                      <input
                        className={field}
                        value={reason}
                        maxLength={300}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="ระบุเหตุผลเพื่อบันทึกประวัติ"
                        disabled={busy}
                      />
                    </label>
                    <button
                      className={primary}
                      disabled={
                        !dest ||
                        busy ||
                        waiting ||
                        !!query ||
                        reason.trim().length < 3
                      }
                      onClick={() => void save()}
                    >
                      ยืนยัน{actionLabel} {picked.length} คน
                    </button>
                  </>
                )}
              </div>
              <div ref={resultsRef} className="space-y-2 scroll-mt-4">
                <div className="flex flex-wrap gap-2 items-center justify-between">
                  <h3 className="font-bold text-base">
                    รายชื่อนักเรียน ·{" "}
                    {status === "all"
                      ? "ทุกสถานะ"
                      : labels[status as Student["status"]]}{" "}
                    · {grade ? `ม.${grade}` : "ทุกระดับชั้น"}{" "}
                    <span className="text-blue-700">
                      ({data.total.toLocaleString("th-TH")} คน)
                    </span>
                  </h3>
                  <button
                    type="button"
                    className={btn}
                    disabled={busy || waiting}
                    onClick={() => reviewStatus("all")}
                  >
                    แสดงทั้งหมด
                  </button>
                </div>
                {selected.length > 0 && (
                  <p className="text-xs text-slate-600">
                    ยังคงรายการที่เลือกไว้ {selected.length} คน แม้เปลี่ยนตัวกรอง ·
                    ตรวจสอบรายการที่เลือกก่อนบันทึก
                  </p>
                )}
                {status === "MULTIPLE" && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    แสดงทุกแถวสังกัดตามข้อมูลจริง
                    นักเรียนที่มีหลายแถวอาจมีสังกัดตรงกันหรือแตกต่างกัน ยังไม่รวม ลบ
                    หรือแก้ไขข้อมูลอัตโนมัติ
                  </p>
                )}
                <nav
                  aria-label="หน้าแสดงรายชื่อ"
                  className="flex gap-3 items-center text-sm"
                >
                  <button
                    className={btn}
                    disabled={busy || waiting || page === 1}
                    onClick={() => {
                      setPage(page - 1);
                      if (scrollRef.current) scrollRef.current.scrollTop = 0;
                    }}
                  >
                    ก่อนหน้า
                  </button>
                  หน้า {page} / {Math.max(1, Math.ceil(data.total / 50))} · หน้าละ
                  50 คน
                  <button
                    className={btn}
                    disabled={busy || waiting || page * 50 >= data.total}
                    onClick={() => {
                      setPage(page + 1);
                      if (scrollRef.current) scrollRef.current.scrollTop = 0;
                    }}
                  >
                    ถัดไป
                  </button>
                </nav>
                <div
                  ref={scrollRef}
                  className="overflow-auto max-h-[520px] rounded-lg border border-slate-200"
                >
                  <table className="text-sm text-left w-full">
                    <thead className="sticky top-0 bg-slate-100">
                      <tr>
                        {["นักเรียน", "ชั้น/ห้อง", "สังกัดเดิม", "สถานะ", "เลือก"].map(
                          (h) => (
                            <th key={h} className="p-2">
                              {h}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((s) => (
                        <tr className="border-b" key={s.id}>
                          <td className="p-2">
                            {s.name}
                            <div className="text-xs text-slate-500">
                              {s.card}
                            </div>
                          </td>
                          <td className="p-2">
                            ม.{s.grade}/{s.room}
                          </td>
                          <td className="p-2 min-w-[220px] align-top">
                            <ScopeDetails student={s} />
                          </td>
                          <td className="p-2 align-top">
                            <span
                              className={`inline-block rounded-md px-2 py-1 text-xs font-medium ${statusStyles[s.status]}`}
                            >
                              {labels[s.status]}
                            </span>
                          </td>
                          <td className="p-2">
                            <button
                              className={btn}
                              disabled={busy || selected.includes(s.id)}
                              onClick={() => choose(s.id)}
                            >
                              เลือก
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!waiting && !visible.length && (
                    <p className="p-4 text-center text-sm text-slate-500">
                      ไม่พบนักเรียนตามตัวกรองนี้
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
