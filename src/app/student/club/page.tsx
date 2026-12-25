"use client";

import { saConfirm } from "@/lib/sa-dialog";
import type { Identity } from "@/lib/sa-accounts";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import ClubAdmissionCatalog, { type AdmissionCatalogRow } from "@/components/sa/ClubAdmissionCatalog";
import ClubChoicePicker from "@/components/sa/ClubChoicePicker";
import { requestClub, type ClubChoice, type ClubRequest } from "@/lib/sa-club-request-client";

const labels = {
  PENDING: "รอแอดมินตรวจสอบ",
  APPROVED: "อนุมัติแล้ว",
  REJECTED: "ไม่อนุมัติ",
};

function AdminAssign({
  choice,
  busy,
  isFull = false,
  onAssigned,
}: {
  choice: ClubChoice | null;
  busy: boolean;
  isFull?: boolean;
  onAssigned?: () => void;
}) {
  type Student = {
    student_id_card: string;
    full_name: string | null;
    grade_level: string | null;
    classroom: string | null;
  };
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Student[]>([]);
  const [selected, setSelected] = useState<Student | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);

  function beginSearch() {
    setLoading(true);
    setRows([]);
    setError("");
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      void requestClub<{ items: Student[] }>(
        "?" + new URLSearchParams({ mode: "students", q: q.trim() })
      )
        .then((r) => {
          if (active) setRows(r.items);
        })
        .catch((e) => {
          if (active) setError(e instanceof Error ? e.message : "ค้นหาไม่สำเร็จ");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [q, open]);

  async function assign() {
    if (!selected || !choice || busy || lock.current) return;
    lock.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { items: clubs } = await requestClub<{
        items: { order_no: number; condition_text: string | null; vacancy?: number | null }[];
      }>("?mode=admission-preview");
      const target = clubs.find((x) => x.order_no === choice.order_no);
      const rule = target?.condition_text;
      if (!rule) throw new Error("ยังไม่ยืนยันเงื่อนไข");
      const overQuotaNote =
        isFull || (target?.vacancy != null && Number(target.vacancy) <= 0)
          ? "\n⚠️ ชุมนุมนี้เต็มแล้ว — กำลังเพิ่มเกินจำนวนรับด้วยสิทธิ์แอดมิน"
          : "";
      if (
        !(await saConfirm(
          `ตรวจคุณสมบัติแล้วตามเงื่อนไข ${rule}${overQuotaNote}\nยืนยันเพิ่ม ${selected.full_name} (${selected.student_id_card}) เข้า ${choice.club_name} ทันที?`
        ))
      ) {
        return;
      }
      await requestClub("", {
        action: "ASSIGN",
        verified_rule: rule,
        student_code: String(selected.student_id_card),
        order_no: choice.order_no,
        source_title: choice.source_title,
        confirmed: true,
      });
      setNotice("เพิ่มนักเรียนเข้าชุมนุมแล้ว: " + selected.full_name);
      setSelected(null);
      setQ("");
      setOpen(false);
      onAssigned?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2 border-t pt-3">
      <p className="text-sm font-semibold">เพิ่มนักเรียนเข้าชุมนุมโดยแอดมิน</p>
      <p className="text-xs text-amber-800">
        บันทึกเข้าทะเบียนทันที ไม่ใช่คำขอรออนุมัติ เฉพาะนักเรียนที่ยังไม่มีชุมนุม
      </p>
      {isFull && choice && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
          ⚠️ ชุมนุมนี้เต็มแล้ว — สามารถเพิ่มเกินจำนวนรับได้ด้วยสิทธิ์แอดมิน
        </p>
      )}
      <div className="relative">
        <div className="flex rounded-lg border">
          <input
            role="combobox"
            aria-expanded={open}
            aria-controls="sa39-admin-students"
            aria-label="ค้นหานักเรียน"
            value={selected ? `${selected.full_name} · ${selected.student_id_card}` : q}
            disabled={saving || busy}
            onFocus={() => {
              if (!selected && !open) beginSearch();
            }}
            onChange={(e) => {
              setSelected(null);
              if (q !== e.target.value || !open) beginSearch();
              setQ(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
            placeholder="ค้นหาชื่อหรือรหัสนักเรียน"
            className="min-w-0 flex-1 rounded-lg p-3"
          />
          <button
            type="button"
            disabled={saving || busy}
            onClick={() => {
              setSelected(null);
              setQ("");
              if (open) setOpen(false);
              else beginSearch();
            }}
            className="px-3"
            aria-label="เปิดรายชื่อนักเรียน"
          >
            ▾
          </button>
        </div>
        {open && (
          <div id="sa39-admin-students" role="listbox" className="max-h-60 overflow-auto rounded-lg border bg-white shadow">
            {loading ? (
              <p className="p-3 text-sm">กำลังค้นหา...</p>
            ) : (
              rows.map((r, i) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  key={`${r.student_id_card}-${i}`}
                  onClick={() => {
                    setSelected(r);
                    setOpen(false);
                  }}
                  className="block w-full border-b p-2 text-left text-sm hover:bg-red-50"
                >
                  {r.full_name} · {r.student_id_card}
                  <span className="block text-xs text-slate-500">
                    {r.grade_level}/{r.classroom}
                  </span>
                </button>
              ))
            )}
            {!loading && !rows.length && <p className="p-3 text-sm">ไม่พบรายชื่อ</p>}
            <p className="p-2 text-xs text-slate-500">แสดงสูงสุด 50 รายการ พิมพ์เพื่อค้นหาเพิ่มเติม</p>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}
      <button
        type="button"
        disabled={!selected || !choice || saving || busy}
        onClick={() => void assign()}
        className="w-full rounded-lg bg-red-700 p-3 font-bold text-white disabled:opacity-40"
      >
        {saving ? "กำลังบันทึก..." : "ยืนยันเพิ่มเข้าชุมนุมทันที"}
      </button>
    </div>
  );
}

export default function StudentClubRequest() {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [email, setEmail] = useState("");
  const [request, setRequest] = useState<ClubRequest | null>(null);
  const [items, setItems] = useState<ClubChoice[] | null>(null);
  const [choice, setChoice] = useState<ClubChoice | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [catalogRows, setCatalogRows] = useState<AdmissionCatalogRow[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [classInfo, setClassInfo] = useState("");
  const [admin, setAdmin] = useState(false);
  const [academicYear, setAcademicYear] = useState("2569");
  const [regularRegOpen, setRegularRegOpen] = useState(false);

  const seq = useRef(0);
  const account = useRef<string | null>(null);
  const lock = useRef(false);

  function clear() {
    ++seq.current;
    setClassInfo("");
    setCatalogRows([]);
    setCatalogError("");
    setCatalogBusy(false);
    setAdmin(false);
    setRegularRegOpen(false);
    setEmail("");
    setRequest(null);
    setItems(null);
    setChoice(null);
    setModalOpen(false);
    setCode("");
    setName("");
    setReason("");
    setError("");
    setBusy(false);
  }

  async function refresh() {
    const n = ++seq.current;
    setBusy(true);
    setError("");
    try {
      const { data } = await supabase.auth.getSession();
      if (n !== seq.current) return;
      account.current = data.session?.user.id ?? null;
      if (!data.session) {
        setAdmin(false);
        setRegularRegOpen(false);
        setEmail("");
        setRequest(null);
        return;
      }
      const includeCatalog = !email || data.session.user.email?.trim().toLowerCase() !== email;
      const r = await requestClub<{
        catalog?: AdmissionCatalogRow[] | null;
        request: ClubRequest | null;
        email: string;
        admin?: boolean;
        academicYear?: string;
        regularRegOpen?: boolean;
        student?: Identity;
      }>("", { action: "OPEN_CLUB", includeCatalog }, data.session.access_token);
      if (n !== seq.current) return;
      if (!r.admin) {
        const student = r.student;
        if (!student) throw Error("ตรวจสอบทะเบียนนักเรียนไม่ได้");
        if (n !== seq.current) return;
        if (student.code + "@chiangkham.ac.th" !== r.email) {
          throw new Error("บัญชีเปลี่ยน กรุณาโหลดใหม่");
        }
        setCode(student.code);
        setName(student.name);
        setClassInfo(student.grade + "/" + student.room + " · เลขที่ " + (student.number ?? "–"));
      }
      if (n === seq.current) {
        if (includeCatalog) {
          setCatalogRows(r.catalog ?? []);
          setCatalogError(r.catalog ? "" : "อ่านรายการชุมนุมไม่สำเร็จ กรุณากดรีเฟรชรายการ");
          setChoice(null);
          setItems(null);
        }
        if (r.academicYear) setAcademicYear(r.academicYear);
        setRegularRegOpen(r.regularRegOpen === true);
        setAdmin(r.admin === true);
        setEmail(r.email);
        setRequest(r.request);
      }
    } catch (e) {
      if (n === seq.current) {
        setAdmin(false);
        setRegularRegOpen(false);
        setEmail("");
        setRequest(null);
        setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
      }
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }

  const openPage = useEffectEvent(() => void refresh());
  const invalidate = useCallback(() => {
    seq.current += 1;
  }, []);

  useEffect(() => {
    let timer = setTimeout(() => openPage(), 0);
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT" || (event === "SIGNED_IN" && s?.user.id !== account.current)) {
        clear();
        account.current = s?.user.id ?? null;
        clearTimeout(timer);
        if (s) timer = setTimeout(() => openPage(), 0);
      }
    });
    return () => {
      clearTimeout(timer);
      invalidate();
      subscription.unsubscribe();
    };
  }, [invalidate]);

  function eligibleChoices(rows: AdmissionCatalogRow[], allowFull = false) {
    return rows
      .filter((row) => ["OK", "REVIEW"].includes(row.eligibility) && (allowFull || Number(row.vacancy) > 0))
      .flatMap((row) => row.choices);
  }

  async function reloadCatalog(openPicker = false) {
    if (busy) return;
    const n = seq.current;
    setCatalogBusy(true);
    setBusy(true);
    setCatalogError("");
    try {
      const r = await requestClub<{ items: AdmissionCatalogRow[] }>("?mode=admission-preview");
      if (n !== seq.current) return;
      setCatalogRows(r.items);
      const choices = eligibleChoices(r.items, admin);
      if (openPicker || items !== null) setItems(choices);
      setChoice((old) =>
        old
          ? choices.find((c) => c.order_no === old.order_no && c.source_title === old.source_title) ?? null
          : null
      );
    } catch (e) {
      if (n !== seq.current) return;
      setCatalogRows([]);
      setItems(null);
      setChoice(null);
      setCatalogError(e instanceof Error ? e.message : "อ่านรายการชุมนุมไม่สำเร็จ");
    } finally {
      if (n === seq.current) {
        setCatalogBusy(false);
        setBusy(false);
      }
    }
  }

  function catalog() {
    if (catalogError) void reloadCatalog(true);
    else setItems(eligibleChoices(catalogRows, admin));
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      admin ||
      regularRegOpen ||
      lock.current ||
      busy ||
      !choice ||
      !email ||
      request?.status === "PENDING" ||
      request?.status === "APPROVED"
    ) {
      return;
    }
    if (!(await saConfirm("ยืนยันส่งคำขอเข้าชุมนุม " + choice.club_name + " ใช่หรือไม่?"))) return;
    const n = seq.current;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await requestClub("", {
        action: "SUBMIT",
        reason,
        order_no: choice.order_no,
        source_title: choice.source_title,
      });
      if (n === seq.current) {
        setModalOpen(false);
        setItems(null);
        setChoice(null);
        setReason("");
        await refresh();
      }
    } catch (e) {
      if (n === seq.current) setError(e instanceof Error ? e.message : "ส่งคำขอไม่สำเร็จ");
    } finally {
      lock.current = false;
      if (n === seq.current) setBusy(false);
    }
  }

  const selectedRow = choice ? catalogRows.find((r) => r.order_no === choice.order_no) : null;
  const selectedIsFull = selectedRow ? Number(selectedRow.vacancy) <= 0 : false;
  const canStudentSubmit = !admin && !regularRegOpen && (!request || request.status === "REJECTED");

  return (
    <main className={isAppMode ? "min-h-0 bg-transparent text-slate-800" : "min-h-screen bg-slate-50 p-3 text-slate-800"}>
      <div className="mx-auto max-w-4xl space-y-2.5">
        {!isAppMode && (
          <header className="rounded-xl bg-red-800 p-4 text-white">
            <Link href="/" className="text-xs underline">
              ← กลับหน้าหลัก
            </Link>
            <h1 className="text-xl font-bold">ขอเข้าชุมนุมหลังปิดรับสมัคร</h1>
            <p className="text-xs">โรงเรียนเชียงคำวิทยาคม · ปีการศึกษา {academicYear}</p>
          </header>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-800 sm:text-sm">
            {error}
          </p>
        )}

        {!email ? (
          <div className="space-y-3 rounded-xl border bg-white p-4">
            <p className="text-sm">
              เข้าสู่ระบบด้วยบัญชี Google ของโรงเรียนเพื่อดูรายการชุมนุมและส่งคำขอ
            </p>
            {!busy && (
              <Link
                prefetch={false}
                href="/login?activity=student.club"
                className="inline-block rounded-lg bg-red-700 px-4 py-2 font-bold text-white"
              >
                เข้าสู่ระบบ Google
              </Link>
            )}
            {busy && <p className="text-sm text-slate-500">กำลังตรวจสอบบัญชี...</p>}
          </div>
        ) : (
          <>
            {isAppMode ? (
              <section className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {admin ? "โหมดแอดมิน" : name || "นักเรียน"}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {admin ? email : `รหัส ${code} · ${classInfo}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="เมนูเพิ่มเติม"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((prev) => !prev)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-lg font-bold text-slate-700 active:bg-slate-200"
                  >
                    {menuOpen ? "✕" : "☰"}
                  </button>
                </div>
                {menuOpen && (
                  <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2 text-xs">
                    <p className="truncate px-1 text-[11px] text-slate-500">{email}</p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setMenuOpen(false);
                        void refresh();
                      }}
                      className="flex min-h-10 w-full items-center justify-center rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 disabled:opacity-50"
                    >
                      ↻ ตรวจสอบสถานะ / รีเฟรช
                    </button>
                  </div>
                )}
              </section>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-3 text-sm">
                  <span>{email}</span>
                  <button type="button" disabled={busy} onClick={() => void refresh()} className="underline">
                    ตรวจสอบสถานะ
                  </button>
                </div>
                {!admin && (
                  <section className="rounded-xl border bg-white p-4">
                    <p className="font-semibold">{name}</p>
                    <p className="text-sm text-slate-600">
                      รหัส {code} · {classInfo}
                    </p>
                  </section>
                )}
              </>
            )}

            {/* ป้ายแจ้งปิดระบบช่วงเปิดลงทะเบียนต้นปีการศึกษา */}
            {regularRegOpen && (
              <section
                role="status"
                className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-sm space-y-1"
              >
                <p className="text-sm font-extrabold">
                  🔒 ปิดระบบขอเข้าชุมนุมหลังปิดรับสมัครชั่วคราว
                </p>
                <p className="text-xs leading-relaxed text-amber-900 sm:text-sm">
                  {admin
                    ? `ขณะนี้สวิตช์ลงทะเบียนต้นปีการศึกษา ${academicYear} เปิดอยู่ — ฝั่งนักเรียนจะเห็นป้ายปิดระบบและไม่สามารถส่งคำขอได้ (โหมดแอดมินยังเพิ่มนักเรียนเข้าชุมนุมได้ตามปกติ)`
                    : `ขณะนี้อยู่ในช่วงเปิดรับลงทะเบียนชุมนุมต้นปีการศึกษา ${academicYear} กรุณาลงทะเบียนผ่านระบบปกติ ระบบขอเข้าชุมนุมหลังปิดรับสมัครจะเปิดใช้งานอีกครั้งเมื่อปิดรอบลงทะเบียนต้นปีการศึกษาแล้ว`}
                </p>
              </section>
            )}

            {request && (
              <section className="space-y-1.5 rounded-xl border bg-white p-3.5 sm:p-4">
                <h2 className="text-sm font-bold">คำขอล่าสุด</h2>
                <p className="text-xs sm:text-sm">กลุ่มสมัคร: {request.source_title}</p>
                <p
                  className={
                    request.status === "APPROVED"
                      ? "text-sm font-bold text-emerald-700"
                      : request.status === "REJECTED"
                        ? "text-sm font-bold text-red-700"
                        : "text-sm font-bold text-amber-700"
                  }
                >
                  {labels[request.status]}
                </p>
                {request.decision_note && <p className="text-xs text-slate-600 sm:text-sm">{request.decision_note}</p>}
              </section>
            )}

            <ClubAdmissionCatalog
              key={email}
              allowFull={admin}
              source={{
                rows: catalogRows,
                error: catalogError,
                loading: catalogBusy,
                reload: () => void reloadCatalog(),
              }}
              disabled={busy}
              onChoose={
                admin || canStudentSubmit
                  ? (c, all) => {
                      setItems(admin ? eligibleChoices(catalogRows, true) : all);
                      setChoice(c);
                      setModalOpen(true);
                    }
                  : undefined
              }
            />

            {admin && (
              <section id="club-admin-form" className="space-y-3 rounded-xl border bg-white p-4">
                <h2 className="font-bold text-red-800">โหมดแอดมิน</h2>
                {process.env.NODE_ENV === "development" && (
                  <Link
                    href="/admin/student-test"
                    className="block rounded-lg border border-amber-400 bg-amber-50 p-3 text-center font-semibold text-amber-900"
                  >
                    ทดลองใช้งานในมุมมองนักเรียน (SA-40T)
                  </Link>
                )}
                <Link
                  href="/admin/club-requests"
                  className="block rounded-lg bg-red-700 p-3 text-center font-bold text-white"
                >
                  จัดการคำขอเข้าชุมนุม
                </Link>
                {items === null ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void catalog()}
                    className="w-full rounded-lg border p-3 text-left text-sm"
                  >
                    ดูรายการชุมนุม (รวมชุมนุมที่เต็มแล้ว) ▾
                  </button>
                ) : (
                  <ClubChoicePicker items={items} value={choice} onChange={setChoice} disabled={busy} />
                )}
                <AdminAssign
                  choice={choice}
                  busy={busy}
                  isFull={selectedIsFull}
                  onAssigned={() => void reloadCatalog()}
                />
              </section>
            )}

            {canStudentSubmit && (
              <form id="club-request-form" onSubmit={submit} className="space-y-3 rounded-xl border bg-white p-3.5 sm:p-4">
                <p className="text-sm font-semibold">ชุมนุมที่ต้องการ</p>
                {items === null ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void catalog()}
                    className="w-full rounded-lg border p-3 text-left text-sm"
                  >
                    {busy ? "กำลังโหลด..." : "เลือกชุมนุมจากทะเบียน ▾"}
                  </button>
                ) : (
                  <ClubChoicePicker items={items} value={choice} onChange={setChoice} disabled={busy} />
                )}
                <label className="block text-sm font-semibold">
                  เหตุผล
                  <textarea
                    required
                    maxLength={500}
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="เช่น ย้ายเข้าใหม่ ยังไม่มีชุมนุม"
                    className="mt-1 block w-full rounded-lg border p-2.5 text-sm font-normal"
                  />
                </label>
                <button
                  disabled={busy || !choice}
                  className="min-h-11 w-full rounded-lg bg-red-700 p-3 font-bold text-white disabled:opacity-50"
                >
                  {busy ? "กำลังดำเนินการ..." : "ส่งคำขอ"}
                </button>
                {!isAppMode && (
                  <p className="text-xs text-slate-500">
                    การส่งคำขอไม่ใช่การสมัครสำเร็จ ต้องรอแอดมินอนุมัติ นักเรียนที่ยังไม่มีรหัสหรือบัญชีโรงเรียนให้แจ้งครูที่ปรึกษาประสานงานกิจกรรม
                  </p>
                )}
              </form>
            )}
          </>
        )}
      </div>

      {/* ==================== POPUP กรอกข้อมูลทันทีตรงจุดกด ==================== */}
      {modalOpen && choice && (admin || canStudentSubmit) && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 60,
            background: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "480px",
              maxHeight: "88vh",
              overflowY: "auto",
              background: "#ffffff",
              borderRadius: "18px",
              padding: "16px",
              boxShadow: "0 16px 40px rgba(0,0,0,0.28)",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px", marginBottom: "10px" }}>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: "11px", fontWeight: 700, color: "#9f1239" }}>
                  {admin ? "เพิ่มนักเรียนเข้าชุมนุม (แอดมิน)" : "ส่งคำขอเข้าชุมนุม"}
                </p>
                <h2 style={{ margin: "2px 0 0", fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
                  {choice.club_name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setModalOpen(false)}
                style={{
                  flexShrink: 0,
                  width: "30px",
                  height: "30px",
                  borderRadius: "9999px",
                  border: "none",
                  background: "#f1f5f9",
                  color: "#334155",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            {admin ? (
              <AdminAssign
                choice={choice}
                busy={busy}
                isFull={selectedIsFull}
                onAssigned={() => {
                  void reloadCatalog();
                }}
              />
            ) : (
              <form onSubmit={submit} className="space-y-3 border-t pt-3">
                <label className="block text-sm font-semibold">
                  เหตุผลในการขอเข้าชุมนุม
                  <textarea
                    required
                    maxLength={500}
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="เช่น ย้ายเข้าใหม่ ยังไม่มีชุมนุม"
                    className="mt-1 block w-full rounded-lg border p-2.5 text-sm font-normal"
                  />
                </label>
                <button
                  disabled={busy || !choice}
                  className="min-h-11 w-full rounded-lg bg-red-700 p-3 font-bold text-white disabled:opacity-50"
                >
                  {busy ? "กำลังดำเนินการ..." : "ยืนยันส่งคำขอ"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
