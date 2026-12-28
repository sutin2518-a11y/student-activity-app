// src/lib/sa-club-request-client.ts
import { supabase } from "@/lib/supabase";

export type ClubChoice = {
  order_no: number;
  source_title: string;
  club_name: string;
  condition_text?: string | null;
  grade_condition?: string | null;
  qualification?: string | null;
  enrolled?: number | null;
  capacity?: number | null;
  vacancy?: number | null;
  is_full?: boolean;
  eligibility?: string | null;
};

export type ClubRequest = {
  id: string;
  student_code: string;
  claimed_name: string;
  order_no: number;
  source_title: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
  requester_email?: string;
};

export const choiceKey = (c: ClubChoice) => JSON.stringify([c.order_no, c.source_title]);

/** แยกข้อความเงื่อนไขรูปแบบ "ระดับชั้น | คุณสมบัติเพิ่มเติม" */
export function splitClubCondition(raw?: string | null): {
  gradeText: string;
  qualificationText: string;
} {
  const text = String(raw ?? "").trim();
  if (!text) return { gradeText: "", qualificationText: "" };

  const pipeIdx = text.indexOf("|");
  if (pipeIdx !== -1) {
    return {
      gradeText: text.slice(0, pipeIdx).trim(),
      qualificationText: text.slice(pipeIdx + 1).trim(),
    };
  }

  // กรณีไม่มีเครื่องหมาย | ให้ตรวจสอบว่ามีคำระบุระดับชั้นหรือไม่
  const hasGradeToken = /(?:ม\.?\s*[1-6]|ม\.ต้น|ม\.ปลาย|มัธยม|ทุกระดับ|ทุกชั้น)/i.test(text);
  if (hasGradeToken) {
    return { gradeText: text, qualificationText: "" };
  }
  return { gradeText: "", qualificationText: text };
}

/** ตรวจสอบว่าระดับชั้นของนักเรียนตรงกับเงื่อนไขรับสมัครของชุมนุมหรือไม่ */
export function checkClubGradeEligibility(
  studentGrade: string | number | null | undefined,
  conditionText?: string | null,
): { eligible: boolean; reason: string } {
  const gradeDigit = String(studentGrade ?? "").replace(/\D/g, "");
  if (!gradeDigit) return { eligible: true, reason: "" };
  const gradeNum = Number(gradeDigit);
  if (!Number.isInteger(gradeNum) || gradeNum < 1 || gradeNum > 6) {
    return { eligible: true, reason: "" };
  }

  const { gradeText } = splitClubCondition(conditionText);
  const target = gradeText || String(conditionText ?? "").trim();
  if (!target) return { eligible: true, reason: "" };

  // เปิดรับทุกระดับชั้น
  if (/ทุกระดับ|ทุกชั้น|ม\.?\s*1\s*(?:-|–|—|ถึง|~)\s*ม?\.?\s*6/i.test(target)) {
    return { eligible: true, reason: "" };
  }

  const allowed = new Set<number>();

  if (/ม\.?\s*ต้น|มัธยมศึกษาตอนต้น/i.test(target)) {
    allowed.add(1);
    allowed.add(2);
    allowed.add(3);
  }
  if (/ม\.?\s*ปลาย|มัธยมศึกษาตอนปลาย/i.test(target)) {
    allowed.add(4);
    allowed.add(5);
    allowed.add(6);
  }

  // ช่วงระดับชั้น เช่น ม.1-ม.3, ม.4-6, ม.1 ถึง ม.3
  const rangeRegex = /(?:ม\.?\s*)?([1-6])\s*(?:-|–|—|ถึง|~)\s*(?:ม\.?\s*)?([1-6])/g;
  for (const m of target.matchAll(rangeRegex)) {
    const start = Math.min(Number(m[1]), Number(m[2]));
    const end = Math.max(Number(m[1]), Number(m[2]));
    for (let g = start; g <= end; g++) allowed.add(g);
  }

  // ระบุชั้นเดี่ยว เช่น ม.1, ม.4, ม.5
  const singleRegex = /ม\.?\s*([1-6])/g;
  for (const m of target.matchAll(singleRegex)) {
    allowed.add(Number(m[1]));
  }

  // หากเงื่อนไขไม่ได้จำกัดระดับชั้น (มีเฉพาะคุณสมบัติทั่วไป) ถือว่าตรงเงื่อนไขระดับชั้น
  if (allowed.size === 0) return { eligible: true, reason: "" };

  if (allowed.has(gradeNum)) {
    return { eligible: true, reason: "" };
  }

  const label = gradeText || target;
  return {
    eligible: false,
    reason: `ระดับชั้น ม.${gradeNum} ไม่ตรงเงื่อนไข (รับเฉพาะ ${label})`,
  };
}

export async function requestClub<T>(
  query: string,
  body?: unknown,
  accessToken?: string,
): Promise<T> {
  const token =
    accessToken || (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("กรุณาเข้าสู่ระบบ Google โรงเรียน");
  const response = await fetch("/api/club-requests" + query, {
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(result?.error || "ติดต่อระบบไม่สำเร็จ");
  }
  return result as T;
}
