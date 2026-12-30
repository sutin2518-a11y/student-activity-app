// src/app/admin/students/page.tsx
"use client";

import { saConfirm } from "@/lib/sa-dialog";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { supabase } from "@/lib/supabase";
import ClubChoicePicker from "@/components/sa/ClubChoicePicker";
import {
  requestClub,
  checkClubGradeEligibility,
  type ClubChoice,
} from "@/lib/sa-club-request-client";
import type { Unit as UniformUnit } from "@/lib/sa-uniform-students";
import {
  type Student,
  type ImportRow,
  grades as gradeOptions,
  headers,
  sortStudents,
  filterStudents,
  parseImport,
} from "./master-tools";
import StudentAccountsTab from "./StudentAccountsTab";
import StudentEditActivityPanel, {
  type PendingUniformChange,
} from "./StudentEditActivityPanel";
import NewStudentUniformPicker from "./NewStudentUniformPicker";
import StudentTransferReportsTab, {
  type TransferReport,
} from "./StudentTransferReportsTab";

type FormData = {
  student_id_card: string;
  full_name: string;
  grade_level: string;
  classroom: string;
  no: string;
  gender: string;
};

const emptyForm: FormData = {
  student_id_card: "",
  full_name: "",
  grade_level: "",
  classroom: "",
  no: "",
  gender: "",
};

const boxInput =
  "peer h-12 w-full rounded-xl border border-slate-300 bg-white px-3 pt-3 text-sm text-slate-900 outline-none focus:border-red-600 focus:ring-2 focus:ring-red-600/10 disabled:bg-slate-100";

function FloatingField({
  name,
  value,
  onChange,
  disabled,
  type = "text",
  required = true,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="relative block">
      <input
        aria-label={name}
        type={type}
        value={value}
        disabled={disabled}
        required={required}
        placeholder=" "
        onChange={(e) => onChange(e.target.value)}
        className={boxInput}
      />
      <span className="pointer-events-none absolute left-3 top-0 -translate-y-1/2 rounded bg-white px-1 text-xs font-semibold text-slate-600 transition-all peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-sm peer-focus:top-0 peer-focus:-translate-y-1/2 peer-focus:text-xs peer-focus:text-red-700">
        {name}
      </span>
    </label>
  );
}

function FloatingSelect({
  name,
  value,
  onChange,
  options,
  required = true,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <label className="relative block">
      <select
        aria-label={name}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 pt-2 text-sm text-slate-900 outline-none focus:border-red-600 focus:ring-2 focus:ring-red-600/10"
      >
        <option value="">{required ? "-- เลือก --" : "ทั้งหมด"}</option>
        {options.map((opt) => (
          <option value={opt.value} key={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute left-3 top-0 -translate-y-1/2 rounded bg-white px-1 text-xs font-semibold text-slate-600">
        {name}
      </span>
    </label>
  );
}

class StudentApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function apiRequest<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  query = "",
  body?: unknown,
): Promise<T> {
  // getSession is only used to send a bearer token. API independently verifies it with Auth.
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (sessionError || !token) {
    throw new StudentApiError("กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลก่อนใช้งาน", 401);
  }
  const response = await fetch(`/api/admin/students${query}`, {
    method,
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new StudentApiError(result?.error || `คำขอล้มเหลว (${response.status})`, response.status);
  }
  return result as T;
}

function StudentMasterTab({
  prefillReport,
  onClearPrefill,
  onReportResolved,
}: {
  prefillReport?: TransferReport | null;
  onClearPrefill?: () => void;
  onReportResolved?: () => void;
}) {
  const [registry, setRegistry] = useState<Student[] | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [q, setQ] = useState("");
  const [grade, setGrade] = useState("");
  const [room, setRoom] = useState("");
  const [status, setStatus] = useState<"active" | "inactive" | "all">("active");
  const [reload, setReload] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<FormData | null>(null);
  const [club, setClub] = useState<ClubChoice | null>(null);
  const [removeClub, setRemoveClub] = useState(false);
  const [clubItems, setClubItems] = useState<ClubChoice[] | null>(null);
  const [clubBusy, setClubBusy] = useState(false);
  const [clubError, setClubError] = useState("");
  const [pendingUniform, setPendingUniform] = useState<PendingUniformChange | null>(null);
  const [newUniform, setNewUniform] = useState<UniformUnit | null>(null);
  const [activeReportId, setActiveReportId] = useState<number | null>(null);

  // ดึงข้อมูลจากคำร้องแจ้งย้ายเข้าใหม่มาเปิดฟอร์มเพิ่มนักเรียนอัตโนมัติ
  useEffect(() => {
    if (!prefillReport) return;
    setEditing(null);
    setClub(null);
    setRemoveClub(false);
    setClubItems(null);
    setClubError("");
    setPendingUniform(null);
    setNewUniform(null);
    setActiveReportId(prefillReport.id);
    setForm({
      student_id_card: prefillReport.student_id_card || "",
      full_name: prefillReport.student_name || "",
      grade_level: prefillReport.grade_level || "",
      classroom: prefillReport.classroom || "",
      no: prefillReport.student_no != null ? String(prefillReport.student_no) : "",
      gender: prefillReport.gender || "",
    });
    setError("");
    setMessage(
      `ดึงข้อมูลจากคำร้องแจ้งย้ายเข้าของ ${prefillReport.student_name} แล้ว (กรุณาตรวจสอบรหัสนักเรียนและเลขที่ก่อนบันทึก)`,
    );
    onClearPrefill?.();
  }, [prefillReport, onClearPrefill]);

  async function loadClubs() {
    setClubBusy(true);
    setClubError("");
    try {
      const r = await requestClub<{ items: ClubChoice[] }>("?mode=admin-catalog");
      setClubItems(r.items);
    } catch (e) {
      setClubError(e instanceof Error ? e.message : "โหลดชุมนุมไม่สำเร็จ");
    } finally {
      setClubBusy(false);
    }
  }

  // ล้างชุมนุมที่เลือกไว้อัตโนมัติหากแอดมินเปลี่ยนระดับชั้นแล้วไม่ตรงเงื่อนไข
  useEffect(() => {
    if (!club || !form?.grade_level) return;
    const check = checkClubGradeEligibility(
      form.grade_level,
      club.condition_text ?? club.grade_condition,
    );
    if (!check.eligible) {
      setClub(null);
    }
  }, [form?.grade_level, club]);

  useEffect(() => {
    let alive = true;
    let requestId = 0;
    const load = async () => {
      const id = ++requestId;
      setLoading(true);
      setRegistry(null);
      setError("");
      try {
        const result = await apiRequest<{ students: Student[] }>("GET", "?mode=master");
        if (alive && id === requestId) {
          setRegistry(
            result.students
              .map((s) => ({
                ...s,
                student_id_card: String(s.student_id_card),
                classroom: s.classroom == null ? null : String(s.classroom),
              }))
              .sort(sortStudents),
          );
        }
      } catch (e) {
        if (alive && id === requestId) {
          setError(e instanceof Error ? e.message : "ไม่สามารถอ่านข้อมูลทะเบียนนักเรียนได้");
        }
      } finally {
        if (alive && id === requestId) setLoading(false);
      }
    };
    void load();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        ++requestId;
        setRegistry(null);
        setLoading(false);
        setError("กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลก่อนใช้งาน");
        setForm(null);
        setImportOpen(false);
        setImportRows([]);
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        setTimeout(() => {
          if (alive) void load();
        }, 0);
      }
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [reload]);

  const filtered = useMemo(
    () => filterStudents(registry ?? [], q, grade, room, status),
    [registry, q, grade, room, status],
  );
  const total = filtered.length;
  const pageCount = Math.max(1, Math.ceil(total / 50));
  const visiblePage = Math.min(page, pageCount);
  const students = filtered.slice((visiblePage - 1) * 50, visiblePage * 50);

  const counts = useMemo(
    () => ({
      total: registry?.length ?? 0,
      active: registry?.filter((s) => s.is_active === true).length ?? 0,
      inactive: registry?.filter((s) => s.is_active === false).length ?? 0,
      byGrade: Object.fromEntries(
        gradeOptions.map((g) => [
          g,
          registry?.filter((s) => s.grade_level === g && s.is_active === true).length ?? 0,
        ]),
      ),
    }),
    [registry],
  );

  const busy = loading || saving || importBusy || exporting;
  const canManage = registry !== null && !busy;
  const showCount = (n: number) => (registry === null ? "—" : n.toLocaleString("th-TH"));
  const chooseGrade = (g: string) => {
    setGrade(g);
    setRoom("");
    setPage(1);
  };
  const chooseStatus = (v: "active" | "inactive" | "all") => {
    setStatus(v);
    setPage(1);
  };
  const roomOptions = Array.from({ length: 30 }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  }));
  const filterRooms = useMemo(
    () =>
      Array.from(
        new Set(
          (registry ?? [])
            .filter((s) => !grade || s.grade_level === grade)
            .map((s) => s.classroom)
            .filter((r): r is string => Boolean(r)),
        ),
      )
        .sort((a, b) => a.localeCompare(b, "th", { numeric: true }))
        .map((value) => ({ value, label: value })),
    [registry, grade],
  );

  const downloadExcel = async (template: boolean) => {
    if (busy || (!template && (!registry || !filtered.length))) return;
    setExporting(true);
    setError("");
    try {
      const XLSX = await import("xlsx");
      const values = template
        ? [headers]
        : [
            headers.concat("สถานะ"),
            ...filtered.map((s) => [
              String(s.student_id_card),
              s.full_name ?? "",
              s.grade_level ?? "",
              s.classroom ?? "",
              s.no ?? "",
              s.gender ?? "",
              s.is_active ? "ใช้งาน" : "ปิดใช้งาน",
            ]),
          ];
      const sheet = XLSX.utils.aoa_to_sheet(values);
      sheet["!cols"] = [14, 36, 12, 10, 10, 12, 15].map((wch) => ({ wch }));
      if (!template) sheet["!autofilter"] = { ref: sheet["!ref"]! };
      // Store student IDs as text, including leading zeroes.
      for (let i = 1; i < values.length; i++) {
        const cell = sheet[XLSX.utils.encode_cell({ r: i, c: 0 })];
        if (cell) cell.z = "@";
      }
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheet, "ทะเบียนนักเรียน");
      if (template) {
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.aoa_to_sheet([
            ["รูปแบบข้อมูล"],
            ["รหัสนักเรียน: ตั้งเซลล์เป็นข้อความก่อนกรอก เพื่อรักษาเลข 0 นำหน้า"],
            ["ระดับชั้น: ม.1 ถึง ม.6"],
            ["ห้อง: 1–30"],
            ["เลขที่: 1–100"],
            ["เพศ: ชาย / หญิง / อื่น ๆ / ไม่ระบุ / เว้นว่าง"],
            ["นำเข้าเฉพาะนักเรียนรหัสใหม่ ไม่เขียนทับข้อมูลเดิม"],
          ]),
          "วิธีกรอก",
        );
      }
      XLSX.writeFile(
        wb,
        template
          ? "SA-student-template.xlsx"
          : `SA-students-${grade || "all"}-${room || "all"}-${status}.xlsx`,
      );
    } catch {
      setError("ไม่สามารถสร้างไฟล์ Excel ได้");
    } finally {
      setExporting(false);
    }
  };

  const readImport = async (file: File) => {
    if (!canManage || !registry) return;
    setImportBusy(true);
    setImportRows([]);
    setImportError("");
    setProgress(0);
    try {
      if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 5 * 1024 * 1024) {
        throw new Error("ใช้ไฟล์ .xlsx ขนาดไม่เกิน 5 MB");
      }
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), {
        type: "array",
        sheetRows: 1002,
        cellFormula: true,
      });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("ไม่พบข้อมูลในไฟล์");
      if (sheet["!fullref"] && XLSX.utils.decode_range(sheet["!fullref"]).e.r > 1000) {
        throw new Error("นำเข้าได้ครั้งละไม่เกิน 1,000 รายชื่อ");
      }
      if (
        Object.entries(sheet).some(
          ([key, cell]) =>
            !key.startsWith("!") && typeof cell === "object" && cell !== null && "f" in cell && cell.f,
        )
      ) {
        throw new Error("กรุณาใช้ข้อมูลที่เป็นค่า ไม่ใช้สูตร Excel");
      }
      const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: false,
        defval: "",
        blankrows: true,
      });
      setImportRows(parseImport(grid, registry));
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "อ่านไฟล์ไม่สำเร็จ");
    } finally {
      setImportBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const confirmImport = async () => {
    const ready = importRows.filter((r) => r.state === "ready");
    if (!canManage || !ready.length || importRows.some((r) => r.state === "invalid")) return;
    if (!(await saConfirm(`เพิ่มนักเรียนใหม่ ${ready.length} คน โดยไม่แก้ไขข้อมูลเดิม ใช่หรือไม่?`))) {
      return;
    }
    setImportBusy(true);
    setProgress(0);
    setImportError("");
    let saved = 0;
    let failed = 0;
    try {
      for (const [i, row] of ready.entries()) {
        try {
          await apiRequest("POST", "", { student: row.student });
          saved++;
          setImportRows((old) =>
            old.map((r) => (r.line === row.line ? { ...r, state: "done", issue: "เพิ่มแล้ว" } : r)),
          );
        } catch (e) {
          failed++;
          setImportRows((old) =>
            old.map((r) =>
              r.line === row.line
                ? { ...r, state: "failed", issue: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" }
                : r,
            ),
          );
          if (!(e instanceof StudentApiError) || e.status >= 500 || e.status === 401 || e.status === 403) {
            setProgress(i + 1);
            break;
          }
        }
        setProgress(i + 1);
      }
      setMessage(`เพิ่มแล้ว ${saved} คน${failed ? ` · ไม่สำเร็จ ${failed} คน` : ""}`);
      if (failed) {
        setImportError(
          "ตรวจสอบรายการที่ไม่สำเร็จด้านล่าง ก่อนนำเข้าใหม่ รายการที่ยังไม่ได้บันทึกจะแสดงว่าพร้อมนำเข้า",
        );
      }
    } finally {
      setImportBusy(false);
      setReload((n) => n + 1);
    }
  };

  const updateField = (key: keyof FormData, value: string) => {
    setForm((old) => (old ? { ...old, [key]: value } : old));
  };

  const closeModal = () => {
    if (saving) return;
    setForm(null);
    setActiveReportId(null);
  };

  const openNew = () => {
    setEditing(null);
    setClub(null);
    setRemoveClub(false);
    setClubItems(null);
    setClubError("");
    setPendingUniform(null);
    setNewUniform(null);
    setActiveReportId(null);
    setForm({ ...emptyForm });
    setError("");
    setMessage("");
  };

  const openEdit = (student: Student) => {
    setEditing(student);
    setClub(null);
    setRemoveClub(false);
    setPendingUniform(null);
    setNewUniform(null);
    setActiveReportId(null);
    setForm({
      student_id_card: student.student_id_card,
      full_name: student.full_name || "",
      grade_level: student.grade_level || "",
      classroom: student.classroom || "",
      no: student.no == null ? "" : String(student.no),
      gender: student.gender || "",
    });
    setError("");
    setMessage("");
  };

  const notice = (messageText: string) => {
    setMessage(messageText);
    setError("");
    setReload((n) => n + 1);
  };

  const submitStudent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || !canManage) return;
    if (!/^\d{4,12}$/.test(form.student_id_card.trim())) {
      setError("กรุณากรอกรหัสประจำตัวนักเรียนเป็นตัวเลข 4–12 หลัก");
      return;
    }

    // ตรวจเงื่อนไขระดับชั้นของชุมนุมก่อนส่ง (ข้ามหากเป็นการถอนชื่อออก)
    if (!removeClub && club) {
      const check = checkClubGradeEligibility(
        form.grade_level,
        club.condition_text ?? club.grade_condition,
      );
      if (!check.eligible) {
        setError(`ไม่สามารถลงทะเบียนชุมนุมได้: ${check.reason}`);
        return;
      }
    }

    const student = { ...form, no: Number(form.no), classroom: form.classroom.trim() };
    setSaving(true);
    setError("");
    try {
      if (editing) {
        // ส่ง removeClub หรือ assignClub ไปพร้อม PATCH /api/admin/students โดยตรง (รองรับถอนชื่อ / เปลี่ยนชุมนุม / บรรจุชุมนุมเต็ม)
        await apiRequest("PATCH", "", {
          id: editing.id,
          student,
          ...(removeClub ? { removeClub: true } : club ? { assignClub: club } : {}),
        });

        // หากมีการเลือกเพิ่มหรือเปลี่ยนสังกัดเครื่องแบบ ม.ต้น
        if (pendingUniform) {
          const { data: sess } = await supabase.auth.getSession();
          const token = sess.session?.access_token;
          if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
          const uRes = await fetch("/api/admin/uniform/students", {
            method: "POST",
            cache: "no-store",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              operation: pendingUniform.operation,
              students: [
                {
                  master_id: pendingUniform.studentMasterId,
                  expected: pendingUniform.expected,
                },
              ],
              target: pendingUniform.target,
              reason: pendingUniform.reason,
            }),
          });
          const uBody = await uRes.json().catch(() => ({}));
          if (!uRes.ok) {
            throw new Error(
              uBody?.error || "บันทึกข้อมูลพื้นฐานแล้ว แต่เปลี่ยนสังกัดเครื่องแบบไม่สำเร็จ",
            );
          }
        }

        notice(
          removeClub
            ? "บันทึกข้อมูลและถอนชื่อออกจากชุมนุมเรียบร้อยแล้ว"
            : "บันทึกข้อมูลนักเรียนและกิจกรรมเรียบร้อยแล้ว",
        );
      } else {
        const created = await apiRequest<{ record?: { id?: string | number } }>("POST", "", {
          student,
          club: club && !club.is_full ? club : null,
        });

        // หากเลือกชุมนุมที่เต็มแล้ว ให้บรรจุผ่าน PATCH /api/admin/students (สิทธิ์แอดมินกลาง)
        if (club && club.is_full && created?.record?.id) {
          await apiRequest("PATCH", "", {
            id: created.record.id,
            student,
            assignClub: club,
          });
        }

        // หากเลือกสังกัดเครื่องแบบสำหรับนักเรียน ม.ต้น ใหม่ด้วย
        if (newUniform && created?.record?.id) {
          const { data: sess } = await supabase.auth.getSession();
          const token = sess.session?.access_token;
          if (token) {
            const uRes = await fetch("/api/admin/uniform/students", {
              method: "POST",
              cache: "no-store",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                operation: "assign",
                students: [{ master_id: String(created.record.id), expected: null }],
                target: newUniform,
                reason: "เพิ่มสังกัดเครื่องแบบตอนรับนักเรียนใหม่",
              }),
            });
            if (!uRes.ok) {
              const uBody = await uRes.json().catch(() => ({}));
              throw new Error(
                uBody?.error || "เพิ่มนักเรียนแล้ว แต่บันทึกสังกัดเครื่องแบบไม่สำเร็จ",
              );
            }
          }
        }

        // ปิดคำร้องแจ้งย้ายเข้าให้อัตโนมัติ หากเปิดฟอร์มมาจากแท็บแจ้งย้ายเข้า–ออก
        let resolvedFromReport = false;
        if (activeReportId) {
          const { data: sess } = await supabase.auth.getSession();
          const token = sess.session?.access_token;
          if (token) {
            const rRes = await fetch("/api/admin/students/reports", {
              method: "PATCH",
              cache: "no-store",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                id: activeReportId,
                action: "resolve",
                admin_note: `เพิ่มนักเรียนรหัส ${student.student_id_card} เข้าทะเบียนกลางเรียบร้อยแล้ว`,
              }),
            }).catch(() => null);
            if (rRes?.ok) {
              resolvedFromReport = true;
              onReportResolved?.();
            }
          }
        }

        notice(
          resolvedFromReport
            ? "เพิ่มนักเรียนและปิดคำร้องแจ้งย้ายเข้าเรียบร้อยแล้ว"
            : club || newUniform
              ? "เพิ่มนักเรียนพร้อมกิจกรรมเรียบร้อยแล้ว"
              : "เพิ่มนักเรียนรายบุคคลเรียบร้อยแล้ว",
        );
      }
      setForm(null);
      setEditing(null);
      setClub(null);
      setRemoveClub(false);
      setPendingUniform(null);
      setNewUniform(null);
      setActiveReportId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกข้อมูลไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const changeActive = async (student: Student) => {
    if (!canManage) return;
    const isRestoring = !student.is_active;
    const label = isRestoring ? "คืนสถานะ" : "ปิดใช้งาน";
    if (
      !(await saConfirm(
        `${label}นักเรียน ${student.full_name || student.student_id_card} (รหัส ${student.student_id_card}) ใช่หรือไม่?\nข้อมูลประวัติจะไม่ถูกลบ`,
      ))
    ) {
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (isRestoring) await apiRequest("PATCH", "", { id: student.id, restore: true });
      else await apiRequest("DELETE", "", { id: student.id });
      notice(`${label}ข้อมูลเรียบร้อยแล้ว (ไม่ลบประวัติเดิม)`);
    } catch (e) {
      setError(e instanceof Error ? e.message : `${label}ไม่สำเร็จ`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full space-y-4 text-slate-900">
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 md:p-6">
        <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
          <h1 className="text-2xl font-bold">ทะเบียนนักเรียนกลาง</h1>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canManage}
              onClick={() => {
                setImportOpen(true);
                setImportRows([]);
                setImportError("");
                setProgress(0);
              }}
              className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              นำเข้า Excel
            </button>
            <button
              type="button"
              disabled={!canManage || !total}
              onClick={() => downloadExcel(false)}
              className="rounded-xl border border-emerald-700 px-4 py-3 text-sm font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40"
            >
              ส่งออก Excel ({showCount(total)})
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={openNew}
              className="rounded-xl bg-red-700 px-4 py-3 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-40"
            >
              + เพิ่มนักเรียน
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2 md:gap-4">
        {(
          [
            { label: "ทั้งหมด", value: counts.total, key: "all", style: "text-slate-900" },
            { label: "ใช้งาน", value: counts.active, key: "active", style: "text-emerald-700" },
            { label: "ปิดใช้งาน", value: counts.inactive, key: "inactive", style: "text-slate-600" },
          ] as const
        ).map((c) => (
          <button
            type="button"
            key={c.key}
            disabled={!registry}
            onClick={() => {
              chooseStatus(c.key);
              chooseGrade("");
              setQ("");
            }}
            className={`rounded-2xl border bg-white p-3 text-left shadow-sm md:p-5 ${
              status === c.key ? "border-red-500 ring-1 ring-red-500" : "border-slate-200"
            }`}
          >
            <span className="block text-xs text-slate-600 md:text-sm">{c.label}</span>
            <strong className={`block text-xl md:text-3xl ${c.style}`}>{showCount(c.value)}</strong>
          </button>
        ))}
      </div>

      <div className="text-xs font-semibold text-slate-600">นักเรียนปัจจุบันแยกตามระดับชั้น</div>
      <div className="grid grid-cols-3 gap-2 md:grid-cols-6">
        {gradeOptions.map((g) => (
          <button
            type="button"
            disabled={!registry}
            key={g}
            onClick={() => {
              chooseGrade(grade === g ? "" : g);
              chooseStatus("active");
              setQ("");
            }}
            className={`rounded-xl border p-3 text-left ${
              grade === g && status === "active"
                ? "border-red-600 bg-red-50 text-red-800"
                : "border-slate-200 bg-white text-slate-800"
            }`}
          >
            <span className="block text-xs font-semibold">{g}</span>
            <strong className="text-lg md:text-xl">{showCount(counts.byGrade[g])}</strong>
          </button>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="sm:col-span-2">
            <FloatingField
              name="ค้นหาด้วยรหัสหรือชื่อ–นามสกุล"
              value={q}
              required={false}
              onChange={(value) => {
                setQ(value);
                setPage(1);
              }}
            />
          </div>
          <FloatingSelect
            name="ระดับชั้น"
            value={grade}
            required={false}
            onChange={chooseGrade}
            options={gradeOptions.map((value) => ({ value, label: value }))}
          />
          <FloatingSelect
            name="ห้อง"
            value={room}
            required={false}
            onChange={(v) => {
              setRoom(v);
              setPage(1);
            }}
            options={filterRooms}
          />
          <FloatingSelect
            name="สถานะ"
            value={status}
            onChange={(v) => {
              if (v) chooseStatus(v as "active" | "inactive" | "all");
            }}
            options={[
              { value: "active", label: "ใช้งาน" },
              { value: "inactive", label: "ปิดใช้งาน" },
              { value: "all", label: "ทั้งหมด" },
            ]}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            พบ <strong className="text-slate-900">{showCount(total)}</strong> รายการในเงื่อนไขนี้
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => setReload((n) => n + 1)}
            className="text-xs font-semibold text-red-700 underline disabled:opacity-50"
          >
            รีเฟรชข้อมูล
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {message}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-100 text-xs font-semibold text-slate-700">
              <tr>
                <th className="p-4">รหัสนักเรียน</th>
                <th className="p-4">ชื่อ–นามสกุล</th>
                <th className="p-4">ชั้น/ห้อง</th>
                <th className="p-4">เลขที่</th>
                <th className="p-4">เพศ</th>
                <th className="p-4">สถานะ</th>
                <th className="p-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500">
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>
              ) : registry === null ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500">
                    ไม่สามารถโหลดข้อมูลได้
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500">
                    ไม่พบข้อมูลในเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="p-4 font-mono font-semibold">{s.student_id_card}</td>
                    <td className="p-4 font-semibold">{s.full_name || "-"}</td>
                    <td className="p-4">
                      {s.grade_level || "-"}/{s.classroom || "-"}
                    </td>
                    <td className="p-4">{s.no ?? "-"}</td>
                    <td className="p-4">{s.gender || "-"}</td>
                    <td className="p-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          s.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {s.is_active ? "ใช้งาน" : "ปิดใช้งาน"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-4 text-right">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => openEdit(s)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => changeActive(s)}
                        className={`ml-2 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                          s.is_active
                            ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                            : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        {s.is_active ? "ปิดใช้งาน" : "คืนสถานะ"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="divide-y divide-slate-100 md:hidden">
          {loading || registry === null || !students.length ? (
            <p className="p-6 text-center text-sm text-slate-500">
              {loading
                ? "กำลังโหลดข้อมูล..."
                : registry === null
                  ? "ไม่สามารถโหลดข้อมูลได้"
                  : "ไม่พบข้อมูล"}
            </p>
          ) : (
            students.map((s) => (
              <article key={s.id} className="p-3">
                <div className="flex justify-between gap-2">
                  <div className="min-w-0">
                    <div className="break-words font-bold">{s.full_name || "-"}</div>
                    <div className="text-xs text-slate-600">
                      {s.student_id_card} · {s.grade_level || "-"}/{s.classroom || "-"} · เลขที่{" "}
                      {s.no ?? "-"} · {s.gender || "-"}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs ${
                      s.is_active ? "text-emerald-700" : "text-slate-500"
                    }`}
                  >
                    {s.is_active ? "ใช้งาน" : "ปิดใช้งาน"}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => openEdit(s)}
                    className="rounded-lg border px-3 py-2 text-xs font-semibold"
                  >
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => changeActive(s)}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      s.is_active
                        ? "bg-rose-50 text-rose-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {s.is_active ? "ปิดใช้งาน" : "คืนสถานะ"}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 text-sm">
          <span className="text-slate-600">
            หน้า {visiblePage} / {pageCount}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={visiblePage <= 1 || busy}
              onClick={() => setPage(visiblePage - 1)}
              className="rounded-lg border px-3 py-2 disabled:opacity-40"
            >
              ก่อนหน้า
            </button>
            <button
              type="button"
              disabled={visiblePage >= pageCount || busy}
              onClick={() => setPage(visiblePage + 1)}
              className="rounded-lg border px-3 py-2 disabled:opacity-40"
            >
              ถัดไป
            </button>
          </div>
        </div>
      </section>

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="นำเข้า Excel"
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="mb-4 flex justify-between gap-2">
              <h2 className="text-xl font-bold">นำเข้านักเรียนจาก Excel</h2>
              <button
                type="button"
                disabled={importBusy || exporting}
                onClick={() => setImportOpen(false)}
                aria-label="ปิด"
                className="rounded-lg px-3 text-xl"
              >
                ×
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => downloadExcel(true)}
                className="rounded-xl border border-emerald-700 px-4 py-2 text-sm font-bold text-emerald-700"
              >
                ดาวน์โหลดแบบฟอร์ม
              </button>
              <button
                type="button"
                disabled={!canManage}
                onClick={() => fileRef.current?.click()}
                className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
              >
                เลือกไฟล์ .xlsx
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void readImport(file);
                }}
              />
            </div>
            {importError && (
              <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
                {importError}
              </p>
            )}
            {importRows.length > 0 && (
              <>
                <p className="my-3 text-sm font-semibold">
                  พร้อมนำเข้า {importRows.filter((r) => r.state === "ready").length} · ซ้ำเดิม{" "}
                  {importRows.filter((r) => r.state === "skip").length} · ต้องแก้ไข{" "}
                  {importRows.filter((r) => r.state === "invalid").length} · สำเร็จ{" "}
                  {importRows.filter((r) => r.state === "done").length} · ไม่สำเร็จ{" "}
                  {importRows.filter((r) => r.state === "failed").length}
                </p>
                <div className="max-h-72 overflow-auto rounded-xl border">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="sticky top-0 bg-slate-100">
                      <tr>
                        {["แถว", "รหัส", "ชื่อ–นามสกุล", "ชั้น/ห้อง", "ผลตรวจ"].map((h) => (
                          <th key={h} className="p-2">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {importRows.map((r) => (
                        <tr key={r.line} className="border-t">
                          <td className="p-2">{r.line}</td>
                          <td className="p-2">{r.student.student_id_card}</td>
                          <td className="p-2">{r.student.full_name}</td>
                          <td className="p-2">
                            {r.student.grade_level}/{r.student.classroom}
                          </td>
                          <td
                            className={`p-2 ${
                              r.state === "invalid" || r.state === "failed"
                                ? "text-rose-700"
                                : r.state === "done" || r.state === "ready"
                                  ? "text-emerald-700"
                                  : "text-slate-500"
                            }`}
                          >
                            {r.issue}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {importBusy && (
              <div className="mt-4" role="status">
                กำลังประมวลผล {progress} รายการ
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={importBusy || exporting}
                onClick={() => setImportOpen(false)}
                className="rounded-xl border px-4 py-2 text-sm"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={
                  !canManage ||
                  !importRows.some((r) => r.state === "ready") ||
                  importRows.some((r) => r.state === "invalid")
                }
                onClick={confirmImport}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
              >
                ยืนยันเพิ่มนักเรียนใหม่
              </button>
            </div>
          </div>
        </div>
      )}

      {form && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editing ? "แก้ไขข้อมูลนักเรียน" : "เพิ่มนักเรียน"}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">
                  {editing ? "แก้ไขข้อมูลนักเรียน" : "เพิ่มนักเรียนรายบุคคล"}
                </h2>
                {activeReportId && !editing && (
                  <p className="mt-1 text-xs font-semibold text-blue-700">
                    📩 ดึงข้อมูลจากคำร้องแจ้งย้ายเข้า #{activeReportId} (จะปิดคำร้องให้อัตโนมัติเมื่อบันทึก)
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                disabled={saving}
                onClick={closeModal}
                className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100"
              >
                ×
              </button>
            </div>
            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
              >
                {error}
              </div>
            )}
            <form onSubmit={submitStudent} className="space-y-5">
              <FloatingField
                name="รหัสประจำตัวนักเรียน"
                value={form.student_id_card}
                onChange={(v) => updateField("student_id_card", v)}
                disabled={Boolean(editing)}
              />
              <FloatingField
                name="ชื่อ–นามสกุล"
                value={form.full_name}
                onChange={(v) => updateField("full_name", v)}
              />
              <div className="grid grid-cols-2 gap-4">
                <FloatingSelect
                  name="ระดับชั้น"
                  value={form.grade_level}
                  onChange={(v) => updateField("grade_level", v)}
                  options={gradeOptions.map((v) => ({ value: v, label: v }))}
                />
                <FloatingSelect
                  name="ห้อง"
                  value={form.classroom}
                  onChange={(v) => updateField("classroom", v)}
                  options={roomOptions}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FloatingField
                  name="เลขที่"
                  type="number"
                  value={form.no}
                  onChange={(v) => updateField("no", v)}
                />
                <FloatingSelect
                  name="เพศ (ไม่บังคับ)"
                  required={false}
                  value={form.gender}
                  onChange={(v) => updateField("gender", v)}
                  options={[
                    { value: "ชาย", label: "ชาย" },
                    { value: "หญิง", label: "หญิง" },
                    { value: "อื่น ๆ", label: "อื่น ๆ" },
                    { value: "ไม่ระบุ", label: "ไม่ระบุ" },
                  ]}
                />
              </div>
              {!editing && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">ชุมนุม (ไม่บังคับ)</p>
                  {clubItems === null ? (
                    <button
                      type="button"
                      disabled={clubBusy || saving}
                      onClick={() => void loadClubs()}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      {clubBusy ? "กำลังโหลด..." : "เลือกชุมนุมจากทะเบียน (แสดงครบทุกชุมนุม) ▾"}
                    </button>
                  ) : (
                    <ClubChoicePicker
                      items={clubItems}
                      value={club}
                      onChange={setClub}
                      disabled={saving}
                      studentGrade={form.grade_level}
                      allowFullForAdmin
                    />
                  )}
                  <p className="text-xs text-slate-500">
                    แอดมินสามารถลงทะเบียนให้ได้แม้ชุมนุมเต็มแล้ว (ยกเว้นระดับชั้นไม่ตรงเงื่อนไข)
                  </p>
                  {clubError && (
                    <p role="alert" className="text-xs text-red-700">
                      {clubError}
                    </p>
                  )}
                </div>
              )}
              {!editing && (
                <NewStudentUniformPicker
                  gradeLevel={form.grade_level}
                  value={newUniform}
                  onChange={setNewUniform}
                  disabled={saving}
                />
              )}
              {editing && (
                <StudentEditActivityPanel
                  studentMasterId={editing.id}
                  studentCode={editing.student_id_card}
                  gradeLevel={form.grade_level}
                  disabled={saving}
                  assignClub={club}
                  onAssignClubChange={setClub}
                  removeClub={removeClub}
                  onRemoveClubChange={setRemoveClub}
                  onUniformChange={setPendingUniform}
                />
              )}
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={!canManage}
                  className="rounded-xl bg-red-700 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {saving ? "กำลังบันทึก..." : editing ? "บันทึกการแก้ไข" : "เพิ่มนักเรียน"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentManagementPage() {
  const [tab, setTab] = useState<"master" | "accounts" | "reports">("master");
  const [pendingReports, setPendingReports] = useState(0);
  const [prefillReport, setPrefillReport] = useState<TransferReport | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const t = p.get("tab");
    if (t === "accounts" || t === "reports") setTab(t);
  }, []);

  // โหลดจำนวนคำร้องรอตรวจเพื่อแสดงป้ายแจ้งเตือนบนแท็บ
  useEffect(() => {
    let alive = true;
    const loadPendingBadge = async () => {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/admin/students/reports?status=pending", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }).catch(() => null);
      if (alive && res?.ok) {
        const body = await res.json().catch(() => ({}));
        setPendingReports(Number(body?.counts?.pending ?? 0));
      }
    };
    void loadPendingBadge();
    return () => {
      alive = false;
    };
  }, []);

  const switchTab = (next: "master" | "accounts" | "reports") => {
    setTab(next);
    const url = next === "master" ? "/admin/students" : `/admin/students?tab=${next}`;
    window.history.replaceState(null, "", url);
  };

  const handlePrefillNewStudent = (report: TransferReport) => {
    setPrefillReport(report);
    switchTab("master");
  };

  const handleClearPrefill = useCallback(() => {
    setPrefillReport(null);
  }, []);

  const handleReportResolved = useCallback(() => {
    setPendingReports((n) => Math.max(0, n - 1));
  }, []);

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <button
          type="button"
          onClick={() => switchTab("master")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
            tab === "master"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          🎓 ทะเบียนนักเรียนกลาง
        </button>
        <button
          type="button"
          onClick={() => switchTab("accounts")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
            tab === "accounts"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          🔐 บัญชีนักเรียน (Google)
        </button>
        <button
          type="button"
          onClick={() => switchTab("reports")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
            tab === "reports"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <span>📩 แจ้งย้ายเข้า–ออก</span>
          {pendingReports > 0 && (
            <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
              {pendingReports}
            </span>
          )}
        </button>
      </div>

      {tab === "master" ? (
        <StudentMasterTab
          prefillReport={prefillReport}
          onClearPrefill={handleClearPrefill}
          onReportResolved={handleReportResolved}
        />
      ) : tab === "accounts" ? (
        <StudentAccountsTab />
      ) : (
        <StudentTransferReportsTab
          onPrefillNewStudent={handlePrefillNewStudent}
          onPendingCountChange={setPendingReports}
        />
      )}
    </div>
  );
}
