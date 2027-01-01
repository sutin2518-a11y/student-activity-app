// src/app/teacher/club/page.tsx
"use client";

import { saConfirm } from "@/lib/sa-dialog";
import { openActivity, activityWrite } from "@/lib/ckw-perf/activity-open";
import { singleRead } from "@/lib/ckw-perf/pending";
import { useEffect, useRef, useState, useEffectEvent, useCallback } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { SearchableClubPicker } from "@/components/sa/ClubChoicePicker";
import type { ClubAccessItem } from "@/lib/sa-club-access";

type Status = "PRESENT" | "ABSENT" | "LEAVE" | "LATE";

type ClubOption = ClubAccessItem & {
  isMyClub?: boolean;
};

type Student = {
  student_id: string;
  full_name: string;
  grade_level: string;
  classroom: string;
  no: number | string | null;
};

type Identity = {
  items: ClubOption[];
  defaultClubId?: string | null;
  year: string;
  teacherName: string;
  admin: boolean;
  review: number;
  today: string;
};

type Detail = {
  rows: Student[];
  marks: Record<string, Status>;
  revision: number;
  updatedAt: string | null;
  unmatched: number;
  duplicateCollapsed: number;
};

const statuses: Status[] = ["PRESENT", "ABSENT", "LEAVE", "LATE"];
const labels: Record<Status, string> = {
  PRESENT: "มา",
  ABSENT: "ขาด",
  LEAVE: "ลา",
  LATE: "สาย",
};
const colors: Record<Status, string> = {
  PRESENT: "bg-emerald-700 text-white",
  ABSENT: "bg-red-700 text-white",
  LEAVE: "bg-amber-500 text-slate-900",
  LATE: "bg-blue-700 text-white",
};

const label = (c: ClubOption, items: ClubOption[]) =>
  items.filter((x) => x.club_name === c.club_name).length > 1 && c.sourceTitle
    ? `${c.club_name} · ${c.sourceTitle}`
    : c.club_name;

const pickerLabel = (c: ClubOption, items: ClubOption[], isAdmin: boolean) =>
  `${isAdmin && c.isMyClub ? "📌 " : ""}${label(c, items)}`;

const pickerHint = (c: ClubOption, isAdmin: boolean) => {
  const ord = c.orderNo ? `#${c.orderNo}` : "";
  if (isAdmin && c.isMyClub) {
    return ord ? `📌 ชุมนุมของฉัน · ${ord}` : "📌 ชุมนุมของฉัน";
  }
  return ord;
};

const endpoint = "/api/teacher/club-attendance";

async function call(path: string, body?: unknown, token?: string) {
  if (!token) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) {
      throw new Error("กรุณาเข้าสู่ระบบด้วย Google โรงเรียน");
    }
    token = data.session.access_token;
  }
  if (!body && path.startsWith("?initial=1")) {
    const { response, data } = await openActivity(token, endpoint + path, path.includes("fresh=1"));
    if (!response.ok || !data) throw Error(data?.error || "ติดต่อระบบไม่สำเร็จ");
    return data;
  }
  const run = async () => {
    const response = await fetch(endpoint + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw new Error(result?.error || "ติดต่อระบบไม่สำเร็จ");
    return result;
  };
  return body ? activityWrite(run) : path.includes("fresh=1") ? run() : singleRead(token, endpoint + path, run);
}

function ClubStatusSelect({
  studentId,
  name,
  selected,
  disabled,
  compact = false,
  onChoose,
}: {
  studentId: string;
  name: string;
  selected: Status | "";
  disabled: boolean;
  compact?: boolean;
  onChoose: (id: string, status: Status) => void;
}) {
  const colorClass =
    selected === "PRESENT"
      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
      : selected === "ABSENT"
      ? "border-rose-300 bg-rose-50 text-rose-900"
      : selected === "LEAVE"
      ? "border-amber-300 bg-amber-50 text-amber-900"
      : selected === "LATE"
      ? "border-blue-300 bg-blue-50 text-blue-900"
      : "border-slate-300 bg-white text-slate-600";

  return (
    <select
      aria-label={`เช็กชื่อ ${name}`}
      value={selected}
      disabled={disabled}
      onChange={(e) => {
        const val = e.currentTarget.value as Status;
        if (statuses.includes(val)) onChoose(studentId, val);
      }}
      className={`min-h-10 w-full min-w-0 touch-manipulation rounded-md border px-1.5 py-1 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:opacity-50 ${
        compact ? "text-xs" : "text-base lg:text-sm"
      } ${colorClass}`}
    >
      <option value="" disabled>
        เลือก
      </option>
      <option value="PRESENT">มา</option>
      <option value="ABSENT">ขาด</option>
      <option value="LEAVE">ลา</option>
      <option value="LATE">สาย</option>
    </select>
  );
}

export default function TeacherClubPage() {
  const router = useRouter();
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;
  const [menuOpen, setMenuOpen] = useState(false);

  const [identity, setIdentity] = useState<Identity | null>(null);
  const [selected, setSelected] = useState<ClubOption | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [date, setDate] = useState("");
  const [marks, setMarks] = useState<Record<string, Status>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);

  const seq = useRef(0);
  const account = useRef<string | null>(null);
  const saveLock = useRef(false);

  async function load(item: ClubOption, day: string) {
    const n = ++seq.current;
    setSelected(item);
    setDate(day);
    setDetail(null);
    setMarks({});
    setDirty(false);
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const d = (await call("?" + new URLSearchParams({ id: item.id, date: day }))) as Detail;
      if (n !== seq.current) return;
      setDetail(d);
      setMarks(d.marks);
    } catch (e) {
      if (n === seq.current) setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }

  async function refresh(force = false) {
    const n = ++seq.current;
    setIdentity(null);
    setSelected(null);
    setDetail(null);
    setMarks({});
    setDirty(false);
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const { data, error } = await supabase.auth.getSession();
      if (n !== seq.current) return;
      account.current = data.session?.user.id ?? null;
      if (error || !data.session?.access_token) {
        throw new Error("กรุณาเข้าสู่ระบบด้วย Google โรงเรียน");
      }
      const i = (await call(
        "?initial=1" + (force ? "&fresh=1" : ""),
        undefined,
        data.session.access_token
      )) as Identity & { initial?: Detail };
      if (n !== seq.current) return;
      setIdentity(i);
      setDate(i.today);

      // เลือกชุมนุมอัตโนมัติ: กรณีมี 1 ชุมนุม หรือแอดมินมีชุมนุมของตนเองที่ปักหมุดไว้บนสุด
      const autoTarget =
        i.items.length === 1
          ? i.items[0]
          : i.defaultClubId
          ? i.items.find((c) => c.id === i.defaultClubId) ?? null
          : i.items.find((c) => c.isMyClub) ?? null;

      if (autoTarget) {
        if (i.initial && autoTarget.id === i.items[0]?.id) {
          setSelected(autoTarget);
          setDetail(i.initial);
          setMarks(i.initial.marks);
          setLoading(false);
        } else {
          void load(autoTarget, i.today);
        }
      } else {
        setLoading(false);
      }
    } catch (e) {
      if (n === seq.current) {
        setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
        setLoading(false);
      }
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
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_OUT" && event !== "SIGNED_IN" && event !== "USER_UPDATED") return;
      const id = session?.user.id ?? null;
      if (id === account.current && event !== "USER_UPDATED") return;
      account.current = id;
      invalidate();
      clearTimeout(timer);
      setIdentity(null);
      setSelected(null);
      setDetail(null);
      setMarks({});
      setDirty(false);
      setNotice("");
      setError("");
      timer = setTimeout(() => openPage(), 0);
    });
    return () => {
      clearTimeout(timer);
      invalidate();
      subscription.unsubscribe();
    };
  }, [invalidate]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const canLeave = async () =>
    !saving && (!dirty || (await saConfirm("ยังไม่ได้บันทึกการเช็กชื่อ ต้องการออกจากรายการนี้หรือไม่?")));

  const rows = detail?.rows ?? [];
  const done = rows.filter((r) => Boolean(marks[r.student_id] && statuses.includes(marks[r.student_id]))).length;
  const changedCount = detail
    ? rows.filter((r) => marks[r.student_id] && marks[r.student_id] !== detail.marks[r.student_id]).length
    : 0;

  const myFirstClub = identity?.admin ? identity.items.find((c) => c.isMyClub) ?? null : null;

  async function save() {
    if (!detail || !selected || saveLock.current || done !== rows.length || !rows.length) return;
    const confirmText =
      detail.revision > 0 && changedCount > 0
        ? `ยืนยันอัปเดตการเช็กชื่อ (แก้ไข ${changedCount} คน · รวม ${rows.length} คน) วันที่ ${date} ?`
        : `ยืนยันบันทึกการเช็กชื่อ ${rows.length} คน วันที่ ${date} ?`;
    if (!(await saConfirm(confirmText))) return;
    saveLock.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    const n = seq.current;
    try {
      const result = await call("", {
        id: selected.id,
        date,
        revision: detail.revision,
        marks: rows.map((r) => ({ student_id: r.student_id, status: marks[r.student_id] })),
      });
      if (n !== seq.current) return;
      setDetail({ ...detail, revision: result.revision, updatedAt: result.updatedAt, marks: { ...marks } });
      setDirty(false);
      setNotice(`บันทึกสำเร็จ ${result.count} คน · ครั้งที่ ${result.revision}`);
    } catch (e) {
      if (n === seq.current) setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  async function markRemainingPresent() {
    if (await saConfirm("กำหนดสถานะมาให้เฉพาะคนที่ยังไม่ได้เช็กชื่อใช่หรือไม่?")) {
      setMarks((old) => ({
        ...Object.fromEntries(rows.map((r) => [r.student_id, "PRESENT" as Status])),
        ...old,
      }));
      setDirty(true);
      setNotice("");
    }
  }

  async function navLink(href: string) {
    if (!(await canLeave())) return;
    setMenuOpen(false);
    router.push(href);
  }

  const showFloatingBar = Boolean(selected && identity && detail && rows.length > 0);

  return (
    <main
      data-ckw-dirty={dirty}
      data-ckw-saving={saving}
      className="min-h-screen bg-slate-50 px-2 py-2 text-slate-800 sm:px-4 sm:py-3"
    >
      <div className="mx-auto max-w-4xl space-y-2">
        {/* ==================== HEADER / CONTROL BAR ==================== */}
        {isAppMode ? (
          <section className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1 truncate px-1 text-sm font-bold text-slate-900">
                {selected && identity
                  ? `${identity.admin && selected.isMyClub ? "📌 " : ""}${label(selected, identity.items)}`
                  : loading
                  ? "กำลังโหลด..."
                  : "เลือกชุมนุม"}
              </div>

              {selected && identity && (
                <input
                  type="date"
                  aria-label="วันที่เช็กชื่อ"
                  value={date}
                  min="2026-05-01"
                  max={identity.today}
                  disabled={loading || saving}
                  onChange={async (e) => {
                    const v = e.target.value;
                    if (v && (await canLeave())) void load(selected, v);
                  }}
                  className="min-h-10 w-[122px] shrink-0 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
                />
              )}

              {identity && (
                <button
                  type="button"
                  aria-label="เมนูเพิ่มเติม"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-lg font-bold active:bg-slate-200 ${
                    menuOpen
                      ? "border-rose-600 bg-rose-50 text-rose-900"
                      : "border-slate-300 bg-slate-50 text-slate-700"
                  }`}
                >
                  {menuOpen ? "✕" : "☰"}
                  {Boolean(identity.review) && !menuOpen && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-600" />
                  )}
                </button>
              )}
            </div>

            {/* ถ้ามีหลายชุมนุมและยังไม่ได้เลือก แสดงช่องเลือกทันที; ถ้าเลือกแล้วซ่อนไว้ในเมนู ☰ */}
            {identity && identity.items.length > 1 && !selected && (
              <div className="mt-2">
                <SearchableClubPicker<ClubOption>
                  key={identity.year + ":" + identity.teacherName}
                  items={identity.items}
                  value={null}
                  disabled={loading || saving}
                  allowClear={false}
                  clearOnType={false}
                  getKey={(c) => c.id}
                  getLabel={(c) => pickerLabel(c, identity.items, identity.admin)}
                  getSearchText={(c) =>
                    `${c.sourceTitle ?? ""} ${c.orderNo ?? ""} ${identity.admin && c.isMyClub ? "ชุมนุมของฉัน" : ""}`
                  }
                  getHint={(c) => pickerHint(c, identity.admin)}
                  onChange={async (c) => {
                    if (c && (await canLeave())) {
                      void load(c, date || identity.today);
                    }
                  }}
                />
              </div>
            )}

            {/* เมนู 3 ขีดของหน้าชุมนุม */}
            {menuOpen && identity && (
              <div className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-xs">
                <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
                  <span className="truncate">
                    {identity.teacherName} · ปี {identity.year}
                  </span>
                  {detail?.revision ? (
                    <span className="shrink-0 font-semibold text-emerald-700">
                      บันทึกครั้งที่ {detail.revision}
                    </span>
                  ) : null}
                </div>

                {identity.items.length > 1 && selected && (
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-700">เปลี่ยนชุมนุม</span>
                      {myFirstClub && !selected.isMyClub && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (await canLeave()) {
                              setMenuOpen(false);
                              void load(myFirstClub, date || identity.today);
                            }
                          }}
                          className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-900"
                        >
                          📌 กลับชุมนุมของฉัน
                        </button>
                      )}
                    </div>
                    <SearchableClubPicker<ClubOption>
                      key={identity.year + ":" + identity.teacherName + ":menu"}
                      items={identity.items}
                      value={selected}
                      disabled={loading || saving}
                      allowClear={false}
                      clearOnType={false}
                      getKey={(c) => c.id}
                      getLabel={(c) => pickerLabel(c, identity.items, identity.admin)}
                      getSearchText={(c) =>
                        `${c.sourceTitle ?? ""} ${c.orderNo ?? ""} ${identity.admin && c.isMyClub ? "ชุมนุมของฉัน" : ""}`
                      }
                      getHint={(c) => pickerHint(c, identity.admin)}
                      onChange={async (c) => {
                        if (c && c.id !== selected.id && (await canLeave())) {
                          setMenuOpen(false);
                          void load(c, date || identity.today);
                        }
                      }}
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void navLink("/ckw-activity/work/club-summary")}
                    className="flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 font-semibold text-slate-800"
                  >
                    สรุปการเข้าร่วม
                  </button>
                  <button
                    type="button"
                    onClick={() => void navLink("/ckw-activity/work/club-evaluation")}
                    className="flex min-h-10 items-center justify-center rounded-lg border border-red-200 bg-red-50/60 px-2 font-bold text-red-800"
                  >
                    ประเมินผล ผ/มผ
                  </button>
                  <button
                    type="button"
                    onClick={() => void navLink("/teacher/club/rules")}
                    className="flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 font-semibold text-slate-800"
                  >
                    ตั้งค่า/แก้ไขข้อมูลชุมนุม
                  </button>
                  <button
                    type="button"
                    disabled={saving || loading}
                    onClick={async () => {
                      if (await canLeave()) {
                        setMenuOpen(false);
                        void refresh(true);
                      }
                    }}
                    className="flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 font-semibold text-slate-800 disabled:opacity-50"
                  >
                    ↻ รีเฟรชข้อมูล
                  </button>
                  {identity.admin && (
                    <button
                      type="button"
                      onClick={() => void navLink("/teacher/club/preview")}
                      className="col-span-2 flex min-h-9 items-center justify-center rounded-lg bg-blue-50 px-2 font-semibold text-blue-800"
                    >
                      ตรวจกลุ่มรอยืนยัน
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : (
          <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-800 px-4 py-3 text-white">
            <div>
              <Link
                href="/"
                onClick={async (e) => {
                  if (!dirty && !saving) return;
                  e.preventDefault();
                  const url = e.currentTarget.href;
                  if (await canLeave()) router.push(url);
                }}
                className="text-xs underline"
              >
                ← กลับหน้าหลักระบบกิจกรรม
              </Link>
              <h1 className="text-lg font-bold">เช็กชื่อชุมนุม</h1>
              <p className="text-xs opacity-90">
                {identity ? `${identity.teacherName} · ปี ${identity.year}` : "โรงเรียนเชียงคำวิทยาคม"}
              </p>
            </div>
            {identity && (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  prefetch={false}
                  href="/teacher/club/rules"
                  onClick={async (e) => {
                    if (!dirty && !saving) return;
                    e.preventDefault();
                    const url = e.currentTarget.href;
                    if (await canLeave()) router.push(url);
                  }}
                  className="rounded-lg border border-white/60 px-3 py-2 text-sm"
                >
                  ตั้งค่า/แก้ไขข้อมูลชุมนุม
                </Link>
                <Link
                  prefetch={false}
                  href="/teacher/club/summary"
                  onClick={async (e) => {
                    if (!dirty && !saving) return;
                    e.preventDefault();
                    const url = e.currentTarget.href;
                    if (await canLeave()) router.push(url);
                  }}
                  className="rounded-lg border border-white/60 px-3 py-2 text-sm"
                >
                  สรุปการเข้าร่วม
                </Link>
                <Link
                  prefetch={false}
                  href="/teacher/club/evaluation"
                  onClick={async (e) => {
                    if (!dirty && !saving) return;
                    e.preventDefault();
                    const url = e.currentTarget.href;
                    if (await canLeave()) router.push(url);
                  }}
                  className="rounded-lg border border-white/60 px-3 py-2 text-sm"
                >
                  ประเมินผล ผ/มผ
                </Link>
                <button
                  disabled={saving || loading}
                  onClick={async () => {
                    if (await canLeave()) void refresh(true);
                  }}
                  className="rounded-lg border border-white/60 px-3 py-2 text-sm"
                >
                  รีเฟรช
                </button>
              </div>
            )}
          </header>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
            ⚠️ {error}
          </div>
        )}

        {notice && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
            ✓ {notice}
          </div>
        )}

        {!identity && !loading && (
          <div className="flex flex-wrap gap-2">
            <Link
              prefetch={false}
              href="/login?activity=teacher.club"
              className="rounded-xl bg-red-700 px-4 py-3 font-bold text-white"
            >
              เข้าสู่ระบบ Google Workspace
            </Link>
            <button onClick={() => void refresh()} className="rounded-xl border bg-white px-4 py-3">
              ลองใหม่
            </button>
          </div>
        )}

        {!isAppMode && identity && identity.items.length > 1 && (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">ชุมนุม</p>
              {myFirstClub && !selected?.isMyClub && (
                <button
                  type="button"
                  onClick={async () => {
                    if (await canLeave()) void load(myFirstClub, date || identity.today);
                  }}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-900 transition hover:bg-rose-100"
                >
                  📌 กลับชุมนุมของฉัน
                </button>
              )}
            </div>
            <SearchableClubPicker<ClubOption>
              key={identity.year + ":" + identity.teacherName}
              items={identity.items}
              value={selected}
              disabled={loading || saving}
              allowClear={false}
              clearOnType={false}
              getKey={(c) => c.id}
              getLabel={(c) => pickerLabel(c, identity.items, identity.admin)}
              getSearchText={(c) =>
                `${c.sourceTitle ?? ""} ${c.orderNo ?? ""} ${identity.admin && c.isMyClub ? "ชุมนุมของฉัน" : ""}`
              }
              getHint={(c) => pickerHint(c, identity.admin)}
              onChange={async (c) => {
                if (c && c.id !== selected?.id && (await canLeave())) {
                  void load(c, date || identity.today);
                }
              }}
            />
          </div>
        )}

        {identity && identity.items.length === 0 && (
          <p className="text-sm text-slate-500">ไม่พบชุมนุมที่พร้อมเช็กชื่อ กรุณาตรวจทะเบียนและการมอบหมาย</p>
        )}

        {!isAppMode && identity?.admin && (
          <Link
            href="/teacher/club/preview"
            onClick={async (e) => {
              if (!dirty && !saving) return;
              e.preventDefault();
              const url = e.currentTarget.href;
              if (await canLeave()) router.push(url);
            }}
            className="text-xs text-blue-700 underline"
          >
            ตรวจกลุ่มรอยืนยัน
          </Link>
        )}

        {!isAppMode && !!identity?.review && (
          <p className="text-xs text-amber-800">มีการมอบหมายที่ยังรอตรวจสอบ {identity.review} รายการ</p>
        )}

        {loading && (
          <p role="status" className="p-5 text-center text-sm text-slate-500">
            กำลังเปิดรายชื่อและสถานะเช็กชื่อชุมนุม…
          </p>
        )}

        {/* ==================== ATTENDANCE BODY ==================== */}
        {selected && identity && (
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-2 sm:p-4">
            {!isAppMode && (
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold">{label(selected, identity.items)}</h2>
                  {identity.admin && selected.isMyClub && (
                    <span
                      style={{ backgroundColor: "#fff1f2", color: "#881337" }}
                      className="inline-flex items-center rounded-full border border-rose-200 px-2.5 py-0.5 text-xs font-bold"
                    >
                      📌 ชุมนุมของฉัน
                    </span>
                  )}
                </div>
                <label className="text-sm font-bold">
                  วันที่{" "}
                  <input
                    type="date"
                    value={date}
                    min="2026-05-01"
                    max={identity.today}
                    disabled={loading || saving}
                    onChange={async (e) => {
                      const v = e.target.value;
                      if (v && (await canLeave())) void load(selected, v);
                    }}
                    className="rounded-xl border p-2"
                  />
                </label>
              </div>
            )}

            {!loading && !detail && (
              <button onClick={() => void load(selected, date)} className="rounded-xl border px-4 py-2 text-sm">
                โหลดรายชื่ออีกครั้ง
              </button>
            )}

            {detail && (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-slate-100 pb-2 text-xs">
                  <span className="font-extrabold text-slate-800">
                    {done}/{rows.length} คน
                  </span>
                  {statuses.map((s) => (
                    <span
                      key={s}
                      className={
                        s === "PRESENT"
                          ? "font-semibold text-emerald-700"
                          : s === "ABSENT"
                          ? "font-semibold text-rose-700"
                          : s === "LEAVE"
                          ? "font-semibold text-amber-700"
                          : "font-semibold text-blue-700"
                      }
                    >
                      {labels[s]} {rows.filter((r) => marks[r.student_id] === s).length}
                    </span>
                  ))}
                  <button
                    type="button"
                    disabled={saving || !rows.length || done === rows.length}
                    onClick={() => void markRemainingPresent()}
                    className="ml-auto min-h-9 touch-manipulation rounded-lg border border-emerald-300 bg-emerald-100 px-2.5 py-1.5 font-bold text-emerald-950 active:bg-emerald-200 disabled:opacity-50"
                  >
                    ✓ มาที่เหลือ
                  </button>
                </div>

                {!isAppMode && (detail.unmatched > 0 || detail.duplicateCollapsed > 0) && (
                  <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                    ทะเบียนมี {detail.unmatched} แถวรอตรวจสอบ · ตัดแถวซ้ำที่ตรงกัน {detail.duplicateCollapsed} แถว
                  </p>
                )}

                {isAppMode ? (
                  /* โหมดแอปฯ มือถือ: พอดีจอ 100% ไม่ล้นขอบขวา (3 คอลัมน์) */
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <table className="w-full table-fixed border-collapse text-left text-xs text-slate-800">
                      <colgroup>
                        <col className="w-9" />
                        <col />
                        <col className="w-[92px]" />
                      </colgroup>
                      <thead className="bg-slate-100 text-[11px] text-slate-700">
                        <tr className="border-b border-slate-200">
                          <th className="px-1 py-2 text-center">#</th>
                          <th className="px-2 py-2 text-left">ชื่อ–สกุล</th>
                          <th className="px-1.5 py-2 text-center">เช็กชื่อ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {rows.map((r, i) => {
                          const isChanged =
                            Boolean(marks[r.student_id]) &&
                            marks[r.student_id] !== detail.marks[r.student_id];
                          return (
                            <tr
                              key={r.student_id}
                              className={`align-middle odd:bg-white even:bg-slate-50 ${
                                isChanged ? "bg-blue-50/70" : ""
                              }`}
                            >
                              <td className="px-1 py-2 text-center text-[11px] font-bold text-slate-500">
                                {i + 1}
                              </td>
                              <td className="min-w-0 px-2 py-2">
                                <div className="truncate text-[13px] font-bold text-slate-900">
                                  {r.full_name}
                                </div>
                                <div className="mt-0.5 truncate text-[11px] text-slate-500">
                                  ม.{String(r.grade_level).replace(/^ม\.?\s*/, "")}/{r.classroom} · เลขที่{" "}
                                  {r.no ?? "–"}
                                </div>
                              </td>
                              <td className="px-1.5 py-1.5 text-center">
                                <ClubStatusSelect
                                  studentId={r.student_id}
                                  name={r.full_name}
                                  selected={marks[r.student_id] || ""}
                                  disabled={saving}
                                  compact
                                  onChoose={(id, st) => {
                                    setMarks((old) => ({ ...old, [id]: st }));
                                    setDirty(true);
                                    setNotice("");
                                  }}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  /* โหมดเดสก์ท็อป: แสดงแบบเดิม */
                  <div className="divide-y divide-slate-200">
                    {rows.map((r, i) => {
                      const isChanged =
                        Boolean(marks[r.student_id]) &&
                        marks[r.student_id] !== detail.marks[r.student_id];
                      return (
                        <div
                          key={r.student_id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 ${
                            isChanged ? "bg-blue-50/70" : ""
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">
                              {i + 1}. {r.full_name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {r.student_id} · ม.{String(r.grade_level).replace(/^ม\.?\s*/, "")}/{r.classroom} · เลขที่{" "}
                              {r.no ?? "–"}
                            </p>
                          </div>
                          <div className="flex gap-1" role="group" aria-label={`สถานะ ${r.full_name}`}>
                            {statuses.map((s) => (
                              <button
                                key={s}
                                type="button"
                                disabled={saving}
                                aria-pressed={marks[r.student_id] === s}
                                onClick={() => {
                                  setMarks((old) => ({ ...old, [r.student_id]: s }));
                                  setDirty(true);
                                  setNotice("");
                                }}
                                className={`min-w-11 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold ${
                                  marks[r.student_id] === s ? colors[s] : "bg-white text-slate-600"
                                }`}
                              >
                                {labels[s]}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!rows.length && <p className="py-6 text-center text-sm text-slate-500">ไม่มีรายชื่อที่พร้อมเช็ก</p>}
              </>
            )}
          </section>
        )}

        {/* เว้นระยะด้านล่างไม่ให้แถบบันทึกลอยบังแถวสุดท้าย */}
        {showFloatingBar && <div aria-hidden="true" className="h-28 sm:h-20" />}
      </div>

      {/* แถบบันทึกลอยด้านล่างเสมอ (สะดวกทั้งเช็กครั้งแรกและอัปเดตกรณีนักเรียนมาสาย) */}
      {showFloatingBar && detail && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur-md sm:px-6"
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <div className="min-w-0 text-left" aria-live="polite">
              <p className="truncate text-xs font-bold text-slate-800">
                เช็กแล้ว {done}/{rows.length} คน
                {dirty && detail.revision > 0 && changedCount > 0
                  ? ` · แก้เพิ่ม ${changedCount} คน`
                  : ""}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {done !== rows.length
                  ? `เหลืออีก ${rows.length - done} คน`
                  : dirty
                  ? detail.revision > 0
                    ? "มีการแก้ไข · กดบันทึกเพื่ออัปเดต"
                    : "เช็กครบแล้ว · พร้อมบันทึก"
                  : detail.revision > 0
                  ? `บันทึกแล้วครั้งที่ ${detail.revision} · วันที่ ${date}`
                  : `วันที่ ${date}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || loading || !dirty || !rows.length || done !== rows.length}
              className="min-h-11 shrink-0 touch-manipulation rounded-xl bg-red-800 px-5 py-2 text-center text-sm font-bold text-white shadow-md transition active:bg-red-950 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              {saving
                ? "กำลังบันทึก..."
                : detail.revision > 0 && dirty && changedCount > 0
                ? `💾 อัปเดต (${changedCount})`
                : `💾 บันทึก (${done}/${rows.length})`}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
