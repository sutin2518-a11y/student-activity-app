// src/app/teacher/my-class/page.tsx
"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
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

type HomeroomReport = {
  id: number;
  report_type: "transfer_in" | "transfer_out" | "room_transfer";
  grade_level: string;
  classroom: string;
  target_grade_level: string | null;
  target_classroom: string | null;
  target_student_no: number | null;
  student_id_card: string | null;
  student_name: string;
  student_no: number | null;
  gender: string | null;
  reason: string;
  status: "pending" | "resolved" | "rejected";
  reported_by_email: string;
  admin_note: string | null;
  created_at: string;
};

type ReorderItem = {
  student_card: string;
  name: string;
  oldNo: number | null;
};

type FilterKey = "all" | "no_club" | "no_uniform" | "vol_incomplete" | "attention";

const ROOM_NUMBERS = Array.from({ length: 20 }, (_, i) => String(i + 1));
const THAI_PREFIXES = ["เด็กชาย", "เด็กหญิง", "นาย", "นางสาว"] as const;

function swapPrefix(fullName: string, nextPrefix: string): string {
  const trimmed = fullName.trim();
  const stripped = trimmed.replace(/^(?:เด็กชาย|เด็กหญิง|นางสาว|ด\.ช\.|ด\.ญ\.|น\.ส\.|นาย)\s*/, "");
  return `${nextPrefix}${stripped}`;
}

function fmtHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0 && m === 0) return "0 ชม.";
  return m > 0 ? `${h} ชม. ${m} น.` : `${h} ชม.`;
}

function formatGradeLabel(grade: string) {
  const g = String(grade ?? "").trim();
  return g.startsWith("ม.") ? g : `ม.${g}`;
}

function getVolTargetHours(grade: string, semester: 1 | 2 | null): number {
  const g = Number(String(grade).replace(/\D/g, ""));
  const isLower = g >= 1 && g <= 3;
  if (isLower) {
    if (semester === 1) return 7;
    if (semester === 2) return 8;
    return 15;
  }
  return semester === 1 || semester === 2 ? 10 : 20;
}

/** รวมชั่วโมงกิจกรรมเพื่อสังคมฯ + จิตอาสา นศท. */
function getTotalVolMinutes(s: StudentProgress): number {
  return (s.volunteer.approvedMinutes ?? 0) + (s.rotc?.volunteerMinutes ?? 0);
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

function csvCell(val: unknown) {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export default function MyClassPage() {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;

  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [result, setResult] = useState<ProgressResult | null>(null);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [activeStudent, setActiveStudent] = useState<StudentProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const request = useRef(0);

  // รายการคำร้องของห้องนี้ + คำขอย้ายห้องที่ส่งเข้ามาหาห้องนี้
  const [reports, setReports] = useState<HomeroomReport[]>([]);
  const [incomingTransfers, setIncomingTransfers] = useState<HomeroomReport[]>([]);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState("");

  // ป๊อปอัป 1: แจ้งนักเรียนย้ายเข้าใหม่ (ส่งแอดมิน)
  const [transferInOpen, setTransferInOpen] = useState(false);
  const [inCode, setInCode] = useState("");
  const [inName, setInName] = useState("");
  const [inNo, setInNo] = useState("");
  const [inGender, setInGender] = useState("");
  const [inReason, setInReason] = useState("");

  // ป๊อปอัป 2: แจ้งนักเรียนย้ายออก/ลาออก (ส่งแอดมิน)
  const [transferOutTarget, setTransferOutTarget] = useState<StudentProgress | null>(null);
  const [outCategory, setOutCategory] = useState("ย้ายไปโรงเรียนอื่น");
  const [outDetail, setOutDetail] = useState("");

  // ป๊อปอัป 3: ย้ายห้องเรียนภายในระดับชั้น (ครูต้นทาง -> ครูปลายทาง)
  const [roomTransferTarget, setRoomTransferTarget] = useState<StudentProgress | null>(null);
  const [targetRoomNo, setTargetRoomNo] = useState("");
  const [roomTransferReason, setRoomTransferReason] = useState("ย้ายห้องเรียนภายในระดับชั้น");

  // ป๊อปอัป 4: ครูห้องปลายทางกดรับนักเรียนเข้าห้อง (กรอกเลขที่ใหม่)
  const [acceptTarget, setAcceptTarget] = useState<HomeroomReport | null>(null);
  const [acceptNewNo, setAcceptNewNo] = useState("");

  // ป๊อปอัป 5: แก้ไขเลขที่ และคำนำหน้า/ชื่อ–สกุล
  const [editBasicTarget, setEditBasicTarget] = useState<StudentProgress | null>(null);
  const [editNo, setEditNo] = useState("");
  const [editName, setEditName] = useState("");

  // ป๊อปอัป 6: เรียงเลขที่ใหม่อัตโนมัติทั้งห้อง (1 -> N)
  const [reorderOpen, setReorderOpen] = useState(false);
  const [reorderList, setReorderList] = useState<ReorderItem[]>([]);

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
            : "",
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

  // โหลดรายการคำร้องของห้องที่เลือก + คำขอย้ายห้องขาเข้า
  const loadReports = useCallback(async (targetRoom: RoomProgress | undefined) => {
    if (!targetRoom) {
      setReports([]);
      setIncomingTransfers([]);
      return;
    }
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;

      const qs = new URLSearchParams({
        grade: formatGradeLabel(targetRoom.grade),
        room: String(targetRoom.room).trim(),
      });
      const res = await fetch(`/api/teacher/my-classroom/reports?${qs.toString()}`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setReports([]);
        setIncomingTransfers([]);
        return;
      }
      const body = await res.json().catch(() => ({}));
      setReports(Array.isArray(body?.reports) ? (body.reports as HomeroomReport[]) : []);
      setIncomingTransfers(
        Array.isArray(body?.incomingTransfers)
          ? (body.incomingTransfers as HomeroomReport[])
          : [],
      );
    } catch {
      setReports([]);
      setIncomingTransfers([]);
    }
  }, []);

  useEffect(() => {
    void loadReports(room);
  }, [room, loadReports]);

  const pendingStatusByCode = useMemo(() => {
    const map = new Map<string, "transfer_out" | "room_transfer">();
    for (const r of reports) {
      if (r.status !== "pending" || !r.student_id_card) continue;
      if (r.report_type === "transfer_out" || r.report_type === "room_transfer") {
        map.set(String(r.student_id_card).trim(), r.report_type);
      }
    }
    return map;
  }, [reports]);

  const allStudents = room?.students ?? [];
  const nextSuggestedNo = useMemo(() => {
    const maxNo = allStudents.reduce((m, s) => (s.no && s.no > m ? s.no : m), 0);
    return Math.min(100, maxNo + 1);
  }, [allStudents]);

  const volTargetHours = room ? getVolTargetHours(room.grade, result?.semester ?? null) : 10;
  const volTargetMinutes = volTargetHours * 60;
  const q = search.trim().toLowerCase();

  const isMissingUniform = (s: StudentProgress) => Boolean(room?.withUniform && !s.uniform?.name);
  const isAttention = (s: StudentProgress) =>
    !s.club.name ||
    isMissingUniform(s) ||
    getTotalVolMinutes(s) < volTargetMinutes ||
    s.club.evaluation === "FAIL" ||
    s.volunteer.evaluation === "FAIL" ||
    s.uniform?.evaluation === "FAIL";

  const filteredStudents = allStudents.filter((s) => {
    const matchSearch =
      !q ||
      String(s.student_card).includes(q) ||
      String(s.name).toLowerCase().includes(q) ||
      String(s.no ?? "") === q ||
      (s.club.name ?? "").toLowerCase().includes(q);
    if (!matchSearch) return false;

    if (filter === "no_club") return !s.club.name;
    if (filter === "no_uniform") return isMissingUniform(s);
    if (filter === "vol_incomplete") return getTotalVolMinutes(s) < volTargetMinutes;
    if (filter === "attention") return isAttention(s);
    return true;
  });

  // สถิติสรุปห้อง
  const clubJoinedCount = allStudents.filter((s) => Boolean(s.club.name)).length;
  const volPassHoursCount = allStudents.filter(
    (s) => getTotalVolMinutes(s) >= volTargetMinutes,
  ).length;
  const rotcCount = allStudents.filter((s) => Boolean(s.rotc)).length;
  const uniformJoinedCount = allStudents.filter((s) => Boolean(s.uniform?.name)).length;
  const missingUniformCount = allStudents.filter((s) => isMissingUniform(s)).length;
  const attentionCount = allStudents.filter((s) => isAttention(s)).length;

  // เปิดหน้าต่างเรียงเลขที่ใหม่ทั้งห้อง (เรียงตามเลขที่ปัจจุบัน -> รหัสนักเรียน)
  const openReorderModal = () => {
    if (!room || allStudents.length === 0) return;
    setReportError("");
    const sorted = [...allStudents]
      .sort((a, b) => {
        const na = a.no ?? 999;
        const nb = b.no ?? 999;
        if (na !== nb) return na - nb;
        return String(a.student_card).localeCompare(String(b.student_card), "en", { numeric: true });
      })
      .map((s) => ({
        student_card: s.student_card,
        name: s.name,
        oldNo: s.no,
      }));
    setReorderList(sorted);
    setReorderOpen(true);
  };

  const moveReorderItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= reorderList.length) return;
    setReorderList((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, picked);
      return copy;
    });
  };

  const reorderChangedCount = useMemo(
    () => reorderList.filter((item, idx) => item.oldNo !== idx + 1).length,
    [reorderList],
  );

  // บันทึกการเรียงเลขที่ใหม่ทั้งห้อง
  const handleConfirmReorder = async () => {
    if (!room || reorderList.length === 0 || reportBusy) return;
    setReportBusy(true);
    setReportError("");
    setNotice("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/teacher/my-classroom/reports", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reorder_room_numbers",
          grade_level: formatGradeLabel(room.grade),
          classroom: String(room.room).trim(),
          items: reorderList.map((item, idx) => ({
            student_id_card: item.student_card,
            no: idx + 1,
          })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "จัดเรียงเลขที่ใหม่ไม่สำเร็จ");

      const updatedCount = Number(body?.updatedCount ?? 0);
      setReorderOpen(false);
      setNotice(
        updatedCount > 0
          ? `จัดเรียงเลขที่ใหม่ห้อง ม.${room.grade}/${room.room} เรียบร้อยแล้ว (อัปเดต ${updatedCount} คน)`
          : `เลขที่ห้อง ม.${room.grade}/${room.room} เรียงต่อเนื่อง 1–${reorderList.length} อยู่แล้ว`,
      );
      await load();
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "จัดเรียงเลขที่ใหม่ไม่สำเร็จ");
    } finally {
      setReportBusy(false);
    }
  };

  // คัดลอกรายชื่อเด็กตกหล่นสำหรับส่งในกลุ่มไลน์
  const copyAttentionList = async () => {
    if (!room || !result) return;
    const targets = allStudents.filter((s) => isAttention(s));
    if (targets.length === 0) return;

    const lines = [
      `📌 แจ้งติดตามกิจกรรมพัฒนาผู้เรียน ม.${room.grade}/${room.room} (ปีการศึกษา ${result.academicYear}${result.semester ? ` ภาคเรียนที่ ${result.semester}` : ""})`,
      ...targets.map((s) => {
        const issues: string[] = [];
        if (!s.club.name) issues.push("ยังไม่มีชุมนุม");
        if (isMissingUniform(s)) issues.push("ยังไม่มีสังกัดเครื่องแบบ");
        const totalMins = getTotalVolMinutes(s);
        if (totalMins < volTargetMinutes) {
          issues.push(`เพื่อสังคมฯ ${fmtHours(totalMins)}/${volTargetHours} ชม.`);
        }
        if (s.club.evaluation === "FAIL") issues.push("ชุมนุม มผ.");
        if (s.uniform?.evaluation === "FAIL") issues.push("เครื่องแบบ มผ.");
        if (s.volunteer.evaluation === "FAIL") issues.push("เพื่อสังคมฯ มผ.");
        return `เลขที่ ${s.no ?? "-"} ${s.name} — ${issues.join(", ")}`;
      }),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // บันทึกการแก้ไขเลขที่และคำนำหน้า/ชื่อ–สกุลรายคน
  const handleSaveBasicEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBasicTarget || reportBusy) return;
    setReportBusy(true);
    setReportError("");
    setNotice("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/teacher/my-classroom/reports", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_student_basic",
          student_id_card: editBasicTarget.student_card,
          no: Number(editNo),
          full_name: editName.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "บันทึกข้อมูลไม่สำเร็จ");

      setEditBasicTarget(null);
      setNotice(`อัปเดตเลขที่และชื่อของ ${editName.trim()} เรียบร้อยแล้ว`);
      await load();
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ");
    } finally {
      setReportBusy(false);
    }
  };

  // ส่งคำร้องแจ้งนักเรียนย้ายเข้าใหม่ (ส่งแอดมิน)
  const handleSubmitTransferIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || reportBusy) return;
    setReportBusy(true);
    setReportError("");
    setNotice("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/teacher/my-classroom/reports", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          report_type: "transfer_in",
          grade_level: formatGradeLabel(room.grade),
          classroom: String(room.room).trim(),
          student_id_card: inCode.trim() || null,
          student_name: inName.trim(),
          student_no: inNo ? Number(inNo) : null,
          gender: inGender || null,
          reason: inReason.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ส่งคำร้องไม่สำเร็จ");

      setTransferInOpen(false);
      setInCode("");
      setInName("");
      setInNo("");
      setInGender("");
      setInReason("");
      setNotice("ส่งแจ้งนักเรียนย้ายเข้าใหม่ไปยังแอดมินเรียบร้อยแล้ว");
      await loadReports(room);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "ส่งคำร้องไม่สำเร็จ");
    } finally {
      setReportBusy(false);
    }
  };

  // ส่งคำร้องแจ้งนักเรียนย้ายออก/ลาออก (ส่งแอดมิน)
  const handleSubmitTransferOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !transferOutTarget || reportBusy) return;
    setReportBusy(true);
    setReportError("");
    setNotice("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");

      const fullReason = outDetail.trim()
        ? `${outCategory} (${outDetail.trim()})`
        : outCategory;

      const res = await fetch("/api/teacher/my-classroom/reports", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          report_type: "transfer_out",
          grade_level: formatGradeLabel(room.grade),
          classroom: String(room.room).trim(),
          student_id_card: transferOutTarget.student_card,
          student_name: transferOutTarget.name,
          student_no: transferOutTarget.no,
          reason: fullReason,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ส่งคำร้องไม่สำเร็จ");

      const targetName = transferOutTarget.name;
      setTransferOutTarget(null);
      setOutDetail("");
      setNotice(`ส่งแจ้งย้ายออกของ ${targetName} ไปยังแอดมินเรียบร้อยแล้ว`);
      await loadReports(room);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "ส่งคำร้องไม่สำเร็จ");
    } finally {
      setReportBusy(false);
    }
  };

  // ครูต้นทางส่งคำขอย้ายห้องไปยังครูห้องปลายทาง
  const handleSubmitRoomTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !roomTransferTarget || reportBusy) return;
    setReportBusy(true);
    setReportError("");
    setNotice("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");

      const gradeLabel = formatGradeLabel(room.grade);
      const res = await fetch("/api/teacher/my-classroom/reports", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          report_type: "room_transfer",
          grade_level: gradeLabel,
          classroom: String(room.room).trim(),
          target_grade_level: gradeLabel,
          target_classroom: targetRoomNo,
          student_id_card: roomTransferTarget.student_card,
          student_name: roomTransferTarget.name,
          student_no: roomTransferTarget.no,
          reason: roomTransferReason.trim() || "ย้ายห้องเรียนภายในระดับชั้น",
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ส่งคำขอย้ายห้องไม่สำเร็จ");

      const targetName = roomTransferTarget.name;
      const dest = `${gradeLabel}/${targetRoomNo}`;
      setRoomTransferTarget(null);
      setTargetRoomNo("");
      setNotice(`ส่งคำขอย้าย ${targetName} ไปห้อง ${dest} แล้ว (รอครูประจำชั้นห้อง ${dest} กดรับเข้าห้อง)`);
      await loadReports(room);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "ส่งคำขอย้ายห้องไม่สำเร็จ");
    } finally {
      setReportBusy(false);
    }
  };

  // ครูปลายทางกดรับเข้าห้อง / ปฏิเสธ หรือ ครูต้นทางกดยกเลิก
  const handleRoomTransferAction = async (
    reportId: number,
    action: "accept_room_transfer" | "reject_room_transfer" | "cancel_room_transfer",
    targetNo?: number,
  ) => {
    if (!room || reportBusy) return;
    setReportBusy(true);
    setReportError("");
    setNotice("");
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/teacher/my-classroom/reports", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: reportId,
          action,
          ...(targetNo !== undefined ? { target_no: targetNo } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ดำเนินการไม่สำเร็จ");

      setAcceptTarget(null);
      setNotice(
        action === "accept_room_transfer"
          ? `รับนักเรียนเข้าห้อง ม.${room.grade}/${room.room} (เลขที่ ${targetNo}) เรียบร้อยแล้ว`
          : action === "reject_room_transfer"
            ? "ปฏิเสธคำขอย้ายห้องเรียบร้อยแล้ว"
            : "ยกเลิกคำขอย้ายห้องเรียบร้อยแล้ว",
      );

      if (action === "accept_room_transfer") {
        await load();
      }
      await loadReports(room);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "ดำเนินการไม่สำเร็จ");
    } finally {
      setReportBusy(false);
    }
  };

  // ฟังก์ชันดาวน์โหลด Excel
  const downloadExcel = () => {
    if (!room || !result) return;
    const headers = [
      "เลขที่",
      "รหัสนักเรียน",
      "ชื่อ-สกุล",
      "ชุมนุม",
      "เวลาเรียนชุมนุม (มา/ทั้งหมด)",
      "ผลประเมินชุมนุม",
      ...(room.withUniform ? ["กิจกรรมเครื่องแบบ", "เวลาเรียนเครื่องแบบ", "ผลประเมินเครื่องแบบ"] : []),
      `เพื่อสังคมฯ รวม นศท. (เกณฑ์ ${volTargetHours} ชม.)`,
      "เพื่อสังคมฯ (รอตรวจ)",
      "ผลประเมินเพื่อสังคมฯ",
      "นศท.",
      "เวลาเรียน นศท.",
    ];

    const rows = filteredStudents.map((s) => [
      s.no ?? "",
      s.student_card,
      s.name,
      s.club.name ?? "ยังไม่เลือกชุมนุม",
      s.club.attendance ? `${s.club.attendance.present}/${s.club.attendance.total}` : "-",
      verdictBadge(s.club.evaluation).text,
      ...(room.withUniform
        ? [
            s.uniform?.name ?? "-",
            s.uniform?.attendance ? `${s.uniform.attendance.present}/${s.uniform.attendance.total}` : "-",
            s.uniform ? verdictBadge(s.uniform.evaluation).text : "-",
          ]
        : []),
      `${fmtHours(getTotalVolMinutes(s))} / ${volTargetHours} ชม.`,
      s.volunteer.pendingCount,
      verdictBadge(s.volunteer.evaluation).text,
      s.rotc ? `นศท. ปี ${s.rotc.trainingYear ?? "-"}` : "-",
      s.rotc && s.rotc.totalSessions > 0 ? `${s.rotc.present}/${s.rotc.totalSessions}` : "-",
    ]);

    const csv =
      "\uFEFF" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ห้องเรียนของฉัน_ม.${room.grade}-${room.room}_ปี${result.academicYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* ==================== กล่องคำขอย้ายห้องขาเข้า (สำหรับครูห้องปลายทาง) ==================== */
  const incomingTransfersBox = incomingTransfers.length > 0 && room && (
    <section className="space-y-2.5 rounded-2xl border-2 border-blue-300 bg-blue-50/80 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-blue-950">
          📥 มีนักเรียนขอย้ายเข้าห้อง ม.{room.grade}/{room.room} ({incomingTransfers.length} คน) — รอครูกดรับเข้าห้อง
        </h2>
      </div>
      <div className="space-y-2">
        {incomingTransfers.map((req) => (
          <div
            key={req.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-white p-3 text-xs"
          >
            <div className="space-y-0.5">
              <div className="font-bold text-slate-900">
                {req.student_name}{" "}
                <span className="font-mono font-semibold text-slate-500">
                  (รหัส {req.student_id_card})
                </span>
              </div>
              <div className="text-slate-600">
                ย้ายมาจากห้อง <strong>{req.grade_level}/{req.classroom}</strong> · เหตุผล: {req.reason}
              </div>
              <div className="text-[11px] text-slate-400">ผู้ส่งเรื่อง: {req.reported_by_email}</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => {
                  setReportError("");
                  setAcceptTarget(req);
                  setAcceptNewNo(String(nextSuggestedNo));
                }}
                style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90 disabled:opacity-50"
              >
                ✓ กดรับเข้าห้อง
              </button>
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => void handleRoomTransferAction(req.id, "reject_room_transfer")}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                ปฏิเสธ
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  /* ==================== ป๊อปอัปทั้งหมด (ใช้ร่วมกันทั้ง 2 โหมด) ==================== */
  const transferModals = (
    <>
      {/* ป๊อปอัป 1: แจ้งนักเรียนย้ายเข้าใหม่ */}
      {transferInOpen && room && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !reportBusy && setTransferInOpen(false)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"
          >
            <div>
              <h2 className="text-lg font-bold text-blue-950">➕ แจ้งนักเรียนย้ายเข้าใหม่ (จาก รร.อื่น)</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                ห้องเรียน ม.{room.grade}/{room.room} · แอดมินกลางจะเพิ่มข้อมูลเข้าทะเบียนให้ครับ
              </p>
            </div>
            {reportError && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {reportError}
              </p>
            )}
            <form onSubmit={handleSubmitTransferIn} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                คำนำหน้าและชื่อ–นามสกุล <span className="text-rose-600">*</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  disabled={reportBusy}
                  placeholder="เช่น เด็กชายสมชาย ใจดี"
                  value={inName}
                  onChange={(e) => setInName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-slate-700">
                  รหัสนักเรียน (ถ้าทราบ)
                  <input
                    type="text"
                    maxLength={12}
                    disabled={reportBusy}
                    placeholder="เช่น 34567"
                    value={inCode}
                    onChange={(e) => setInCode(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  เลขที่ (ถ้าทราบ)
                  <input
                    type="number"
                    min={1}
                    max={100}
                    disabled={reportBusy}
                    value={inNo}
                    onChange={(e) => setInNo(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </label>
              </div>
              <label className="block text-xs font-semibold text-slate-700">
                เพศ
                <select
                  disabled={reportBusy}
                  value={inGender}
                  onChange={(e) => setInGender(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">-- ไม่ระบุ --</option>
                  <option value="ชาย">ชาย</option>
                  <option value="หญิง">หญิง</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                รายละเอียดเพิ่มเติม <span className="text-rose-600">*</span>
                <input
                  type="text"
                  required
                  maxLength={300}
                  disabled={reportBusy}
                  placeholder="เช่น ย้ายมาจาก รร.xxx เริ่มเรียนวันที่ 15 พ.ย."
                  value={inReason}
                  onChange={(e) => setInReason(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={() => setTransferInOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={reportBusy}
                  style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                  className="rounded-xl px-5 py-2 text-sm font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {reportBusy ? "กำลังส่ง..." : "ส่งแจ้งแอดมิน"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ป๊อปอัป 2: แจ้งย้ายออก / พ้นสภาพ (ส่งแอดมิน) */}
      {transferOutTarget && room && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !reportBusy && setTransferOutTarget(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"
          >
            <div>
              <h2 className="text-lg font-bold text-rose-800">🚪 แจ้งนักเรียนย้ายออก / พ้นสภาพ</h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {transferOutTarget.name} (รหัส {transferOutTarget.student_card}) · เลขที่{" "}
                {transferOutTarget.no ?? "-"} · ม.{room.grade}/{room.room}
              </p>
            </div>
            {reportError && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {reportError}
              </p>
            )}
            <form onSubmit={handleSubmitTransferOut} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                สาเหตุ
                <select
                  disabled={reportBusy}
                  value={outCategory}
                  onChange={(e) => setOutCategory(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="ย้ายไปโรงเรียนอื่น">ย้ายไปโรงเรียนอื่น</option>
                  <option value="ลาออก">ลาออก</option>
                  <option value="ข้อมูลซ้ำ / รหัสชั่วคราว">ข้อมูลซ้ำ / รหัสชั่วคราว</option>
                  <option value="อื่น ๆ">อื่น ๆ</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                รายละเอียดเพิ่มเติม (ไม่บังคับ)
                <input
                  type="text"
                  maxLength={200}
                  disabled={reportBusy}
                  placeholder="เช่น วันที่ย้ายออก หรือหมายเหตุเพิ่มเติม"
                  value={outDetail}
                  onChange={(e) => setOutDetail(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={() => setTransferOutTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={reportBusy}
                  style={{ backgroundColor: "#be123c", color: "#ffffff" }}
                  className="rounded-xl px-5 py-2 text-sm font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {reportBusy ? "กำลังส่ง..." : "ยืนยันส่งแจ้งแอดมิน"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ป๊อปอัป 3: ย้ายห้องเรียนภายในระดับชั้น (ครูต้นทางส่งให้ครูปลายทางกดรับ) */}
      {roomTransferTarget && room && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !reportBusy && setRoomTransferTarget(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"
          >
            <div>
              <h2 className="text-lg font-bold text-indigo-950">🔄 ย้ายห้องเรียน (ครูต้นทาง → ครูปลายทาง)</h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {roomTransferTarget.name} (รหัส {roomTransferTarget.student_card}) · จากห้อง{" "}
                <strong>ม.{room.grade}/{room.room}</strong>
              </p>
            </div>
            {reportError && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {reportError}
              </p>
            )}
            <form onSubmit={handleSubmitRoomTransfer} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                เลือกห้องปลายทาง (ระดับ {formatGradeLabel(room.grade)}) <span className="text-rose-600">*</span>
                <select
                  required
                  disabled={reportBusy}
                  value={targetRoomNo}
                  onChange={(e) => setTargetRoomNo(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">-- เลือกห้องปลายทาง --</option>
                  {ROOM_NUMBERS.filter((n) => n !== String(room.room)).map((n) => (
                    <option key={n} value={n}>
                      {formatGradeLabel(room.grade)}/{n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                เหตุผลการย้ายห้อง <span className="text-rose-600">*</span>
                <input
                  type="text"
                  required
                  maxLength={200}
                  disabled={reportBusy}
                  value={roomTransferReason}
                  onChange={(e) => setRoomTransferReason(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>
              <p className="rounded-xl bg-indigo-50 px-3 py-2 text-[11px] text-indigo-900">
                เมื่อส่งคำขอแล้ว ชื่อนักเรียนจะย้ายห้องจริงทันทีเมื่อ <strong>ครูประจำชั้นห้องปลายทาง</strong> กดยืนยันรับเข้าห้อง
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={() => setRoomTransferTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={reportBusy || !targetRoomNo}
                  style={{ backgroundColor: "#4338ca", color: "#ffffff" }}
                  className="rounded-xl px-5 py-2 text-sm font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {reportBusy ? "กำลังส่ง..." : "ส่งคำขอย้ายห้อง"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ป๊อปอัป 4: ครูห้องปลายทางยืนยันรับเข้าห้อง */}
      {acceptTarget && room && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !reportBusy && setAcceptTarget(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"
          >
            <div>
              <h2 className="text-lg font-bold text-blue-950">✓ ยืนยันรับนักเรียนเข้าห้อง ม.{room.grade}/{room.room}</h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {acceptTarget.student_name} (รหัส {acceptTarget.student_id_card}) · ย้ายมาจาก{" "}
                <strong>{acceptTarget.grade_level}/{acceptTarget.classroom}</strong>
              </p>
            </div>
            {reportError && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {reportError}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleRoomTransferAction(
                  acceptTarget.id,
                  "accept_room_transfer",
                  Number(acceptNewNo),
                );
              }}
              className="space-y-3"
            >
              <label className="block text-xs font-semibold text-slate-700">
                กำหนดเลขที่ใหม่ในห้อง ม.{room.grade}/{room.room} <span className="text-rose-600">*</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  disabled={reportBusy}
                  value={acceptNewNo}
                  onChange={(e) => setAcceptNewNo(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900">
                ระบบจะอัปเดตห้องและเลขที่ในทะเบียนกลาง ชุมนุม และเครื่องแบบให้อัตโนมัติทันที
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={() => setAcceptTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={reportBusy}
                  style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                  className="rounded-xl px-5 py-2 text-sm font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {reportBusy ? "กำลังบันทึก..." : "ยืนยันรับเข้าห้อง"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ป๊อปอัป 5: แก้ไขเลขที่ และคำนำหน้า/ชื่อ–สกุล */}
      {editBasicTarget && room && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !reportBusy && setEditBasicTarget(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"
          >
            <div>
              <h2 className="text-lg font-bold text-slate-900">✏️ แก้ไขเลขที่และคำนำหน้าชื่อ</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                รหัสนักเรียน <strong className="font-mono text-slate-800">{editBasicTarget.student_card}</strong> · ห้อง ม.{room.grade}/{room.room}
              </p>
            </div>
            {reportError && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {reportError}
              </p>
            )}
            <form onSubmit={handleSaveBasicEdit} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                เลขที่ (1–100) <span className="text-rose-600">*</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  disabled={reportBusy}
                  value={editNo}
                  onChange={(e) => setEditNo(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">เปลี่ยนคำนำหน้าด่วน</span>
                <div className="flex flex-wrap gap-1.5">
                  {THAI_PREFIXES.map((prefix) => (
                    <button
                      key={prefix}
                      type="button"
                      disabled={reportBusy}
                      onClick={() => setEditName((old) => swapPrefix(old, prefix))}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      {prefix}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                คำนำหน้าและชื่อ–นามสกุล <span className="text-rose-600">*</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  disabled={reportBusy}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>

              <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                ระบบจะอัปเดตเลขที่และชื่อในทะเบียนกลาง ชุมนุม และเครื่องแบบให้อัตโนมัติ
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={() => setEditBasicTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={reportBusy}
                  style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                  className="rounded-xl px-5 py-2 text-sm font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {reportBusy ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ป๊อปอัป 6: เรียงเลขที่ใหม่อัตโนมัติทั้งห้อง (1 -> N) */}
      {reorderOpen && room && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !reportBusy && setReorderOpen(false)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-lg flex-col space-y-3 rounded-2xl bg-white p-5 text-slate-900 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  🔢 เรียงเลขที่ใหม่ทั้งห้อง ม.{room.grade}/{room.room}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  รันเลขที่ต่อเนื่อง 1–{reorderList.length} อัตโนมัติ · กด ▲/▼ ปรับสลับตำแหน่งได้ก่อนกดบันทึก
                </p>
              </div>
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReorderOpen(false)}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            {reportError && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {reportError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <span className="font-semibold text-slate-700">
                เปลี่ยนแปลงเลขที่{" "}
                <strong className={reorderChangedCount > 0 ? "text-indigo-700" : "text-emerald-700"}>
                  {reorderChangedCount}
                </strong>{" "}
                คน (จาก {reorderList.length} คน)
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={() =>
                    setReorderList((prev) =>
                      [...prev].sort((a, b) =>
                        String(a.student_card).localeCompare(String(b.student_card), "en", {
                          numeric: true,
                        }),
                      ),
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  เรียงตามรหัส นร.
                </button>
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={openReorderModal}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  คืนค่าตามเลขที่เดิม
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-slate-700">
                  <tr>
                    <th className="w-16 px-2.5 py-2 text-center">เดิม</th>
                    <th className="w-16 px-2.5 py-2 text-center">ใหม่</th>
                    <th className="px-2.5 py-2">ชื่อ–สกุล</th>
                    <th className="w-20 px-2.5 py-2 text-right">เลื่อน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reorderList.map((item, idx) => {
                    const newNo = idx + 1;
                    const changed = item.oldNo !== newNo;
                    return (
                      <tr key={item.student_card} className={changed ? "bg-indigo-50/60" : ""}>
                        <td className="px-2.5 py-2 text-center font-mono text-slate-500">
                          {item.oldNo ?? "—"}
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono font-extrabold text-indigo-800">
                          {newNo}
                        </td>
                        <td className="px-2.5 py-2">
                          <div className="font-semibold text-slate-900">{item.name}</div>
                          <div className="text-[10px] text-slate-500">{item.student_card}</div>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right space-x-1">
                          <button
                            type="button"
                            disabled={reportBusy || idx === 0}
                            onClick={() => moveReorderItem(idx, -1)}
                            aria-label="เลื่อนขึ้น"
                            className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            disabled={reportBusy || idx === reorderList.length - 1}
                            onClick={() => moveReorderItem(idx, 1)}
                            aria-label="เลื่อนลง"
                            className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                          >
                            ▼
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReorderOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={reportBusy || reorderList.length === 0}
                onClick={() => void handleConfirmReorder()}
                style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                className="rounded-xl px-5 py-2 text-sm font-bold hover:opacity-90 disabled:opacity-50"
              >
                {reportBusy
                  ? "กำลังบันทึกเลขที่ใหม่..."
                  : `ยืนยันบันทึกเลขที่ใหม่ (${reorderChangedCount} คน)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  /* ==================== กล่องติดตามคำร้องของห้องนี้ ==================== */
  const reportsSection = reports.length > 0 && (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold text-slate-800">
        📨 ประวัติการแจ้งย้ายเข้า–ออก และย้ายห้องของห้องนี้ ({reports.length})
      </h2>
      <div className="divide-y divide-slate-100 text-xs">
        {reports.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 font-bold ${
                    r.report_type === "transfer_in"
                      ? "bg-blue-100 text-blue-800"
                      : r.report_type === "room_transfer"
                        ? "bg-indigo-100 text-indigo-800"
                        : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {r.report_type === "transfer_in"
                    ? "ย้ายเข้าใหม่"
                    : r.report_type === "room_transfer"
                      ? `ย้ายไปห้อง ${r.target_grade_level}/${r.target_classroom}`
                      : "แจ้งย้ายออก"}
                </span>
                <strong className="text-slate-900">{r.student_name}</strong>
                {r.student_id_card && (
                  <span className="font-mono text-slate-500">({r.student_id_card})</span>
                )}
              </div>
              <p className="text-slate-600">รายละเอียด: {r.reason}</p>
              {r.admin_note && <p className="text-indigo-700">ผลการดำเนินการ: {r.admin_note}</p>}
            </div>
            <div className="flex items-center gap-2">
              {r.report_type === "room_transfer" && r.status === "pending" && (
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={() => void handleRoomTransferAction(r.id, "cancel_room_transfer")}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  ยกเลิกคำขอ
                </button>
              )}
              <span
                className={`rounded-full px-2.5 py-1 font-bold ${
                  r.status === "resolved"
                    ? "bg-emerald-100 text-emerald-800"
                    : r.status === "rejected"
                      ? "bg-slate-200 text-slate-700"
                      : "bg-amber-100 text-amber-900"
                }`}
              >
                {r.status === "resolved"
                  ? "✓ ดำเนินการแล้ว"
                  : r.status === "rejected"
                    ? "ยกเลิก/ไม่อนุมัติ"
                    : r.report_type === "room_transfer"
                      ? "⏳ รอครูปลายทางรับเข้า"
                      : "⏳ รอแอดมินตรวจสอบ"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  /* ==================== โหมดแอปฯ มือถือ (/ckw-activity) ==================== */
  if (isAppMode) {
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
        {/* แถบหัวกะทัดรัด + ปุ่มรีเฟรช + ปุ่มแฮมเบอร์เกอร์ ☰ */}
        <div
          style={{
            background: "#ffffff",
            borderRadius: "16px",
            border: "1px solid #f1f5f9",
            padding: "10px 12px",
            boxShadow: "0 2px 8px rgba(15,23,42,0.05)",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <h1 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#881337" }}>
                ห้องเรียนของฉัน{room ? ` · ม.${room.grade}/${room.room}` : ""}
              </h1>
              {result && (
                <span
                  style={{
                    display: "inline-block",
                    marginTop: "3px",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#9f1239",
                    background: "#fff1f2",
                    border: "1px solid #fecdd3",
                    borderRadius: "9999px",
                    padding: "1px 8px",
                  }}
                >
                  ปีการศึกษา {result.academicYear}
                  {result.semester ? ` · ภาคเรียนที่ ${result.semester}` : ""}
                </span>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
              <button
                type="button"
                aria-label="รีเฟรชข้อมูล"
                onClick={() => void load()}
                disabled={loading}
                style={{
                  height: "36px",
                  padding: "0 10px",
                  borderRadius: "10px",
                  border: "1px solid #fecdd3",
                  background: "#fff1f2",
                  color: "#881337",
                  fontSize: "13px",
                  fontWeight: 700,
                  opacity: loading ? 0.5 : 1,
                }}
              >
                ↻
              </button>
              <button
                type="button"
                aria-label="เปิดเมนูห้องเรียนและสถิติ"
                aria-expanded={appMenuOpen}
                onClick={() => setAppMenuOpen((v) => !v)}
                style={{
                  position: "relative",
                  width: "38px",
                  height: "36px",
                  borderRadius: "10px",
                  border: appMenuOpen ? "1px solid #be123c" : "1px solid #cbd5e1",
                  background: appMenuOpen ? "#fff1f2" : "#f8fafc",
                  color: appMenuOpen ? "#881337" : "#334155",
                  fontSize: "17px",
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {appMenuOpen ? "✕" : "☰"}
                {!appMenuOpen && (attentionCount > 0 || Boolean(search)) && (
                  <span
                    style={{
                      position: "absolute",
                      top: "4px",
                      right: "4px",
                      width: "7px",
                      height: "7px",
                      borderRadius: "9999px",
                      background: "#e11d48",
                    }}
                  />
                )}
              </button>
            </div>
          </div>

          {/* เมนูแฮมเบอร์เกอร์ (ซ่อนตัวเลือกห้อง ปุ่มจัดการ ช่องค้นหา และการ์ดสรุป 4 ช่อง) */}
          {appMenuOpen && result && room && (
            <div
              style={{
                borderTop: "1px solid #f1f5f9",
                paddingTop: "10px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              {/* ตัวเลือกเปลี่ยนห้อง */}
              <select
                aria-label="เลือกห้องเรียน"
                value={selected}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setSearch("");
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

              {/* ปุ่มแจ้งย้ายเข้าใหม่ + เรียงเลขที่ใหม่ */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => {
                    setAppMenuOpen(false);
                    setReportError("");
                    setTransferInOpen(true);
                  }}
                  style={{
                    borderRadius: "10px",
                    border: "none",
                    background: "#1d4ed8",
                    color: "#ffffff",
                    padding: "8px 10px",
                    fontSize: "12px",
                    fontWeight: 700,
                  }}
                >
                  + แจ้งย้ายเข้าใหม่
                </button>
                <button
                  type="button"
                  disabled={allStudents.length === 0}
                  onClick={() => {
                    setAppMenuOpen(false);
                    openReorderModal();
                  }}
                  style={{
                    borderRadius: "10px",
                    border: "1px solid #cbd5e1",
                    background: "#f8fafc",
                    color: "#0f172a",
                    padding: "8px 10px",
                    fontSize: "12px",
                    fontWeight: 700,
                    opacity: allStudents.length === 0 ? 0.45 : 1,
                  }}
                >
                  🔢 เรียงเลขที่ใหม่
                </button>
              </div>

              {/* ปุ่มคัดลอกรายชื่อตกหล่น */}
              <button
                type="button"
                disabled={attentionCount === 0}
                onClick={() => void copyAttentionList()}
                style={{
                  width: "100%",
                  borderRadius: "10px",
                  border: "none",
                  background: "#047857",
                  color: "#ffffff",
                  padding: "8px 10px",
                  fontSize: "12px",
                  fontWeight: 700,
                  opacity: attentionCount === 0 ? 0.45 : 1,
                }}
              >
                {copied ? "✓ คัดลอกแล้ว" : `📋 คัดลอกรายชื่อตกหล่น (${attentionCount} คน)`}
              </button>

              {/* ช่องค้นหานักเรียน */}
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

              {/* การ์ดสรุป 4 ช่อง */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div style={{ background: "#f8fafc", borderRadius: "12px", border: "1px solid #e2e8f0", padding: "8px 10px" }}>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>👥 มีชุมนุมแล้ว</div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "#881337" }}>
                    {clubJoinedCount}/{allStudents.length}
                  </div>
                </div>
                <div style={{ background: "#f8fafc", borderRadius: "12px", border: "1px solid #e2e8f0", padding: "8px 10px" }}>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                    🌱 ครบเกณฑ์ ({volTargetHours} ชม.)
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "#15803d" }}>
                    {volPassHoursCount}/{allStudents.length}
                  </div>
                </div>
                <div style={{ background: "#f8fafc", borderRadius: "12px", border: "1px solid #e2e8f0", padding: "8px 10px" }}>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                    {room.withUniform ? "🎓 เครื่องแบบ (ม.ต้น)" : "🎖️ สมัคร นศท."}
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "#1d4ed8" }}>
                    {room.withUniform ? `${uniformJoinedCount}/${allStudents.length}` : rotcCount}
                  </div>
                </div>
                <div
                  style={{
                    background: attentionCount > 0 ? "#fffbeb" : "#f0fdf4",
                    borderRadius: "12px",
                    border: `1px solid ${attentionCount > 0 ? "#fde68a" : "#bbf7d0"}`,
                    padding: "8px 10px",
                  }}
                >
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>⚠️ ต้องติดตาม</div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: attentionCount > 0 ? "#b45309" : "#15803d" }}>
                    {attentionCount} คน
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ป้ายแจ้งเตือนเมื่อมีคำค้นหาค้างอยู่ตอนปิดเมนู ☰ */}
        {!appMenuOpen && search && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              background: "#eff6ff",
              border: "1px solid #bfdbfe",
              borderRadius: "12px",
              padding: "6px 10px",
              fontSize: "12px",
              color: "#1e40af",
            }}
          >
            <span>กำลังค้นหา: <strong>&ldquo;{search}&rdquo;</strong></span>
            <button
              type="button"
              onClick={() => setSearch("")}
              style={{
                border: "none",
                background: "#dbeafe",
                color: "#1e40af",
                borderRadius: "8px",
                padding: "3px 8px",
                fontSize: "11px",
                fontWeight: 700,
              }}
            >
              ล้างคำค้นหา ✕
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            style={{
              background: "#ecfdf5",
              borderRadius: "14px",
              border: "1px solid #a7f3d0",
              padding: "10px 12px",
              fontSize: "12px",
              fontWeight: 700,
              color: "#065f46",
            }}
          >
            ✓ {notice}
          </div>
        )}

        {incomingTransfersBox}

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
              {/* แถบปุ่มกรองด่วน (มือถือ) */}
              <div style={{ display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "2px" }}>
                {(
                  [
                    { key: "all", label: `ทั้งหมด (${allStudents.length})` },
                    { key: "attention", label: `ต้องติดตาม (${attentionCount})` },
                    { key: "no_club", label: `ไม่มีชุมนุม (${allStudents.length - clubJoinedCount})` },
                    ...(room.withUniform
                      ? [{ key: "no_uniform" as FilterKey, label: `ไม่มีเครื่องแบบ (${missingUniformCount})` }]
                      : []),
                    {
                      key: "vol_incomplete",
                      label: `เพื่อสังคมฯ ไม่ครบ (${allStudents.length - volPassHoursCount})`,
                    },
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

              {/* ตารางภาพรวม (มือถือ) */}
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
                    ตารางความก้าวหน้า ม.{room.grade}/{room.room}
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

                <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", minWidth: "640px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569" }}>
                        <th style={{ padding: "8px 6px", textAlign: "center", width: "44px" }}>เลขที่</th>
                        <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "145px" }}>ชื่อ–สกุล</th>
                        <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "140px" }}>ชุมนุม</th>
                        {room.withUniform && (
                          <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "110px" }}>เครื่องแบบ</th>
                        )}
                        <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "125px" }}>
                          เพื่อสังคมฯ ({volTargetHours} ชม.)
                        </th>
                        <th style={{ padding: "8px 8px", textAlign: "left", minWidth: "90px" }}>นศท.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.map((s, idx) => {
                        const clubV = verdictBadge(s.club.evaluation);
                        const volV = verdictBadge(s.volunteer.evaluation);
                        const uniV = s.uniform ? verdictBadge(s.uniform.evaluation) : null;
                        const totalVolMins = getTotalVolMinutes(s);
                        const volPass = totalVolMins >= volTargetMinutes;
                        const pendingType = pendingStatusByCode.get(s.student_card);
                        return (
                          <tr
                            key={s.student_card}
                            onClick={() => setActiveStudent(s)}
                            style={{
                              borderBottom: "1px solid #f1f5f9",
                              background: idx % 2 === 0 ? "#ffffff" : "#fcfcfd",
                              cursor: "pointer",
                            }}
                          >
                            <td style={{ padding: "8px 6px", textAlign: "center", fontWeight: 800, color: "#881337" }}>
                              {s.no ?? "—"}
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              <div style={{ fontWeight: 700, color: "#0f172a" }}>{s.name}</div>
                              <div style={{ fontSize: "10px", color: "#64748b" }}>
                                {s.student_card}
                                {pendingType === "room_transfer" && (
                                  <span style={{ marginLeft: "6px", color: "#4338ca", fontWeight: 700 }}>
                                    (รอย้ายห้อง)
                                  </span>
                                )}
                                {pendingType === "transfer_out" && (
                                  <span style={{ marginLeft: "6px", color: "#b45309", fontWeight: 700 }}>
                                    (รอแอดมินปิดชื่อ)
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              <div style={{ fontWeight: 600, color: s.club.name ? "#0f172a" : "#dc2626" }}>
                                {s.club.name ?? "ยังไม่เลือก"}
                              </div>
                              {s.club.name && (
                                <div style={{ fontSize: "11px", color: "#64748b" }}>
                                  มา {s.club.attendance?.present ?? 0}/{s.club.attendance?.total ?? 0}{" "}
                                  <strong style={{ color: clubV.color }}>[{clubV.text}]</strong>
                                </div>
                              )}
                            </td>
                            {room.withUniform && (
                              <td style={{ padding: "8px 8px" }}>
                                <div style={{ fontWeight: 600, color: s.uniform?.name ? "#0f172a" : "#b45309" }}>
                                  {s.uniform?.name ?? "ไม่มีสังกัด"}
                                </div>
                                {s.uniform?.name && uniV && (
                                  <div style={{ fontSize: "11px", color: "#64748b" }}>
                                    มา {s.uniform.attendance?.present ?? 0}/{s.uniform.attendance?.total ?? 0}{" "}
                                    <strong style={{ color: uniV.color }}>[{uniV.text}]</strong>
                                  </div>
                                )}
                              </td>
                            )}
                            <td style={{ padding: "8px 8px" }}>
                              <div style={{ fontWeight: 700, color: volPass ? "#15803d" : "#b45309" }}>
                                {fmtHours(totalVolMins)} / {volTargetHours} ชม.
                              </div>
                              <div style={{ fontSize: "11px", color: "#64748b" }}>
                                {s.volunteer.pendingCount > 0 ? `รอตรวจ ${s.volunteer.pendingCount} · ` : ""}
                                <strong style={{ color: volV.color }}>[{volV.text}]</strong>
                              </div>
                            </td>
                            <td style={{ padding: "8px 8px" }}>
                              {s.rotc ? (
                                <>
                                  <div style={{ fontWeight: 700, color: "#1e40af" }}>
                                    ปี {s.rotc.trainingYear ?? "—"}
                                  </div>
                                  {s.rotc.totalSessions > 0 && (
                                    <div style={{ fontSize: "11px", color: "#64748b" }}>
                                      มา {s.rotc.present}/{s.rotc.totalSessions}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span style={{ color: "#94a3b8" }}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredStudents.length === 0 && (
                        <tr>
                          <td colSpan={room.withUniform ? 6 : 5} style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
                            ไม่พบรายชื่อนักเรียน
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {reportsSection}
            </>
          )
        )}

        {/* Modal รายละเอียดรายบุคคลบนมือถือ */}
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
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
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
                  style={{ border: "none", background: "#f1f5f9", color: "#334155", borderRadius: "9999px", width: "30px", height: "30px", fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>

              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#881337" }}>1. ชุมนุม</div>
                <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "2px" }}>
                  {activeStudent.club.name ?? "ยังไม่เลือกชุมนุม"}
                </div>
                {activeStudent.club.attendance && (
                  <div style={{ fontSize: "12px", color: "#475569" }}>
                    มา {activeStudent.club.attendance.present} · ขาด {activeStudent.club.attendance.absent} · ลา {activeStudent.club.attendance.leave} · สาย {activeStudent.club.attendance.late} (รวม {activeStudent.club.attendance.total} ครั้ง)
                  </div>
                )}
                <div style={{ fontSize: "12px" }}>
                  ผลประเมิน: <strong>{verdictBadge(activeStudent.club.evaluation).text}</strong>
                </div>
              </div>

              {activeStudent.uniform && (
                <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#1d4ed8" }}>2. เครื่องแบบ (ม.ต้น)</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "2px" }}>{activeStudent.uniform.name ?? "ไม่มีสังกัด"}</div>
                  {activeStudent.uniform.attendance && (
                    <div style={{ fontSize: "12px", color: "#475569" }}>
                      มา {activeStudent.uniform.attendance.present} · ขาด {activeStudent.uniform.attendance.absent} · ลา {activeStudent.uniform.attendance.leave} · ป่วย {activeStudent.uniform.attendance.sick}
                    </div>
                  )}
                  <div style={{ fontSize: "12px" }}>
                    ผลประเมิน: <strong>{verdictBadge(activeStudent.uniform.evaluation).text}</strong>
                  </div>
                </div>
              )}

              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#15803d" }}>
                  3. เพื่อสังคมและสาธารณประโยชน์ (เกณฑ์ {volTargetHours} ชม.)
                </div>
                <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "2px" }}>
                  รวม {fmtHours(getTotalVolMinutes(activeStudent))} / {volTargetHours} ชม. (เพื่อสังคมฯ {fmtHours(activeStudent.volunteer.approvedMinutes)}
                  {activeStudent.rotc?.volunteerMinutes ? ` + นศท. ${fmtHours(activeStudent.rotc.volunteerMinutes)}` : ""})
                </div>
                <div style={{ fontSize: "12px" }}>
                  ผลประเมิน: <strong>{verdictBadge(activeStudent.volunteer.evaluation).text}</strong>
                </div>
              </div>

              <div style={{ borderRadius: "12px", border: "1px solid #e2e8f0", padding: "10px 12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#1e40af" }}>4. นศท.</div>
                {activeStudent.rotc ? (
                  <>
                    <div style={{ fontSize: "13px", fontWeight: 700, marginTop: "2px" }}>
                      นศท. ปี {activeStudent.rotc.trainingYear ?? "—"} {activeStudent.rotc.company ? `· กองร้อย ${activeStudent.rotc.company}` : ""}
                    </div>
                    <div style={{ fontSize: "12px", color: "#475569" }}>
                      มา {activeStudent.rotc.present} · ขาด {activeStudent.rotc.absent} · ลา {activeStudent.rotc.leave} · จิตอาสา นศท. {fmtHours(activeStudent.rotc.volunteerMinutes)}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: "12px", color: "#64748b" }}>ไม่ได้ลงทะเบียน นศท.</div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const target = activeStudent;
                  setActiveStudent(null);
                  setReportError("");
                  setEditNo(target.no != null ? String(target.no) : "");
                  setEditName(target.name);
                  setEditBasicTarget(target);
                }}
                style={{
                  width: "100%",
                  borderRadius: "12px",
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  color: "#0f172a",
                  padding: "10px",
                  fontSize: "12px",
                  fontWeight: 700,
                }}
              >
                ✏️ แก้ไขเลขที่ / คำนำหน้าชื่อ
              </button>

              {pendingStatusByCode.has(activeStudent.student_card) ? (
                <div style={{ textAlign: "center", fontSize: "12px", fontWeight: 700, color: "#92400e", background: "#fef3c7", borderRadius: "10px", padding: "8px" }}>
                  {pendingStatusByCode.get(activeStudent.student_card) === "room_transfer"
                    ? "⏳ ส่งคำขอย้ายห้องแล้ว (รอครูปลายทางรับเข้า)"
                    : "⏳ ส่งแจ้งย้ายออกแล้ว (รอแอดมินตรวจสอบ)"}
                </div>
              ) : (
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeStudent;
                      setActiveStudent(null);
                      setReportError("");
                      setTargetRoomNo("");
                      setRoomTransferReason("ย้ายห้องเรียนภายในระดับชั้น");
                      setRoomTransferTarget(target);
                    }}
                    style={{
                      flex: 1,
                      borderRadius: "12px",
                      border: "1px solid #c7d2fe",
                      background: "#eef2ff",
                      color: "#3730a3",
                      padding: "10px",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    🔄 ย้ายห้องเรียน
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeStudent;
                      setActiveStudent(null);
                      setReportError("");
                      setOutCategory("ย้ายไปโรงเรียนอื่น");
                      setOutDetail("");
                      setTransferOutTarget(target);
                    }}
                    style={{
                      flex: 1,
                      borderRadius: "12px",
                      border: "1px solid #fecdd3",
                      background: "#fff1f2",
                      color: "#be123c",
                      padding: "10px",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    🚪 แจ้งย้ายออก
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {transferModals}
      </main>
    );
  }

  /* ==================== โหมดเดสก์ท็อป ==================== */
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-4 text-slate-900 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm">
        <div>
          <Link href="/" className="text-sm text-slate-600 hover:underline">
            ← หน้าหลักระบบกิจกรรม
          </Link>
          <h1 className="mt-1 text-xl font-bold">ห้องเรียนของฉัน · ภาพรวมกิจกรรมพัฒนาผู้เรียน</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {result && (
            <span className="rounded-full bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-900">
              ปีการศึกษา {result.academicYear}
              {result.semester ? ` · ภาคเรียนที่ ${result.semester}` : ""}
            </span>
          )}
          {room && (
            <>
              <button
                type="button"
                onClick={() => {
                  setReportError("");
                  setTransferInOpen(true);
                }}
                style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                className="rounded-xl px-3.5 py-2 text-sm font-bold shadow-sm hover:opacity-90"
              >
                + แจ้งนักเรียนย้ายเข้าใหม่
              </button>
              <button
                type="button"
                disabled={allStudents.length === 0}
                onClick={openReorderModal}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-40"
              >
                🔢 เรียงเลขที่ใหม่
              </button>
              <button
                type="button"
                disabled={attentionCount === 0}
                onClick={() => void copyAttentionList()}
                className="rounded-xl border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
              >
                {copied ? "✓ คัดลอกแล้ว" : `📋 คัดลอกรายชื่อตกหล่น (${attentionCount})`}
              </button>
              <button
                type="button"
                onClick={downloadExcel}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-800"
              >
                📥 ดาวน์โหลด Excel
              </button>
            </>
          )}
          <button
            onClick={() => void load()}
            disabled={loading}
            className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            รีเฟรช
          </button>
        </div>
      </header>

      {notice && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          ✓ {notice}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border bg-white p-6 text-center text-sm" role="status">
          กำลังโหลดข้อมูลความก้าวหน้ากิจกรรม…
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
                      setFilter("all");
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
              <>
                {incomingTransfersBox}

                {/* การ์ดสรุป 4 ช่อง */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setFilter(filter === "no_club" ? "all" : "no_club")}
                    className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition ${
                      filter === "no_club" ? "border-red-600 ring-1 ring-red-600" : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="block text-xs font-semibold text-slate-500">👥 มีชุมนุมแล้ว</span>
                    <strong className="mt-1 block text-2xl font-bold text-rose-900">
                      {clubJoinedCount}/{allStudents.length}
                    </strong>
                    <span className="text-[11px] text-rose-700">
                      ยังไม่มีชุมนุม {allStudents.length - clubJoinedCount} คน
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilter(filter === "vol_incomplete" ? "all" : "vol_incomplete")}
                    className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition ${
                      filter === "vol_incomplete" ? "border-red-600 ring-1 ring-red-600" : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="block text-xs font-semibold text-slate-500">
                      🌱 เพื่อสังคมฯ ครบเกณฑ์ ({volTargetHours} ชม.)
                    </span>
                    <strong className="mt-1 block text-2xl font-bold text-emerald-700">
                      {volPassHoursCount}/{allStudents.length}
                    </strong>
                    <span className="text-[11px] text-amber-700">
                      ยังไม่ครบ {allStudents.length - volPassHoursCount} คน
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      room.withUniform && setFilter(filter === "no_uniform" ? "all" : "no_uniform")
                    }
                    className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition ${
                      filter === "no_uniform" ? "border-red-600 ring-1 ring-red-600" : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="block text-xs font-semibold text-slate-500">
                      {room.withUniform ? "🎓 กิจกรรมเครื่องแบบ (ม.ต้น)" : "🎖️ สมัคร นศท."}
                    </span>
                    <strong className="mt-1 block text-2xl font-bold text-blue-700">
                      {room.withUniform ? `${uniformJoinedCount}/${allStudents.length}` : `${rotcCount} คน`}
                    </strong>
                    <span className="text-[11px] text-slate-500">
                      {room.withUniform ? `ยังไม่มีสังกัด ${missingUniformCount} คน` : "นับรวมชั่วโมงจิตอาสาอัตโนมัติ"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilter(filter === "attention" ? "all" : "attention")}
                    className={`rounded-2xl border p-4 text-left shadow-sm transition ${
                      filter === "attention"
                        ? "border-red-600 bg-amber-50 ring-1 ring-red-600"
                        : attentionCount > 0
                          ? "border-amber-200 bg-amber-50/70 hover:bg-amber-50"
                          : "border-emerald-200 bg-emerald-50/60"
                    }`}
                  >
                    <span className="block text-xs font-semibold text-slate-600">⚠️ นักเรียนต้องติดตาม</span>
                    <strong className={`mt-1 block text-2xl font-bold ${attentionCount > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                      {attentionCount} คน
                    </strong>
                    <span className="text-[11px] text-slate-500">กดเพื่อกรองเฉพาะเด็กตกหล่น</span>
                  </button>
                </div>

                {/* ตารางรายชื่อนักเรียน */}
                <section className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                    <div className="space-y-2">
                      <h2 className="font-bold">
                        ม.{room.grade}/{room.room} · {filteredStudents.length}/{room.students.length} คน · เกณฑ์เพื่อสังคมฯ {volTargetHours} ชม.
                      </h2>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { key: "all", label: `ทั้งหมด (${allStudents.length})` },
                            { key: "attention", label: `ต้องติดตาม (${attentionCount})` },
                            { key: "no_club", label: `ไม่มีชุมนุม (${allStudents.length - clubJoinedCount})` },
                            ...(room.withUniform
                              ? [{ key: "no_uniform" as FilterKey, label: `ไม่มีเครื่องแบบ (${missingUniformCount})` }]
                              : []),
                            {
                              key: "vol_incomplete",
                              label: `เพื่อสังคมฯ ไม่ครบ (${allStudents.length - volPassHoursCount})`,
                            },
                          ] as { key: FilterKey; label: string }[]
                        ).map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setFilter(f.key)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                              filter === f.key
                                ? "bg-red-800 text-white"
                                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      aria-label="ค้นหานักเรียน"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="ค้นหารหัส ชื่อ หรือชุมนุม…"
                      className="w-full rounded-xl border px-3 py-2 text-sm sm:w-72"
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-3 py-3 text-center">เลขที่</th>
                          <th className="px-3 py-3">ชื่อ–สกุล</th>
                          <th className="px-3 py-3">ชุมนุม</th>
                          {room.withUniform && <th className="px-3 py-3">เครื่องแบบ (ม.ต้น)</th>}
                          <th className="px-3 py-3">เพื่อสังคมฯ ({volTargetHours} ชม.)</th>
                          <th className="px-3 py-3">นศท.</th>
                          <th className="px-3 py-3 text-right">จัดการ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStudents.map((s) => {
                          const clubV = verdictBadge(s.club.evaluation);
                          const volV = verdictBadge(s.volunteer.evaluation);
                          const uniV = s.uniform ? verdictBadge(s.uniform.evaluation) : null;
                          const totalVolMins = getTotalVolMinutes(s);
                          const volPass = totalVolMins >= volTargetMinutes;
                          const pendingType = pendingStatusByCode.get(s.student_card);
                          return (
                            <tr key={s.student_card} className="border-t hover:bg-slate-50">
                              <td className="px-3 py-3 text-center font-bold">{s.no ?? "—"}</td>
                              <td className="px-3 py-3">
                                <div className="font-semibold">{s.name}</div>
                                <div className="text-xs text-slate-500">{s.student_card}</div>
                              </td>
                              <td className="px-3 py-3">
                                <div className={s.club.name ? "font-medium" : "font-semibold text-red-600"}>
                                  {s.club.name ?? "ยังไม่เลือกชุมนุม"}
                                </div>
                                {s.club.name && (
                                  <div className="text-xs text-slate-500">
                                    มา {s.club.attendance?.present ?? 0}/{s.club.attendance?.total ?? 0} ·{" "}
                                    <span style={{ color: clubV.color, fontWeight: 700 }}>{clubV.text}</span>
                                  </div>
                                )}
                              </td>
                              {room.withUniform && (
                                <td className="px-3 py-3">
                                  <div className={s.uniform?.name ? "font-medium" : "font-semibold text-amber-700"}>
                                    {s.uniform?.name ?? "ไม่มีสังกัด"}
                                  </div>
                                  {s.uniform?.name && uniV && (
                                    <div className="text-xs text-slate-500">
                                      มา {s.uniform.attendance?.present ?? 0}/{s.uniform.attendance?.total ?? 0} ·{" "}
                                      <span style={{ color: uniV.color, fontWeight: 700 }}>{uniV.text}</span>
                                    </div>
                                  )}
                                </td>
                              )}
                              <td className="px-3 py-3">
                                <div
                                  className={
                                    volPass
                                      ? "font-semibold text-emerald-700"
                                      : "font-semibold text-amber-700"
                                  }
                                >
                                  {fmtHours(totalVolMins)} / {volTargetHours} ชม.
                                </div>
                                <div className="text-xs text-slate-500">
                                  {s.rotc?.volunteerMinutes ? "(รวม นศท.) · " : ""}
                                  {s.volunteer.pendingCount > 0 ? `รอตรวจ ${s.volunteer.pendingCount} · ` : ""}
                                  <span style={{ color: volV.color, fontWeight: 700 }}>{volV.text}</span>
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                {s.rotc ? (
                                  <>
                                    <div className="font-semibold text-blue-800">
                                      นศท. ปี {s.rotc.trainingYear ?? "—"}
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      มา {s.rotc.present}/{s.rotc.totalSessions}
                                    </div>
                                  </>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 text-right space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReportError("");
                                    setEditNo(s.no != null ? String(s.no) : "");
                                    setEditName(s.name);
                                    setEditBasicTarget(s);
                                  }}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  ✏️ แก้เลขที่/ชื่อ
                                </button>
                                {pendingType === "room_transfer" ? (
                                  <span className="inline-block rounded-lg bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-800">
                                    รอครูปลายทางรับเข้า
                                  </span>
                                ) : pendingType === "transfer_out" ? (
                                  <span className="inline-block rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                                    รอแอดมินปิดชื่อ
                                  </span>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReportError("");
                                        setTargetRoomNo("");
                                        setRoomTransferReason("ย้ายห้องเรียนภายในระดับชั้น");
                                        setRoomTransferTarget(s);
                                      }}
                                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                                    >
                                      ย้ายห้อง
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReportError("");
                                        setOutCategory("ย้ายไปโรงเรียนอื่น");
                                        setOutDetail("");
                                        setTransferOutTarget(s);
                                      }}
                                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                    >
                                      แจ้งย้ายออก
                                    </button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {filteredStudents.length === 0 && (
                          <tr>
                            <td colSpan={room.withUniform ? 7 : 6} className="p-6 text-center text-slate-500">
                              ไม่พบรายชื่อนักเรียน
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {reportsSection}
              </>
            )}
          </>
        )
      )}

      {transferModals}
    </main>
  );
}
