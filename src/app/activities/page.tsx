"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import Swal from "sweetalert2";

/** แยกข้อความที่อาจรวมระดับชั้นกับคุณสมบัติไว้ด้วยกัน (รองรับรูปแบบ "ระดับชั้น | คุณสมบัติ" และข้อมูลเดิม) */
function splitCondition(raw: string | null | undefined): {
  grade: string;
  qualification: string;
} {
  const text = String(raw || "").trim();
  if (!text) return { grade: "", qualification: "" };

  const sepMatch = text.match(/^([^|\n]+?)(?:\s*\|\s*|\s*\n+\s*)([\s\S]+)$/);
  if (sepMatch) {
    const left = sepMatch[1].trim();
    const right = sepMatch[2].trim();
    if (/^(?:ทุกระดับชั้น|ม\.ต้น|ม\.ปลาย|ม\.\d)/.test(left)) {
      return { grade: left, qualification: right };
    }
  }

  const gradePrefix = text.match(
    /^(ทุกระดับชั้น|ม\.ต้น|ม\.ปลาย|ม\.[1-6](?:\s*(?:[-–—ถึง]|,|\/|·|\s+และ\s+)\s*ม?\.[1-6]|(?:\s*[-–—]\s*[1-6]))*)(.*)$/,
  );
  if (gradePrefix) {
    const grade = gradePrefix[1].trim();
    const rest = gradePrefix[2].replace(/^[\s,·/|–—-]+/, "").trim();
    return { grade, qualification: rest };
  }

  return { grade: "", qualification: text };
}

function resolveGradeAndQualification(act: any): {
  grade: string;
  qualification: string;
} {
  const fromLevel = splitCondition(act?.target_level);
  const fromReq = splitCondition(act?.requirements);

  const grade = fromLevel.grade || fromReq.grade || "ทุกระดับชั้น";
  const qualParts = [fromLevel.qualification, fromReq.qualification]
    .map((s) => s.trim())
    .filter(Boolean);
  const uniqueQuals = Array.from(new Set(qualParts));

  return {
    grade,
    qualification: uniqueQuals.join(" · "),
  };
}

export default function ActivitiesPage() {
  const [activities, setActivities] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [myEnrollments, setMyEnrollments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  // System Settings State
  const [regStatus, setRegStatus] = useState<{ isOpen: boolean; message: string }>({
    isOpen: true,
    message: "",
  });

  useEffect(() => {
    void fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);

    // 1. ตรวจสอบเวลาเปิด-ปิดลงทะเบียน
    const { data: settings } = await supabase
      .from("system_settings")
      .select("*")
      .eq("id", 1)
      .single();
    if (settings) {
      const now = new Date();
      const start = settings.registration_start ? new Date(settings.registration_start) : null;
      const end = settings.registration_end ? new Date(settings.registration_end) : null;

      if (start && now < start) {
        setRegStatus({
          isOpen: false,
          message: `⏳ ระบบยังไม่เปิดให้ลงทะเบียน (เปิดวันที่ ${start.toLocaleString("th-TH")})`,
        });
      } else if (end && now > end) {
        setRegStatus({
          isOpen: false,
          message: `⛔ หมดช่วงเวลาลงทะเบียนกิจกรรมแล้ว (ปิดเมื่อ ${end.toLocaleString("th-TH")})`,
        });
      } else {
        setRegStatus({ isOpen: true, message: "🟢 กำลังเปิดรับสมัคร" });
      }
    }

    // 2. ดึงโปรไฟล์และประวัติการลงทะเบียนของนักเรียน
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: prof } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      setProfile(prof);

      const { data: enr } = await supabase
        .from("enrollments")
        .select("id, activity_id, activities(id, category, title)")
        .eq("student_id", user.id);

      if (enr) setMyEnrollments(enr);
    }

    // 3. ดึงรายการกิจกรรมทั้งหมด
    const { data: acts } = await supabase
      .from("activities")
      .select("*")
      .order("id", { ascending: true });
    setActivities(acts || []);
    setLoading(false);
  };

  // ฟังก์ชันสมัคร / ย้ายกิจกรรม
  const handleEnroll = async (targetAct: any) => {
    if (!regStatus.isOpen) {
      Swal.fire({ icon: "error", title: "ไม่สามารถลงทะเบียนได้", text: regStatus.message });
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    // ตรวจสอบว่าเคยลงทะเบียนในหมวดหมู่นี้ไว้แล้วหรือยัง
    const targetCat = targetAct.category;
    const existingSameCatEnrollment = myEnrollments.find(
      (e: any) => e.activities && e.activities.category === targetCat,
    );

    // กรณีที่ 1: เคยลงทะเบียนในหมวดหมู่นี้ไปแล้ว -> ถามว่าต้องการย้ายหรือไม่
    if (existingSameCatEnrollment) {
      const oldTitle = existingSameCatEnrollment.activities.title;
      const catLabel = targetCat === "UNIFORM" ? "เครื่องแบบ" : "ชุมนุม";

      const confirmSwap = await Swal.fire({
        title: `ต้องการสลับ${catLabel}?`,
        html: `คุณได้ลงทะเบียน <b>"${oldTitle}"</b> ไว้แล้ว<br/>ต้องการเปลี่ยนมาเป็น <b>"${targetAct.title}"</b> หรือไม่?`,
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: "#2563eb",
        cancelButtonColor: "#64748b",
        confirmButtonText: "ใช่, ย้ายกิจกรรม",
        cancelButtonText: "ยกเลิก",
        customClass: { popup: "rounded-3xl font-sans" },
      });

      if (!confirmSwap.isConfirmed) return;

      setProcessingId(targetAct.id);

      // 1.1 ยกเลิกอันเก่า
      const oldActId = existingSameCatEnrollment.activity_id;
      await supabase.from("enrollments").delete().eq("id", existingSameCatEnrollment.id);

      const { data: oldActData } = await supabase
        .from("activities")
        .select("current_enrolled")
        .eq("id", oldActId)
        .single();
      if (oldActData) {
        await supabase
          .from("activities")
          .update({ current_enrolled: Math.max(0, oldActData.current_enrolled - 1) })
          .eq("id", oldActId);
      }

      // 1.2 ลงทะเบียนอันใหม่
      await supabase.from("enrollments").insert([{ student_id: user.id, activity_id: targetAct.id }]);
      await supabase
        .from("activities")
        .update({ current_enrolled: (targetAct.current_enrolled || 0) + 1 })
        .eq("id", targetAct.id);

      Swal.fire({
        icon: "success",
        title: "ย้ายกิจกรรมสำเร็จ! 🎉",
        text: `เปลี่ยนมาเข้าร่วม "${targetAct.title}" เรียบร้อยแล้ว`,
        confirmButtonColor: "#2563eb",
        customClass: { popup: "rounded-3xl font-sans" },
      });

      setProcessingId(null);
      void fetchData();
      return;
    }

    // กรณีที่ 2: ยังไม่เคยลงทะเบียนในหมวดหมู่นี้ -> ลงทะเบียนใหม่
    setProcessingId(targetAct.id);

    const { error } = await supabase
      .from("enrollments")
      .insert([{ student_id: user.id, activity_id: targetAct.id }]);
    if (error) {
      Swal.fire({ icon: "error", title: "เกิดข้อผิดพลาด", text: error.message });
      setProcessingId(null);
      return;
    }

    await supabase
      .from("activities")
      .update({ current_enrolled: (targetAct.current_enrolled || 0) + 1 })
      .eq("id", targetAct.id);

    Swal.fire({
      icon: "success",
      title: "ลงทะเบียนสำเร็จ! 🎉",
      text: `ลงทะเบียนเข้าร่วม "${targetAct.title}" เรียบร้อยแล้ว`,
      confirmButtonColor: "#2563eb",
      customClass: { popup: "rounded-3xl font-sans" },
    });

    setProcessingId(null);
    void fetchData();
  };

  // ฟังก์ชันยกเลิกการลงทะเบียน
  const handleUnenroll = async (act: any) => {
    if (!regStatus.isOpen) {
      Swal.fire({ icon: "error", title: "ไม่สามารถทำรายการได้", text: regStatus.message });
      return;
    }

    const confirmResult = await Swal.fire({
      title: "ยืนยันการยกเลิก?",
      text: `คุณต้องการยกเลิกการลงทะเบียนกิจกรรม "${act.title}" ใช่หรือไม่?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ใช่, ยกเลิก",
      cancelButtonText: "กลับ",
      customClass: { popup: "rounded-3xl font-sans" },
    });

    if (!confirmResult.isConfirmed) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    setProcessingId(act.id);

    await supabase.from("enrollments").delete().eq("student_id", user.id).eq("activity_id", act.id);
    await supabase
      .from("activities")
      .update({ current_enrolled: Math.max(0, (act.current_enrolled || 0) - 1) })
      .eq("id", act.id);

    Swal.fire({
      icon: "success",
      title: "ยกเลิกเรียบร้อย",
      text: `ยกเลิกการลงทะเบียน "${act.title}" แล้ว`,
    });

    setProcessingId(null);
    void fetchData();
  };

  const checkCategoryMatch = (actCategory: string, targetCat: string) => {
    if (targetCat === "ALL") return true;
    if (!actCategory) return false;
    const cat = actCategory.toString().trim().toLowerCase();

    if (targetCat === "CLUB") return cat.includes("club") || cat.includes("ชุมนุม");
    if (targetCat === "UNIFORM") return cat.includes("uniform") || cat.includes("เครื่องแบบ");
    if (targetCat === "GUIDANCE") return cat.includes("guidance") || cat.includes("แนะแนว");
    if (targetCat === "COMMUNITY_SERVICE")
      return cat.includes("community") || cat.includes("จิตอาสา");
    return false;
  };

  const checkLevelMatch = (act: any, studentGrade: string) => {
    const { grade } = resolveGradeAndQualification(act);
    const tLevel = grade.trim();
    if (!tLevel || tLevel === "ทุกระดับชั้น" || !studentGrade) return true;

    const sNumMatch = String(studentGrade).match(/[1-6]/);
    if (!sNumMatch) return true;
    const sNum = Number(sNumMatch[0]);

    // รองรับช่วงระดับชั้น เช่น ม.1-ม.3, ม.4-ม.6, ม.1 ถึง ม.3
    const rangeMatches = [
      ...tLevel.matchAll(/ม\.?\s*([1-6])\s*(?:[-–—]|ถึง)\s*ม?\.?\s*([1-6])/g),
    ];
    for (const m of rangeMatches) {
      const low = Math.min(Number(m[1]), Number(m[2]));
      const high = Math.max(Number(m[1]), Number(m[2]));
      if (sNum >= low && sNum <= high) return true;
    }

    // รองรับระบุชั้นตรงๆ เช่น ม.1, ม.4
    if (new RegExp(`ม\\.?\\s*${sNum}(?!\\d)`).test(tLevel) || tLevel === String(sNum)) return true;

    // รองรับคำว่า ม.ต้น / ม.ปลาย
    const isJunior = sNum >= 1 && sNum <= 3;
    if (isJunior && (tLevel.includes("ต้น") || tLevel.includes("ม.ต้น"))) return true;
    if (!isJunior && (tLevel.includes("ปลาย") || tLevel.includes("ม.ปลาย"))) return true;

    return false;
  };

  const filteredActivities = activities.filter((act) => {
    return (
      checkCategoryMatch(act.category, selectedCategory) &&
      checkLevelMatch(act, profile?.grade_level || "")
    );
  });

  const myEnrolledActivityIds = myEnrollments.map((e: any) => e.activity_id);

  return (
    <div className="min-h-screen bg-slate-50 p-6 font-sans text-slate-800">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header & แถบแจ้งสถานะช่วงเวลา */}
        <div className="space-y-2 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">📌 ลงทะเบียนกิจกรรมพัฒนาผู้เรียน</h1>
              <p className="mt-1 text-xs text-slate-500">
                {profile && (
                  <span className="font-bold text-blue-600">
                    สำหรับ {profile.full_name} ชั้น ม.{profile.grade_level}/{profile.classroom}
                  </span>
                )}
              </p>
            </div>
            <span
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                regStatus.isOpen
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {regStatus.message}
            </span>
          </div>
        </div>

        {/* แถบกรองหมวดหมู่ */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "ALL", label: "ทั้งหมด" },
            { id: "CLUB", label: "📌 ชุมนุม (เลือกได้ 1)" },
            { id: "UNIFORM", label: "⚜️ เครื่องแบบ (เลือกได้ 1)" },
            { id: "GUIDANCE", label: "🧭 แนะแนว" },
            { id: "COMMUNITY_SERVICE", label: "🤝 จิตอาสา" },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                selectedCategory === cat.id
                  ? "bg-slate-900 text-white shadow-md"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* รายการกิจกรรม */}
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">กำลังโหลดรายการกิจกรรม...</div>
        ) : filteredActivities.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-400">
            ไม่พบกิจกรรมสำหรับระดับชั้นของคุณในหมวดหมู่นี้
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredActivities.map((act) => {
              const maxSeats = act.max_seats || 40;
              const currentEnrolled = act.current_enrolled || 0;
              const isFull = currentEnrolled >= maxSeats;
              const isEnrolled = myEnrolledActivityIds.includes(act.id);
              const isProcessing = processingId === act.id;
              const { grade, qualification } = resolveGradeAndQualification(act);

              return (
                <div
                  key={act.id}
                  className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className="rounded-lg border border-blue-100 bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700">
                        {act.category === "UNIFORM"
                          ? "⚜️ เครื่องแบบ"
                          : act.category === "GUIDANCE"
                            ? "🧭 แนะแนว"
                            : act.category === "COMMUNITY_SERVICE"
                              ? "🤝 จิตอาสา"
                              : "📌 ชุมนุม"}
                      </span>
                      <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
                        รับ {grade}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{act.title}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      ครูผู้สอน: {act.teacher_name || "-"} | สถานที่: {act.location || "-"}
                    </p>

                    {/* แยกแสดงระดับชั้นและคุณสมบัติเพิ่มเติมชัดเจน */}
                    <div className="mt-3 space-y-1.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-600">ระดับชั้น:</span>
                        <span className="inline-block rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-900">
                          {grade}
                        </span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <span className="shrink-0 font-bold text-slate-600">คุณสมบัติ:</span>
                        {qualification ? (
                          <span className="whitespace-pre-wrap font-semibold text-amber-800">
                            ⚠️ {qualification}
                          </span>
                        ) : (
                          <span className="text-slate-500">ไม่มีเงื่อนไขเพิ่มเติม</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t pt-3">
                    <span className="text-xs font-bold text-slate-600">
                      ผู้สมัคร:{" "}
                      <span className={isFull ? "font-bold text-red-600" : "font-bold text-green-600"}>
                        {currentEnrolled}
                      </span>{" "}
                      / {maxSeats} คน
                    </span>

                    {isEnrolled ? (
                      <button
                        disabled={!regStatus.isOpen || isProcessing}
                        onClick={() => void handleUnenroll(act)}
                        className="rounded-xl bg-emerald-100 px-4 py-2 text-xs font-bold text-emerald-800 transition-all hover:bg-red-100 hover:text-red-700 disabled:opacity-50"
                      >
                        {isProcessing ? "กำลังทำรายการ..." : "✅ สมัครแล้ว (ยกเลิก)"}
                      </button>
                    ) : (
                      <button
                        disabled={!regStatus.isOpen || isFull || isProcessing}
                        onClick={() => void handleEnroll(act)}
                        className={`rounded-xl px-4 py-2 text-xs font-bold text-white transition-all ${
                          !regStatus.isOpen || isFull
                            ? "cursor-not-allowed bg-slate-300"
                            : "bg-blue-600 shadow-md hover:bg-blue-700"
                        }`}
                      >
                        {isProcessing
                          ? "กำลังบันทึก..."
                          : !regStatus.isOpen
                            ? "ปิดรับสมัคร"
                            : isFull
                              ? "เต็มแล้ว"
                              : "ลงทะเบียน"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
