"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { saConfirm } from "@/lib/sa-dialog";

type AdviserChip = { id: string; name: string };
type TeacherOption = { id: string; name: string; department: string };

type ClubItem = {
  orderNo: number;
  title: string;
  location: string;
  isActive: boolean;
  advisers: AdviserChip[];
  condition: string;
  capacityOverride: number | null;
  capacity: number;
  enrolled: number;
};

const ALL_GRADES = ["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"] as const;

const GRADE_PRESETS = [
  { label: "ทุกระดับชั้น (ม.1–ม.6)", value: "ทุกระดับชั้น" },
  { label: "เฉพาะ ม.ต้น (ม.1–ม.3)", value: "ม.1-ม.3" },
  { label: "เฉพาะ ม.ปลาย (ม.4–ม.6)", value: "ม.4-ม.6" },
];

/** แยกข้อความ condition เดิมออกเป็น "ระดับชั้น" และ "คุณสมบัติเพิ่มเติม" */
function splitCondition(raw: string): { grade: string; qualification: string } {
  const text = String(raw || "").trim();
  if (!text) return { grade: "ทุกระดับชั้น", qualification: "" };

  // 1. รูปแบบมาตรฐานที่คั่นด้วย "|" หรือขึ้นบรรทัดใหม่
  const sepMatch = text.match(/^([^|\n]+?)(?:\s*\|\s*|\s*\n+\s*)([\s\S]+)$/);
  if (sepMatch) {
    const left = sepMatch[1].trim();
    const right = sepMatch[2].trim();
    if (/^(?:ทุกระดับชั้น|ม\.ต้น|ม\.ปลาย|ม\.\d)/.test(left)) {
      return { grade: left || "ทุกระดับชั้น", qualification: right };
    }
  }

  // 2. ข้อมูลเดิมที่ขึ้นต้นด้วยระดับชั้นแล้วตามด้วยคุณสมบัติ
  const gradePrefix = text.match(
    /^(ทุกระดับชั้น|ม\.ต้น|ม\.ปลาย|ม\.[1-6](?:\s*(?:[-–—ถึง]|,|\/|·|\s+และ\s+)\s*ม?\.[1-6]|(?:\s*[-–—]\s*[1-6]))*)(.*)$/,
  );
  if (gradePrefix) {
    const grade = gradePrefix[1].trim();
    const rest = gradePrefix[2].replace(/^[\s,·/|–—-]+/, "").trim();
    return { grade: grade || "ทุกระดับชั้น", qualification: rest };
  }

  // 3. ข้อมูลเดิมที่มีเฉพาะข้อความคุณสมบัติ
  return { grade: "ทุกระดับชั้น", qualification: text };
}

/** รวมระดับชั้นและคุณสมบัติกลับเป็นสตริงเดียวเพื่อส่งให้ API เดิมใช้งานต่อได้ทันที */
function joinCondition(grade: string, qualification: string): string {
  const g = grade.trim() || "ทุกระดับชั้น";
  const q = qualification.trim();
  return q ? `${g} | ${q}` : g;
}

function extractGradeSet(gradeText: string): string[] {
  const s = gradeText.trim();
  if (!s || s === "ทุกระดับชั้น") return [];
  const set = new Set<string>();
  if (s.includes("ม.ต้น") || /ม\.1\s*[-–—]\s*ม?\.?3/.test(s)) {
    ["ม.1", "ม.2", "ม.3"].forEach((g) => set.add(g));
  }
  if (s.includes("ม.ปลาย") || /ม\.4\s*[-–—]\s*ม?\.?6/.test(s)) {
    ["ม.4", "ม.5", "ม.6"].forEach((g) => set.add(g));
  }
  for (const g of ALL_GRADES) {
    if (s.includes(g)) set.add(g);
  }
  return ALL_GRADES.filter((g) => set.has(g));
}

async function callManageApi<T>(body?: Record<string, unknown>): Promise<T> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("กรุณาเข้าสู่ระบบด้วยอีเมลโรงเรียนก่อนใช้งาน");
  const res = await fetch("/api/clubs/manage", {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || "ติดต่อระบบไม่สำเร็จ");
  return data as T;
}

export default function SimpleClubManager() {
  const [year, setYear] = useState("");
  const [role, setRole] = useState<"admin" | "teacher">("teacher");
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [yearCounts, setYearCounts] = useState<Record<string, number>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // ตัวกรองตาราง
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "open" | "full" | "inactive">("active");

  // แผงคัดลอกข้ามปี (เฉพาะแอดมิน)
  const [copyOpen, setCopyOpen] = useState(false);
  const [fromYear, setFromYear] = useState("2569");
  const [toYear, setToYear] = useState("2570");

  // หน้าต่างแก้ไข/สร้างชุมนุม (แยกระดับชั้นกับคุณสมบัติชัดเจน)
  const [editing, setEditing] = useState<ClubItem | "NEW" | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formGrade, setFormGrade] = useState("ทุกระดับชั้น");
  const [formQualification, setFormQualification] = useState("");
  const [formCapacity, setFormCapacity] = useState("");
  const [formTeachers, setFormTeachers] = useState<AdviserChip[]>([]);
  const [teacherQuery, setTeacherQuery] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await callManageApi<{
        year: string;
        role: "admin" | "teacher";
        clubs: ClubItem[];
        teachers: TeacherOption[];
        yearCounts: Record<string, number>;
      }>();
      setYear(data.year);
      setRole(data.role);
      setClubs(data.clubs);
      setTeachers(data.teachers);
      setYearCounts(data.yearCounts);

      const yrNum = Number(data.year);
      if (Number.isInteger(yrNum)) {
        if ((data.yearCounts[data.year] ?? 0) === 0 && (data.yearCounts[String(yrNum - 1)] ?? 0) > 0) {
          setFromYear(String(yrNum - 1));
          setToYear(data.year);
        } else {
          setFromYear(data.year);
          setToYear(String(yrNum + 1));
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openEditor(item: ClubItem | "NEW") {
    setNotice("");
    setError("");
    setTeacherQuery("");
    if (item === "NEW") {
      setFormTitle("");
      setFormLocation("");
      setFormGrade("ทุกระดับชั้น");
      setFormQualification("");
      setFormCapacity("");
      setFormTeachers([]);
    } else {
      const parsed = splitCondition(item.condition);
      setFormTitle(item.title);
      setFormLocation(item.location);
      setFormGrade(parsed.grade);
      setFormQualification(parsed.qualification);
      setFormCapacity(item.capacityOverride == null ? String(item.capacity || "") : String(item.capacityOverride));
      setFormTeachers(item.advisers);
    }
    setEditing(item);
  }

  function toggleGradeToken(gradeLabel: string) {
    const current = extractGradeSet(formGrade);
    const exists = current.includes(gradeLabel);
    const next = exists
      ? current.filter((p) => p !== gradeLabel)
      : ALL_GRADES.filter((g) => g === gradeLabel || current.includes(g));

    if (next.length === 0 || next.length === ALL_GRADES.length) {
      setFormGrade("ทุกระดับชั้น");
    } else if (next.join(",") === "ม.1,ม.2,ม.3") {
      setFormGrade("ม.1-ม.3");
    } else if (next.join(",") === "ม.4,ม.5,ม.6") {
      setFormGrade("ม.4-ม.6");
    } else {
      setFormGrade(next.join(", "));
    }
  }

  async function saveClub(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setError("");
    try {
      await callManageApi({
        action: "SAVE",
        orderNo: editing === "NEW" ? null : editing.orderNo,
        title: formTitle,
        location: formLocation,
        condition: joinCondition(formGrade, formQualification),
        capacityOverride: formCapacity.trim() === "" ? null : Number(formCapacity),
        teacherIds: formTeachers.map((t) => Number(t.id)),
      });
      setEditing(null);
      setNotice(editing === "NEW" ? "เพิ่มชุมนุมใหม่เรียบร้อยแล้ว" : "บันทึกข้อมูลชุมนุมเรียบร้อยแล้ว");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  async function toggleClubActive(club: ClubItem) {
    const next = !club.isActive;
    if (
      !(await saConfirm(
        next
          ? `ยืนยันเปิดใช้งานชุมนุม "${club.title}"?`
          : `ยืนยันซ่อน/ปิดใช้งานชุมนุม "${club.title}" ในปีการศึกษานี้?`,
      ))
    ) {
      return;
    }
    setSaving(true);
    setError("");
    try {
      await callManageApi({
        action: "TOGGLE_ACTIVE",
        orderNo: club.orderNo,
        isActive: next,
      });
      setNotice(next ? `เปิดใช้งาน "${club.title}" แล้ว` : `ปิดใช้งาน "${club.title}" แล้ว`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "เปลี่ยนสถานะไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyYear() {
    if (
      !(await saConfirm(
        `ยืนยันคัดลอกรายชื่อชุมนุม ครู สถานที่ และเกณฑ์รับสมัครทั้งหมดจากปี ${fromYear} ไปยังปี ${toYear}?\n(ใช้ชื่อเดิมพร้อมเปิดรับสมัครทันที โดยไม่ทับข้อมูลที่มีอยู่แล้ว)`,
      ))
    ) {
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await callManageApi<{
        result: { clubs: number; advisers: number; rules: number; from_year: string; to_year: string };
      }>({
        action: "COPY_YEAR",
        fromYear,
        toYear,
      });
      const r = res.result;
      setCopyOpen(false);
      setNotice(`คัดลอกปี ${r.from_year} → ${r.to_year} สำเร็จ (${r.clubs} ชุมนุม)`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "คัดลอกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  const filteredClubs = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return clubs.filter((c) => {
      if (role === "admin") {
        if (statusFilter === "inactive" && c.isActive) return false;
        if (statusFilter !== "inactive" && !c.isActive) return false;
        if (statusFilter === "open" && c.enrolled >= c.capacity) return false;
        if (statusFilter === "full" && c.enrolled < c.capacity) return false;
      }
      if (!kw) return true;
      return (
        c.title.toLowerCase().includes(kw) ||
        c.location.toLowerCase().includes(kw) ||
        c.condition.toLowerCase().includes(kw) ||
        String(c.orderNo).includes(kw) ||
        c.advisers.some((a) => a.name.toLowerCase().includes(kw))
      );
    });
  }, [clubs, role, search, statusFilter]);

  const teacherMatches = useMemo(() => {
    const kw = teacherQuery.trim().toLowerCase();
    return teachers
      .filter(
        (t) =>
          !formTeachers.some((sel) => sel.id === t.id) &&
          (!kw || t.name.toLowerCase().includes(kw) || t.department.toLowerCase().includes(kw)),
      )
      .slice(0, 12);
  }, [teachers, formTeachers, teacherQuery]);

  const activeGradeTokens = useMemo(() => extractGradeSet(formGrade), [formGrade]);

  const activeTotal = clubs.filter((c) => c.isActive).length;
  const totalSeats = clubs.filter((c) => c.isActive).reduce((sum, c) => sum + c.capacity, 0);
  const totalEnrolled = clubs.filter((c) => c.isActive).reduce((sum, c) => sum + c.enrolled, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-4 text-slate-800">
      {/* แบนเนอร์หัวหน้าธีม CKW Activity */}
      <header className="rounded-2xl bg-blue-950 p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-blue-100">
              {role === "admin" ? "โหมดผู้ดูแลระบบ (จัดการทุกชุมนุม)" : "โหมดครูที่ปรึกษา (เฉพาะชุมนุมของฉัน)"}
            </span>
            <h1 className="text-xl font-extrabold">
              จัดการข้อมูลชุมนุม {year ? `· ปีการศึกษา ${year}` : ""}
            </h1>
            <p className="text-xs text-blue-200">
              แก้ไขชื่อครู สถานที่เรียน ระดับชั้นที่รับ คุณสมบัติ และจำนวนรับได้ในหน้าเดียว มีผลทันทีโดยไม่ต้องกดยืนยันซ้ำ
            </p>
          </div>

          {role === "admin" && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCopyOpen((v) => !v)}
                className="rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
              >
                📦 คัดลอกชุมนุมข้ามปี
              </button>
              <button
                type="button"
                onClick={() => openEditor("NEW")}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-emerald-500"
              >
                + เพิ่มชุมนุมใหม่
              </button>
            </div>
          )}
        </div>

        {/* สรุปภาพรวมสั้นๆ */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-white/10 pt-3 text-center text-xs">
          <div className="rounded-xl bg-white/10 p-2">
            <span className="block text-blue-200">{role === "admin" ? "ชุมนุมที่เปิด" : "ชุมนุมของฉัน"}</span>
            <strong className="text-base font-extrabold">{activeTotal} ชุมนุม</strong>
          </div>
          <div className="rounded-xl bg-white/10 p-2">
            <span className="block text-blue-200">จำนวนรับรวม</span>
            <strong className="text-base font-extrabold">{totalSeats.toLocaleString()} คน</strong>
          </div>
          <div className="rounded-xl bg-white/10 p-2">
            <span className="block text-blue-200">สมัครแล้ว</span>
            <strong className="text-base font-extrabold">{totalEnrolled.toLocaleString()} คน</strong>
          </div>
        </div>
      </header>

      {/* กล่องคัดลอกข้ามปี (เปิดเฉพาะเมื่อแอดมินคลิก) */}
      {role === "admin" && copyOpen && (
        <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-blue-950">คัดลอกรายชื่อชุมนุมและครูจากปีเก่า</h2>
              <p className="text-xs text-slate-600">
                ดึงชื่อชุมนุมเดิม ครูที่ปรึกษา สถานที่ และเกณฑ์รับสมัครไปปีใหม่ในคลิกเดียว (ไม่คัดลอกนักเรียนเก่า)
                {Object.keys(yearCounts).length > 0 &&
                  ` · ข้อมูลที่มี: ${Object.entries(yearCounts)
                    .sort()
                    .map(([y, n]) => `ปี ${y} (${n})`)
                    .join(", ")}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCopyOpen(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              ✕ ปิด
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold text-slate-700">
              จากปีต้นทาง
              <input
                type="text"
                maxLength={4}
                value={fromYear}
                onChange={(e) => setFromYear(e.target.value)}
                className="mt-1 block w-28 rounded-lg border bg-white px-3 py-2 text-sm font-bold"
              />
            </label>
            <span className="pb-2 font-bold text-slate-400">→</span>
            <label className="text-xs font-semibold text-slate-700">
              ไปยังปีปลายทาง
              <input
                type="text"
                maxLength={4}
                value={toYear}
                onChange={(e) => setToYear(e.target.value)}
                className="mt-1 block w-28 rounded-lg border bg-white px-3 py-2 text-sm font-bold"
              />
            </label>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCopyYear()}
              className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              {saving ? "กำลังคัดลอก..." : `ยืนยันคัดลอกไปปี ${toYear}`}
            </button>
          </div>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
          ✓ {notice}
        </p>
      )}

      {/* แถบค้นหาและตัวกรอง */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาลำดับ, ชื่อชุมนุม, ชื่อครู, ระดับชั้น, คุณสมบัติ หรือสถานที่เรียน..."
          className="min-w-60 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
        />
        {role === "admin" && (
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(
              [
                ["active", "เปิดใช้งาน"],
                ["open", "ยังมีที่ว่าง"],
                ["full", "เต็มแล้ว"],
                ["inactive", "ปิดใช้งาน"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-lg px-3 py-2 font-bold transition ${
                  statusFilter === key
                    ? "bg-blue-900 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* ตารางรวมข้อมูลชุมนุม (แยกคอลัมน์ระดับชั้น และ คุณสมบัติ) */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">กำลังโหลดข้อมูลชุมนุม...</p>
        ) : filteredClubs.length === 0 ? (
          <div className="space-y-2 p-8 text-center">
            <p className="text-sm font-semibold text-slate-600">
              {role === "teacher"
                ? "ไม่พบชุมนุมที่ผูกกับบัญชีอีเมลของท่านในปีการศึกษานี้"
                : "ไม่พบรายการชุมนุมตามเงื่อนไขที่ค้นหา"}
            </p>
            {role === "admin" && clubs.length === 0 && (
              <p className="text-xs text-slate-500">
                สามารถกดปุ่ม &ldquo;📦 คัดลอกชุมนุมข้ามปี&rdquo; ด้านบนเพื่อดึงรายชื่อชุมนุมเดิมมาตั้งต้นได้ทันที
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs font-bold text-slate-600">
                <tr>
                  <th className="w-14 px-3 py-3 text-center">รหัส</th>
                  <th className="px-3 py-3">ชื่อชุมนุม / สถานที่เรียน</th>
                  <th className="px-3 py-3">ครูที่ปรึกษา</th>
                  <th className="w-32 px-3 py-3">ระดับชั้น</th>
                  <th className="px-3 py-3">คุณสมบัติ</th>
                  <th className="w-36 px-3 py-3 text-center">สมัครแล้ว / รับได้</th>
                  <th className="w-36 px-3 py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClubs.map((club) => {
                  const full = club.enrolled >= club.capacity && club.capacity > 0;
                  const pct =
                    club.capacity > 0
                      ? Math.min(100, Math.round((100 * club.enrolled) / club.capacity))
                      : 0;
                  const { grade, qualification } = splitCondition(club.condition);
                  return (
                    <tr key={club.orderNo} className="align-top hover:bg-slate-50/70">
                      <td className="px-3 py-3 text-center font-bold text-slate-500">
                        #{club.orderNo}
                      </td>
                      <td className="space-y-1 px-3 py-3">
                        <p className="font-bold text-slate-900">{club.title}</p>
                        <p className="text-xs text-slate-500">
                          📍 {club.location || "ยังไม่ระบุสถานที่เรียน"}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {club.advisers.length > 0 ? (
                            club.advisers.map((a) => (
                              <span
                                key={a.id}
                                className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-900"
                              >
                                {a.name}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs font-semibold text-red-600">ยังไม่เลือกครู</span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-900">
                          {grade}
                        </span>
                      </td>
                      <td className="max-w-xs whitespace-pre-wrap px-3 py-3 text-xs text-slate-700">
                        {qualification ? (
                          qualification
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                            full
                              ? "bg-amber-100 text-amber-900"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {club.enrolled} / {club.capacity}
                        </span>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full ${full ? "bg-amber-500" : "bg-emerald-600"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditor(club)}
                            className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800"
                          >
                            แก้ไข
                          </button>
                          {role === "admin" && (
                            <button
                              type="button"
                              onClick={() => void toggleClubActive(club)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              {club.isActive ? "ซ่อน" : "เปิดคืน"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* หน้าต่างป๊อปอัปแก้ไข / เพิ่มชุมนุม (แยกช่องระดับชั้น และ คุณสมบัติ) */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !saving && setEditing(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        >
          <form
            onSubmit={saveClub}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b pb-3">
              <div>
                <p className="text-xs font-bold text-blue-700">
                  {editing === "NEW"
                    ? "เพิ่มชุมนุมใหม่"
                    : `แก้ไขข้อมูลชุมนุม #${editing.orderNo}`}
                </p>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {editing === "NEW" ? "กรอกรายละเอียดชุมนุม" : editing.title}
                </h2>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-bold text-slate-600 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            {/* 1. ชื่อชุมนุม */}
            <label className="block text-sm font-bold text-slate-800">
              ชื่อชุมนุม
              <input
                type="text"
                required
                maxLength={200}
                disabled={role !== "admin" || saving}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="เช่น ชุมนุมแบดมินตัน"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal disabled:bg-slate-100"
              />
              {role !== "admin" && (
                <span className="mt-1 block text-[11px] font-normal text-slate-500">
                  ใช้ชื่อชุมนุมเดิมตามทะเบียนโรงเรียน (หากต้องการเปลี่ยนชื่อหลักแจ้งผู้ดูแลระบบ)
                </span>
              )}
            </label>

            {/* 2. ครูที่ปรึกษา (แอดมินเพิ่ม/ลบได้อิสระ) */}
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-800">ครูที่ปรึกษาชุมนุม</p>
              <div className="flex flex-wrap gap-1.5">
                {formTeachers.map((t) => (
                  <span
                    key={t.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-950"
                  >
                    {t.name}
                    {role === "admin" && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormTeachers((prev) => prev.filter((x) => x.id !== t.id))
                        }
                        className="text-blue-700 hover:text-red-600"
                        aria-label={`ลบ ${t.name}`}
                      >
                        ✕
                      </button>
                    )}
                  </span>
                ))}
                {formTeachers.length === 0 && (
                  <span className="text-xs text-slate-400">ยังไม่ได้เลือกครูที่ปรึกษา</span>
                )}
              </div>

              {role === "admin" && (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={teacherQuery}
                    onChange={(e) => setTeacherQuery(e.target.value)}
                    placeholder="+ พิมพ์ชื่อครูเพื่อคลิกเพิ่ม..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  {teacherQuery.trim() && (
                    <div className="max-h-36 divide-y overflow-y-auto rounded-xl border bg-slate-50 text-xs">
                      {teacherMatches.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setFormTeachers((prev) => [...prev, { id: t.id, name: t.name }]);
                            setTeacherQuery("");
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-blue-50"
                        >
                          <span className="font-bold text-slate-800">{t.name}</span>
                          <span className="text-slate-500">{t.department}</span>
                        </button>
                      ))}
                      {teacherMatches.length === 0 && (
                        <p className="p-2.5 text-slate-500">ไม่พบรายชื่อครูที่ค้นหา</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. ระดับชั้นที่เปิดรับ (แยกจากคุณสมบัติ) */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-sm font-bold text-slate-800">ระดับชั้นที่เปิดรับ</p>
              <div className="flex flex-wrap gap-1.5">
                {GRADE_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setFormGrade(preset.value)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                      formGrade.trim() === preset.value
                        ? "border-blue-800 bg-blue-800 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_GRADES.map((g) => {
                  const active = activeGradeTokens.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleGradeToken(g)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                        active
                          ? "border-emerald-700 bg-emerald-700 text-white"
                          : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                maxLength={120}
                value={formGrade}
                onChange={(e) => setFormGrade(e.target.value)}
                placeholder="เช่น ทุกระดับชั้น, ม.1-ม.3, ม.4, ม.5"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            {/* 4. คุณสมบัติเพิ่มเติม (แยกช่องกรอกชัดเจน) */}
            <label className="block text-sm font-bold text-slate-800">
              คุณสมบัติเพิ่มเติม
              <textarea
                rows={2}
                maxLength={800}
                value={formQualification}
                onChange={(e) => setFormQualification(e.target.value)}
                placeholder="เช่น เป็นนักเรียนกิ๊ฟแมท, คณะกรรมการสภานักเรียน (เว้นว่างได้หากไม่มีเงื่อนไขเพิ่ม)"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            {/* 5. สถานที่เรียน และ จำนวนรับ */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-800">
                สถานที่เรียน
                <input
                  type="text"
                  maxLength={200}
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="เช่น ห้อง 324 / โรงยิม"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="block text-sm font-bold text-slate-800">
                จำนวนรับสูงสุด (คน)
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={formCapacity}
                  onChange={(e) => setFormCapacity(e.target.value)}
                  placeholder={`ค่าเริ่มต้น ${Math.max(1, formTeachers.length) * 20} คน`}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
                <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                  เว้นว่างเพื่อใช้ค่ามาตรฐาน (ครูละ 20 คน)
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t pt-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving || !formTitle.trim() || (role === "admin" && formTeachers.length === 0)}
                className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
