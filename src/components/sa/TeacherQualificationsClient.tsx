// src/components/sa/TeacherQualificationsClient.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import TeacherCombobox, { type MasterTeacherChoice } from "@/app/admin/uniform/TeacherCombobox";
import TeacherQualificationsDashboard from "@/components/sa/TeacherQualificationsDashboard";
import QualificationMultiPicker from "@/components/sa/QualificationMultiPicker";
import {
  FloatingInput,
  FloatingSelect,
  FloatingTextarea,
} from "@/components/ui/FloatingField";
import { getQualificationOptions } from "@/lib/sa-teacher-qualification-options";
import {
  makeQualificationBatch,
  qualificationOptionStorageName,
  normalizeQualificationCode,
} from "@/lib/sa-qualification-batch";
import type { UniformAssignmentRef } from "@/lib/sa-qualification-dashboard";
import {
  UNIFORM_QUALIFICATION_ACTIVITIES,
  blankQualification,
  checkedQualificationPayload,
  draftFromRecord,
  hasDuplicateQualification,
  type QualificationRecord,
  type QualificationDraft,
} from "@/lib/sa-teacher-qualifications";

type Mode = "admin" | "teacher";
type AdminPanel = "overview" | "roster" | "manage";

const button =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50";
const primary =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-800 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-red-900 active:scale-[0.99] disabled:opacity-50";

const selectedColumns =
  "id,teacher_id,activity_type,qualification_name,qualification_level,issued_on,issued_by,certificate_no,notes,created_at,updated_at";

const ACTIVITY_BADGE_MAP: Record<string, string> = {
  ลูกเสือ: "bg-emerald-50 text-emerald-800 ring-emerald-200/80",
  เนตรนารี: "bg-blue-50 text-blue-800 ring-blue-200/80",
  ยุวกาชาด: "bg-orange-50 text-orange-800 ring-orange-200/80",
  ผู้บำเพ็ญประโยชน์: "bg-amber-50 text-amber-800 ring-amber-200/80",
  "อื่น ๆ": "bg-slate-100 text-slate-700 ring-slate-200/80",
};

function activityBadgeClass(activity: string) {
  return ACTIVITY_BADGE_MAP[activity] ?? "bg-red-50 text-red-800 ring-red-200/80";
}

function message(error: unknown) {
  if (error instanceof Error) return error.message;
  return "เกิดข้อผิดพลาด กรุณาตรวจสอบสิทธิ์และลองอีกครั้ง";
}

async function fetchAdminTeachers(
  token: string
): Promise<{ teachers: MasterTeacherChoice[]; assignments: UniformAssignmentRef[] }> {
  const response = await fetch("/api/admin/uniform?view=teachers", {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "บัญชีนี้ไม่มีสิทธิ์จัดการทะเบียนครู");
  if (!Array.isArray(result.teachers)) throw Error("โหลดทะเบียนครูกลางไม่สำเร็จ");
  return {
    teachers: result.teachers.map((t: MasterTeacherChoice) => ({
      id: String(t.id),
      full_name: String(t.full_name ?? ""),
      email: String(t.email ?? ""),
      department: String(t.department ?? ""),
    })),
    assignments: Array.isArray(result.rows)
      ? result.rows.map((row: UniformAssignmentRef) => ({
          master_teacher_id: row.master_teacher_id ?? null,
          activity_name: String(row.activity_name ?? ""),
          assignment_role: String(row.assignment_role ?? ""),
          is_active: row.is_active === true,
        }))
      : [],
  };
}

async function getQualificationRows(teacherId: string): Promise<QualificationRecord[]> {
  if (!/^[1-9]\d*$/.test(teacherId)) throw Error("รหัสครูไม่ถูกต้อง");
  const result: QualificationRecord[] = [];
  for (let start = 0; start < 5000; start += 200) {
    const { data, error } = await supabase
      .from("sa_teacher_qualifications_41a")
      .select(selectedColumns)
      .eq("teacher_id", Number(teacherId))
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + 199);
    if (error) throw Error(`อ่านทะเบียนวุฒิไม่สำเร็จ: ${error.message}`);
    const page = (data ?? []) as QualificationRecord[];
    result.push(...page);
    if (page.length < 200) return result;
  }
  throw Error("พบข้อมูลมากกว่า 5,000 รายการ กรุณาติดต่อผู้ดูแลระบบ");
}

async function getAllQualificationRows(): Promise<QualificationRecord[]> {
  const result: QualificationRecord[] = [];
  for (let start = 0; start < 10000; start += 500) {
    const { data, error } = await supabase
      .from("sa_teacher_qualifications_41a")
      .select(selectedColumns)
      .order("teacher_id", { ascending: true })
      .order("id", { ascending: true })
      .range(start, start + 499);
    if (error) throw Error(`ไม่สามารถโหลดข้อมูลวุฒิภาพรวม: ${error.message}`);
    const page = (data ?? []) as QualificationRecord[];
    result.push(...page);
    if (page.length < 500) return result;
  }
  throw Error("ทะเบียนมีมากกว่า 10,000 รายการ กรุณาปรับขนาดการดึงข้อมูลก่อนใช้งาน");
}

export default function TeacherQualificationsClient({ mode }: { mode: Mode }) {
  const adminPage = mode === "admin";
  const [adminPanel, setAdminPanel] = useState<AdminPanel>("overview");
  const [authEpoch, setAuthEpoch] = useState(0);
  const [initializing, setInitializing] = useState(true);
  const [authError, setAuthError] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [teachers, setTeachers] = useState<MasterTeacherChoice[]>([]);
  const [assignments, setAssignments] = useState<UniformAssignmentRef[]>([]);
  const [overviewRows, setOverviewRows] = useState<QualificationRecord[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState("");
  const [overviewRefreshing, setOverviewRefreshing] = useState(false);
  const overviewSeq = useRef(0);
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [teacherQuery, setTeacherQuery] = useState("");
  const [ownName, setOwnName] = useState("");
  const [rows, setRows] = useState<QualificationRecord[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [rowsError, setRowsError] = useState("");
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<QualificationDraft>(blankQualification);
  // SA-41A.10.2: multi-select is intentionally limited to new records.
  // Editing an existing imported record remains a single-record operation.
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [otherQualification, setOtherQualification] = useState("");
  const [specialCourses, setSpecialCourses] = useState<string[]>([]);
  const [filterActivity, setFilterActivity] = useState("");
  const [filterText, setFilterText] = useState("");
  const readSeq = useRef(0);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setAuthEpoch((n) => n + 1);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let live = true;
    readSeq.current++;
    setInitializing(true);
    setLoadingRows(false);
    setRowsError("");
    setAuthError("");
    setTeachers([]);
    setAssignments([]);
    setRows([]);
    setOverviewRows([]);
    setOverviewError("");
    setOverviewLoading(true);
    overviewSeq.current++;
    setSelectedTeacherId("");
    setTeacherQuery("");
    setIsAdmin(false);
    setAdminPanel("overview");
    setOwnName("");
    setFormOpen(false);
    setEditingId(null);

    async function establish() {
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();
        if (userError || !user) throw Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google ของโรงเรียน");
        if (!user.email_confirmed_at || !user.identities?.some((i) => i.provider === "google")) {
          throw Error("กรุณาใช้บัญชี Google Workspace ของโรงเรียนที่ยืนยันแล้ว");
        }
        const [adminResult, ownerResult] = await Promise.all([
          supabase.rpc("sa41a09_is_admin"),
          supabase.rpc("sa41a09_actor_teacher_id"),
        ]);
        if (adminResult.error || ownerResult.error) {
          throw Error("ไม่สามารถตรวจสอบสิทธิ์ทะเบียนวุฒิได้ โปรดตรวจสอบการติดตั้ง SA-41A.09.05");
        }
        const admin = adminResult.data === true;
        if (adminPage && !admin) throw Error("เฉพาะบัญชีแอดมินระบบกิจกรรมพัฒนาผู้เรียน");
        if (adminPage) {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (!session?.access_token) throw Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง");
          const staff = await fetchAdminTeachers(session.access_token);
          if (live) {
            setTeachers(staff.teachers);
            setAssignments(staff.assignments);
          }
        } else {
          const id = ownerResult.data == null ? "" : String(ownerResult.data);
          if (id && !/^[1-9]\d*$/.test(id)) throw Error("รหัสครูกลางไม่ถูกต้อง");
          if (id) {
            const { data: teacher, error } = await supabase
              .from("teachers")
              .select("id,full_name")
              .eq("id", Number(id))
              .maybeSingle();
            if (error || !teacher) throw Error("ไม่พบครูในทะเบียนกลาง กรุณาติดต่อแอดมิน");
            if (live) {
              setSelectedTeacherId(id);
              setOwnName(String(teacher.full_name ?? ""));
            }
          } else if (!admin) {
            throw Error("ยังไม่พบการเชื่อมอีเมลบัญชีนี้กับทะเบียนครูกลาง กรุณาติดต่อแอดมิน");
          }
        }
        if (live) setIsAdmin(admin);
      } catch (e) {
        if (live) setAuthError(message(e));
      } finally {
        if (live) setInitializing(false);
      }
    }
    void establish();
    return () => {
      live = false;
      readSeq.current++;
    };
  }, [adminPage, authEpoch]);

  const reloadOverview = useCallback(
    async (showRefreshing = false) => {
      if (!adminPage || !isAdmin) return;
      const seq = ++overviewSeq.current;
      if (showRefreshing) setOverviewRefreshing(true);
      else setOverviewLoading(true);
      setOverviewError("");
      try {
        const data = await getAllQualificationRows();
        if (seq === overviewSeq.current) setOverviewRows(data);
      } catch (e) {
        if (seq === overviewSeq.current) setOverviewError(message(e));
      } finally {
        if (seq === overviewSeq.current) {
          setOverviewLoading(false);
          setOverviewRefreshing(false);
        }
      }
    },
    [adminPage, isAdmin]
  );

  useEffect(() => {
    if (initializing || authError || !adminPage || !isAdmin) return;
    void reloadOverview();
    return () => {
      overviewSeq.current++;
    };
  }, [initializing, authError, adminPage, isAdmin, reloadOverview]);

  const reloadRows = useCallback(async (id: string) => {
    const seq = ++readSeq.current;
    setRows([]);
    setRowsError("");
    if (!id) {
      setLoadingRows(false);
      return;
    }
    setLoadingRows(true);
    try {
      const data = await getQualificationRows(id);
      if (seq === readSeq.current) setRows(data);
    } catch (e) {
      if (seq === readSeq.current) setRowsError(message(e));
    } finally {
      if (seq === readSeq.current) setLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    if (initializing || authError) return;
    void reloadRows(selectedTeacherId);
    return () => {
      readSeq.current++;
    };
  }, [initializing, authError, selectedTeacherId, reloadRows]);

  const selectedTeacher = teachers.find((t) => t.id === selectedTeacherId);
  const teacherName = adminPage ? selectedTeacher?.full_name ?? "" : ownName;

  const visibleRows = useMemo(() => {
    const query = filterText.toLocaleLowerCase().trim();
    return rows.filter(
      (row) =>
        (!filterActivity || row.activity_type === filterActivity) &&
        (!query ||
          [
            row.qualification_name,
            row.qualification_level,
            row.issued_by,
            row.certificate_no,
            row.notes,
          ]
            .join(" ")
            .toLocaleLowerCase()
            .includes(query))
    );
  }, [rows, filterActivity, filterText]);

  const hasRowFilter = Boolean(filterActivity || filterText.trim());

  function chooseTeacher(id: string) {
    if (busy) return;
    readSeq.current++;
    setRows([]);
    setRowsError("");
    setLoadingRows(!!id);
    setSelectedTeacherId(id);
    setTeacherQuery("");
    setFormOpen(false);
    setEditingId(null);
    setFilterActivity("");
    setFilterText("");
  }

  useEffect(() => {
    if (adminPage && adminPanel === "manage" && selectedTeacherId && !initializing) {
      document
        .getElementById("sa41-selected-teacher")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [adminPage, adminPanel, initializing, selectedTeacherId]);

  function createDraft() {
    setDraft(blankQualification());
    setSelectedCodes([]);
    setOtherQualification("");
    setSpecialCourses([]);
    setEditingId(null);
    setFormOpen(true);
  }

  function editDraft(row: QualificationRecord) {
    setEditingId(row.id);
    setDraft(draftFromRecord(row));
    setSelectedCodes([]);
    setOtherQualification("");
    setSpecialCourses([]);
    setFormOpen(true);
  }

  function change<K extends keyof QualificationDraft>(key: K, value: QualificationDraft[K]) {
    setDraft((old) => ({ ...old, [key]: value }));
  }

  async function save() {
    if (
      !selectedTeacherId ||
      busy ||
      initializing ||
      loadingRows ||
      rowsError ||
      (adminPage && !isAdmin)
    ) {
      return;
    }

    type Payload = ReturnType<typeof checkedQualificationPayload>;
    let payloads: Payload[] = [];
    let skippedDuplicateCount = 0;

    try {
      if (editingId) {
        // Keep the original edit workflow, including existing imported records.
        const payload = checkedQualificationPayload(draft);
        if (hasDuplicateQualification(rows, payload, editingId)) {
          throw Error("รายการวุฒินี้ซ้ำกับรายการที่มีอยู่แล้ว");
        }
        payloads = [payload];
      } else {
        const batch = makeQualificationBatch({
          draft,
          selectedCodes,
          otherQualification,
          specialCourses,
          existingRows: rows,
        });
        if (batch.noQualificationSelected) {
          await Swal.fire({
            icon: "info",
            title: "ยังไม่มีข้อมูลวุฒิ",
            text: "ตัวเลือก 'ไม่มีวุฒิ' ไม่ใช่รายการวุฒิ จึงไม่เพิ่มแถวในทะเบียนและไม่เพิ่มสถิติครูที่มีวุฒิ",
            confirmButtonText: "ตกลง",
            confirmButtonColor: "#991b1b",
          });
          return;
        }
        payloads = batch.payloads;
        skippedDuplicateCount = batch.skippedDuplicates;
        if (payloads.length === 0) {
          await Swal.fire({
            icon: "info",
            title: "ไม่มีรายการใหม่ให้บันทึก",
            text: skippedDuplicateCount
              ? `พบรายการวุฒิที่มีอยู่แล้ว ${skippedDuplicateCount} รายการ จึงข้ามเพื่อป้องกันข้อมูลซ้ำ`
              : "กรุณาเลือกวุฒิหรือหลักสูตรพิเศษอย่างน้อย 1 รายการ",
            confirmButtonText: "ตกลง",
            confirmButtonColor: "#991b1b",
          });
          return;
        }
      }
    } catch (e) {
      await Swal.fire({
        icon: "warning",
        title: "ข้อมูลไม่ครบถ้วน",
        text: message(e),
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
      return;
    }

    const confirmed = await Swal.fire({
      icon: "question",
      title: editingId ? "ยืนยันแก้ไขข้อมูลวุฒิ" : "ยืนยันบันทึกวุฒิครู",
      text: editingId
        ? `${teacherName || `รหัส ${selectedTeacherId}`} · ${payloads[0].qualification_name}`
        : `${teacherName || `รหัส ${selectedTeacherId}`} · เพิ่ม ${payloads.length} รายการ${
            skippedDuplicateCount ? ` (ข้ามซ้ำ ${skippedDuplicateCount})` : ""
          }`,
      showCancelButton: true,
      confirmButtonText: "ยืนยันบันทึก",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#991b1b",
    });
    if (!confirmed.isConfirmed) return;

    setBusy(true);
    try {
      const teacherId = Number(selectedTeacherId);
      if (editingId) {
        const { data, error } = await supabase
          .from("sa_teacher_qualifications_41a")
          .update(payloads[0])
          .eq("id", editingId)
          .eq("teacher_id", teacherId)
          .select("id");
        if (error) throw Error(error.message);
        if (data?.length !== 1) throw Error("ไม่พบรายการหรือไม่มีสิทธิ์แก้ไข กรุณารีเฟรชข้อมูล");
      } else {
        // Single PostgREST insert of all selected records: no partial success.
        // Duplicate guard above is only for UI; RLS remains the authority.
        const { data, error } = await supabase
          .from("sa_teacher_qualifications_41a")
          .insert(payloads.map((payload) => ({ teacher_id: teacherId, ...payload })))
          .select("id");
        if (error) throw Error(error.message);
        if (data?.length !== payloads.length) {
          throw Error("ไม่สามารถยืนยันจำนวนรายการที่บันทึกได้ กรุณารีเฟรชข้อมูลก่อนลองอีกครั้ง");
        }
      }
      setFormOpen(false);
      setEditingId(null);
      setSelectedCodes([]);
      setOtherQualification("");
      setSpecialCourses([]);
      await reloadRows(selectedTeacherId);
      if (adminPage) await reloadOverview(true);
      await Swal.fire({
        icon: "success",
        title: "บันทึกข้อมูลวุฒิสำเร็จ",
        text: editingId
          ? "อัปเดตข้อมูลวุฒิเรียบร้อย"
          : `เพิ่ม ${payloads.length} รายการ${
              skippedDuplicateCount ? ` · ข้ามรายการซ้ำ ${skippedDuplicateCount}` : ""
            }`,
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "บันทึกไม่สำเร็จ",
        text: message(e),
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: QualificationRecord) {
    if (busy || loadingRows || rowsError) return;
    const confirmed = await Swal.fire({
      icon: "warning",
      title: "ยืนยันลบข้อมูลวุฒิ?",
      text: `${row.qualification_name} · รายการนี้จะถูกลบถาวร แต่ไม่กระทบการมอบหมายกิจกรรม`,
      showCancelButton: true,
      confirmButtonText: "ลบรายการ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc2626",
    });
    if (!confirmed.isConfirmed) return;
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("sa_teacher_qualifications_41a")
        .delete()
        .eq("id", row.id)
        .eq("teacher_id", Number(selectedTeacherId))
        .select("id");
      if (error) throw Error(error.message);
      if (data?.length !== 1) throw Error("ไม่พบรายการหรือไม่มีสิทธิ์ลบ กรุณารีเฟรชข้อมูล");
      await reloadRows(selectedTeacherId);
      if (adminPage) await reloadOverview(true);
      await Swal.fire({
        icon: "success",
        title: "ลบข้อมูลวุฒิเรียบร้อย",
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "ลบไม่สำเร็จ",
        text: message(e),
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
    } finally {
      setBusy(false);
    }
  }

  const locked = busy || loadingRows || initializing;

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-10 text-slate-800">
      {/* Header Banner - โทนสีแดงเลือดหมูโรงเรียน */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-red-950 via-red-800 to-red-700 p-6 text-white shadow-md sm:p-7">
        <div className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-amber-300/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-white/10 blur-3xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold tracking-wider text-amber-100 ring-1 ring-white/20">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
              งานกิจกรรมพัฒนาผู้เรียน · SA-41A.09.12
            </span>
            <h1 className="mt-3 text-xl font-extrabold tracking-tight sm:text-2xl">
              ทะเบียนวุฒิครูผู้กำกับกิจกรรมในเครื่องแบบ
            </h1>
            <p className="mt-1 text-sm text-red-100/90">
              {adminPage
                ? "สารสนเทศวุฒิครูจากฐานข้อมูลกลาง · ติดตามความครอบคลุมและจัดการข้อมูลรายบุคคล"
                : "บัญชีครู · ตรวจสอบ บันทึก และปรับปรุงข้อมูลวุฒิผู้กำกับของตนเอง"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link
              href={adminPage ? "/admin/uniform" : "/teacher/uniform"}
              className="rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/25"
            >
              ← กลับระบบเครื่องแบบ
            </Link>
            {!adminPage && isAdmin && (
              <Link
                href="/admin/uniform/qualifications"
                className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-red-950 transition hover:bg-amber-300"
              >
                สลับไปโหมดแอดมิน
              </Link>
            )}
          </div>
        </div>

        {/* Admin Segmented Navigation */}
        {adminPage && (
          <nav
            aria-label="เมนูทะเบียนวุฒิครูผู้กำกับ"
            className="relative mt-5 inline-flex flex-wrap gap-1.5 rounded-2xl bg-black/20 p-1.5 ring-1 ring-white/15"
          >
            {(
              [
                ["overview", "ภาพรวมข้อมูล"],
                ["roster", "สถานะวุฒิครู"],
                ["manage", "จัดการวุฒิรายบุคคล"],
              ] as const
            ).map(([key, label]) => {
              const active = adminPanel === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setAdminPanel(key)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    active
                      ? "bg-white text-red-900 shadow-sm"
                      : "text-red-100 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Initializing */}
      {initializing && (
        <div
          role="status"
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs"
        >
          <div className="flex items-center gap-3">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-red-200 border-t-red-800" />
            <p className="text-sm font-medium text-slate-600">กำลังตรวจสอบบัญชีและสิทธิ์การใช้งาน...</p>
          </div>
        </div>
      )}

      {/* Auth Error */}
      {authError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/90 p-5 text-sm text-red-900 shadow-2xs"
        >
          <p className="font-bold">ไม่สามารถเปิดทะเบียนวุฒิได้</p>
          <p className="mt-1 text-red-800">{authError}</p>
          <Link
            href="/login"
            className="mt-3 inline-flex items-center rounded-xl bg-red-800 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-900"
          >
            ไปหน้าเข้าสู่ระบบ →
          </Link>
        </div>
      )}

      {/* Main Content */}
      {!initializing && !authError && (
        <>
          {adminPage && adminPanel !== "manage" && (
            <TeacherQualificationsDashboard
              view={adminPanel}
              teachers={teachers}
              qualifications={overviewRows}
              assignments={assignments}
              loading={overviewLoading}
              error={overviewError}
              refreshing={overviewRefreshing}
              onRefresh={() => void reloadOverview(true)}
              onJumpToRoster={() => setAdminPanel("roster")}
              onViewTeacher={(id) => {
                setAdminPanel("manage");
                chooseTeacher(id);
              }}
            />
          )}

          {/* Teacher Selection / Profile */}
          {adminPage ? (
            adminPanel === "manage" && (
              <section
                id="sa41-teacher-selection"
                className="scroll-mt-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-red-700">
                      ค้นหาและเลือกบุคลากร
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                      จัดการวุฒิครูรายบุคคล
                    </h2>
                  </div>
                  <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-800">
                    ทะเบียนกลาง {teachers.length.toLocaleString("th-TH")} คน
                  </span>
                </div>
                <div className="mt-4">
                  <TeacherCombobox
                    teachers={teachers}
                    selectedId={selectedTeacherId}
                    query={teacherQuery}
                    onQueryChange={setTeacherQuery}
                    onSelect={chooseTeacher}
                    allowClear={false}
                    disabled={busy}
                  />
                </div>
                <p className="mt-2.5 text-xs text-slate-500">
                  ค้นหาด้วยชื่อ นามสกุล รหัส หรืออีเมล · ครูที่ยังไม่มีบัญชีเข้าสู่ระบบ แอดมินสามารถบันทึกข้อมูลแทนได้
                </p>
              </section>
            )
          ) : (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-lg font-bold text-red-800 ring-1 ring-red-100">
                    {(ownName || "ค").charAt(0)}
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">ครูเจ้าของบัญชี</p>
                    <p className="text-base font-bold text-slate-900">
                      {ownName || (isAdmin ? "บัญชีผู้ดูแลระบบ" : "ไม่พบข้อมูลครู")}
                    </p>
                    {selectedTeacherId && (
                      <p className="text-xs text-slate-500">
                        รหัสทะเบียนครูกลาง:{" "}
                        <span className="font-mono font-semibold text-slate-700">
                          {selectedTeacherId}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
                {!selectedTeacherId && (
                  <p className="rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 ring-1 ring-amber-200/70">
                    {isAdmin
                      ? "บัญชีผู้ดูแลระบบไม่ใช่ครูผู้กำกับ โปรดใช้หน้าจัดการแอดมิน"
                      : "ยังไม่เชื่อมครูกลาง กรุณาติดต่อแอดมิน"}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Individual Qualifications */}
          {!!selectedTeacherId && (!adminPage || adminPanel === "manage") && (
            <section
              id="sa41-selected-teacher"
              className="scroll-mt-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">
                      {teacherName || `ครูรหัส ${selectedTeacherId}`}
                    </h2>
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-800">
                      {loadingRows ? "..." : `${rows.length} วุฒิ`}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    รองรับการบันทึกหลายวุฒิต่อบุคคล · ข้อมูลไม่กระทบการจัดกลุ่ม/กอง/หมู่ของนักเรียน
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button}
                    disabled={locked}
                    onClick={() => void reloadRows(selectedTeacherId)}
                  >
                    ↻ รีเฟรช
                  </button>
                  <button
                    type="button"
                    className={primary}
                    disabled={locked || !!rowsError || !!teacherQuery}
                    onClick={createDraft}
                  >
                    + เพิ่มวุฒิใหม่
                  </button>
                </div>
              </div>

              {rowsError && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                >
                  {rowsError}
                </p>
              )}

              {/* Filter Bar */}
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[220px] flex-1">
                    <FloatingInput
                      label="ค้นหาชื่อวุฒิ ระดับ หน่วยงาน หรือเลขที่ใบรับรอง"
                      value={filterText}
                      onChange={(e) => setFilterText(e.target.value)}
                      className={filterText ? "pr-9" : ""}
                    />
                    {filterText && (
                      <button
                        type="button"
                        aria-label="ล้างคำค้นหา"
                        onClick={() => setFilterText("")}
                        className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {hasRowFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterActivity("");
                        setFilterText("");
                      }}
                      className="rounded-xl px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50"
                    >
                      ล้างตัวกรอง
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterActivity("")}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      filterActivity === ""
                        ? "bg-red-800 text-white shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    ทุกประเภท ({rows.length})
                  </button>
                  {UNIFORM_QUALIFICATION_ACTIVITIES.map((activity) => {
                    const count = rows.filter((r) => r.activity_type === activity).length;
                    const active = filterActivity === activity;
                    return (
                      <button
                        key={activity}
                        type="button"
                        onClick={() => setFilterActivity(active ? "" : activity)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          active
                            ? "bg-red-800 text-white shadow-2xs"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                        }`}
                      >
                        {activity} {count > 0 ? `(${count})` : ""}
                      </button>
                    );
                  })}
                </div>
              </div>

              {loadingRows && (
                <div role="status" className="mt-5 space-y-3">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-2xl border border-slate-100 bg-slate-50"
                    />
                  ))}
                </div>
              )}

              {!loadingRows && !rowsError && (
                <div className="mt-5 space-y-3">
                  {visibleRows.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-10 text-center">
                      <p className="text-sm font-semibold text-slate-700">
                        {rows.length
                          ? "ไม่พบรายการวุฒิตามเงื่อนไขที่ค้นหา"
                          : "ยังไม่มีข้อมูลวุฒิของครูท่านนี้"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {rows.length
                          ? "ลองเปลี่ยนคำค้นหาหรือกดล้างตัวกรองเพื่อดูรายการทั้งหมด"
                          : "เริ่มต้นบันทึกข้อมูลวุฒิผู้กำกับได้โดยกดปุ่มด้านล่าง"}
                      </p>
                      {!rows.length && (
                        <button
                          type="button"
                          onClick={createDraft}
                          disabled={locked || !!teacherQuery}
                          className={`${primary} mt-4`}
                        >
                          + เพิ่มวุฒิรายการแรก
                        </button>
                      )}
                    </div>
                  ) : (
                    visibleRows.map((row) => (
                      <article
                        key={row.id}
                        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:border-red-200 hover:bg-red-50/10 sm:p-5"
                      >
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start sm:gap-4">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${activityBadgeClass(
                                  row.activity_type
                                )}`}
                              >
                                {row.activity_type}
                              </span>
                              {row.qualification_level && (
                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                                  ระดับ: {row.qualification_level}
                                </span>
                              )}
                            </div>

                            <h3 className="text-base font-bold text-slate-900">
                              {row.qualification_name}
                            </h3>

                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                              <span>
                                วันที่ได้รับ:{" "}
                                <strong className="font-medium text-slate-700">
                                  {row.issued_on
                                    ? new Date(`${row.issued_on}T00:00:00Z`).toLocaleDateString(
                                        "th-TH",
                                        {
                                          timeZone: "UTC",
                                          day: "numeric",
                                          month: "short",
                                          year: "numeric",
                                        }
                                      )
                                    : "ไม่ระบุ"}
                                </strong>
                              </span>
                              {row.issued_by && (
                                <span>
                                  หน่วยงาน:{" "}
                                  <strong className="font-medium text-slate-700">
                                    {row.issued_by}
                                  </strong>
                                </span>
                              )}
                              {row.certificate_no && (
                                <span>
                                  เลขที่วุฒิ:{" "}
                                  <strong className="font-mono font-medium text-slate-700">
                                    {row.certificate_no}
                                  </strong>
                                </span>
                              )}
                            </div>

                            {row.notes && (
                              <p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                                หมายเหตุ: {row.notes}
                              </p>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                            <button
                              type="button"
                              className={button}
                              disabled={locked}
                              onClick={() => editDraft(row)}
                            >
                              แก้ไข
                            </button>
                            <button
                              type="button"
                              className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-white px-3.5 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                              disabled={locked}
                              onClick={() => void remove(row)}
                            >
                              ลบ
                            </button>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Modal Form (มาตรฐานป้ายลอย FloatingField) */}
      {formOpen && !!selectedTeacherId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-xs sm:p-5">
          <section
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? "แก้ไขวุฒิครู" : "เพิ่มวุฒิครู"}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-200"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? "แก้ไขข้อมูลวุฒิครู" : "เพิ่มข้อมูลวุฒิครูใหม่"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {teacherName || `ครูรหัส ${selectedTeacherId}`}
                </p>
              </div>
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
                disabled={busy}
                onClick={() => setFormOpen(false)}
                aria-label="ปิดแบบฟอร์ม"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="grid gap-4 pt-1 sm:grid-cols-2">
                <FloatingSelect
                  label="ประเภทกิจกรรม"
                  required
                  value={draft.activity_type}
                  disabled={busy}
                  onChange={(e) => {
                    const nextActivity = e.target.value;
                    change("activity_type", nextActivity);
                    setSelectedCodes([]);
                    setOtherQualification("");
                    setSpecialCourses([]);
                    if (editingId) {
                      // Never carry qualifications across activity categories silently.
                      setDraft((old) => ({
                        ...old,
                        activity_type: nextActivity,
                        qualification_name: "",
                        qualification_level: "",
                      }));
                    }
                  }}
                >
                  <option value=""></option>
                  {UNIFORM_QUALIFICATION_ACTIVITIES.map((activity) => (
                    <option key={activity} value={activity}>
                      {activity}
                    </option>
                  ))}
                </FloatingSelect>

                {editingId ? (
                  <>
                    <FloatingSelect
                      label="ระดับ / ชั้นวุฒิ (แก้ไขรายการเดิม)"
                      disabled={busy || !draft.activity_type}
                      value={
                        getQualificationOptions(draft.activity_type).find(
                          (o) =>
                            o.kind !== "none" &&
                            o.kind !== "other" &&
                            (normalizeQualificationCode(o.code) ===
                              normalizeQualificationCode(draft.qualification_level || "") ||
                              normalizeQualificationCode(qualificationOptionStorageName(o)) ===
                                normalizeQualificationCode(draft.qualification_name))
                        )?.code || "CUSTOM"
                      }
                      onChange={(e) => {
                        const choice = getQualificationOptions(draft.activity_type).find(
                          (option) => option.code === e.target.value
                        );
                        if (choice && choice.kind !== "none" && choice.kind !== "other") {
                          setDraft((old) => ({
                            ...old,
                            qualification_name: qualificationOptionStorageName(choice),
                            qualification_level: choice.code,
                          }));
                        }
                      }}
                    >
                      <option value="CUSTOM">ข้อมูลเดิม / วุฒิอื่น (ระบุชื่อเอง)</option>
                      {getQualificationOptions(draft.activity_type)
                        .filter((o) => o.kind !== "none" && o.kind !== "other")
                        .map((o) => (
                          <option key={o.code} value={o.code}>
                            {o.label}
                          </option>
                        ))}
                    </FloatingSelect>

                    <FloatingInput
                      label="ชื่อวุฒิ (ตามเอกสารรับรอง)"
                      required
                      maxLength={300}
                      disabled={busy}
                      value={draft.qualification_name}
                      onChange={(e) => change("qualification_name", e.target.value)}
                      containerClassName="sm:col-span-2"
                    />
                  </>
                ) : (
                  <div className="sm:col-span-2">
                    <QualificationMultiPicker
                      activity={draft.activity_type}
                      selectedCodes={selectedCodes}
                      onSelectedCodesChange={setSelectedCodes}
                      otherQualification={otherQualification}
                      onOtherQualificationChange={setOtherQualification}
                      specialCourses={specialCourses}
                      onSpecialCoursesChange={setSpecialCourses}
                      disabled={busy}
                    />
                  </div>
                )}

                <FloatingInput
                  label="วันที่ได้รับวุฒิ"
                  type="date"
                  disabled={busy}
                  value={draft.issued_on}
                  onChange={(e) => change("issued_on", e.target.value)}
                />

                <FloatingInput
                  label="เลขที่วุฒิ / ใบรับรอง (ถ้ามี)"
                  maxLength={100}
                  disabled={busy}
                  value={draft.certificate_no}
                  onChange={(e) => change("certificate_no", e.target.value)}
                />

                <FloatingInput
                  label="หน่วยงานที่ออกวุฒิ (ตามเอกสาร)"
                  maxLength={250}
                  disabled={busy}
                  value={draft.issued_by}
                  onChange={(e) => change("issued_by", e.target.value)}
                  containerClassName="sm:col-span-2"
                />

                <FloatingTextarea
                  label="หมายเหตุ / รายละเอียดเพิ่มเติม (ถ้ามี)"
                  rows={3}
                  maxLength={2000}
                  disabled={busy}
                  value={draft.notes}
                  onChange={(e) => change("notes", e.target.value)}
                  containerClassName="sm:col-span-2"
                />
              </div>

              <p className="rounded-xl bg-red-50/70 px-3.5 py-2.5 text-xs text-red-900/80">
                เลือกหลายวุฒิได้ในครั้งเดียว โดยระบบบันทึกแยกเป็นรายวุฒิ หากแต่ละวุฒิมีวันที่หรือเลขใบรับรองต่างกันให้บันทึกแยกรอบ · ไม่เปลี่ยนการมอบหมายหรือผลการเรียนของนักเรียน
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => setFormOpen(false)}
              >
                ยกเลิก
              </button>
              <button
                type="button"
                className={primary}
                disabled={
                  busy ||
                  !draft.activity_type ||
                  (editingId
                    ? draft.qualification_name.trim().length < 2
                    : selectedCodes.length === 0 && specialCourses.length === 0)
                }
                onClick={() => void save()}
              >
                {busy ? "กำลังบันทึก..." : "บันทึกข้อมูลวุฒิ"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
