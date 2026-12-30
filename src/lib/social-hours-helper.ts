// src/lib/social-hours-helper.ts
import type { SupabaseClient } from "@supabase/supabase-js";

export type Semester = 1 | 2;

export function cleanText(v: unknown): string {
  return String(v ?? "").trim();
}

export function normalizeGradeNum(v: unknown): string {
  return cleanText(v).replace(/\D/g, "");
}

export function isJuniorHighGrade(v: unknown): boolean {
  const g = normalizeGradeNum(v);
  return g === "1" || g === "2" || g === "3";
}

export function isPlaceholderClubName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (!n || n === "-" || n === "—" || n === "–" || n === "null" || n === "none") {
    return true;
  }
  return /^(?:ยัง)?ไม่มี(?:ชุมนุม)?$|^ไม่ระบุ$|^รอจัดชุมนุม$/.test(n);
}

/**
 * เกณฑ์เวลากิจกรรมเพื่อสังคมและสาธารณประโยชน์ต่อภาคเรียน (นาที)
 * - ม.ต้น: เทอม 1 = 7 ชม. (420 นาที), เทอม 2 = 8 ชม. (480 นาที)
 * - ม.ปลาย: เทอมละ 10 ชม. (600 นาที)
 */
export function getTargetSocialMinutes(
  isJuniorHigh: boolean,
  semester: Semester,
): number {
  if (isJuniorHigh) {
    return semester === 1 ? 7 * 60 : 8 * 60;
  }
  return 10 * 60;
}

/** ดึงนาทีจิตอาสา นศท. ของภาคเรียนที่เลือกจากผลลัพธ์ RPC sa_rotc_term_progress */
export function extractRotcVolunteerMinutes(
  row: Record<string, unknown> | undefined,
  semester: Semester,
): number {
  if (!row) return 0;
  const val = Number(semester === 1 ? row.term1_minutes : row.term2_minutes);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

/** ดึงความก้าวหน้า นศท. ทีละชุด (chunk 200) เพื่อไม่ให้เกินขนาดพารามิเตอร์ RPC */
export async function fetchRotcProgressMap(
  client: SupabaseClient,
  year: string,
  codes: string[],
): Promise<Map<string, Record<string, unknown>>> {
  const map = new Map<string, Record<string, unknown>>();
  const uniqueCodes = [...new Set(codes.map(cleanText).filter(Boolean))];
  if (uniqueCodes.length === 0) return map;

  const chunkSize = 200;
  for (let i = 0; i < uniqueCodes.length; i += chunkSize) {
    const chunk = uniqueCodes.slice(i, i + chunkSize);
    const res = await client.rpc("sa_rotc_term_progress", {
      p_year: year,
      p_codes: chunk,
    });
    if (res.error || !Array.isArray(res.data)) continue;
    for (const item of res.data as Record<string, unknown>[]) {
      const code = cleanText(item.student_code);
      if (code) map.set(code, item);
    }
  }
  return map;
}

/** คำนวณเวลารวม (เพื่อสังคมฯ + จิตอาสา นศท.) และสถานะผ่านเกณฑ์ */
export function computeSocialProgress(params: {
  isJuniorHigh: boolean;
  semester: Semester;
  socialMinutes: number;
  isRotc: boolean;
  rotcProgressRow?: Record<string, unknown>;
  volEval?: string | null;
}) {
  const { isJuniorHigh, semester, socialMinutes, isRotc, rotcProgressRow, volEval } =
    params;

  const targetSocialMinutes = getTargetSocialMinutes(isJuniorHigh, semester);
  const rotcVolunteerMinutes = isRotc
    ? extractRotcVolunteerMinutes(rotcProgressRow, semester)
    : 0;
  const rotcTermPassed = isRotc
    ? Boolean(
        semester === 1
          ? rotcProgressRow?.term1_passed
          : rotcProgressRow?.term2_passed,
      )
    : null;

  const totalSocialMinutes = socialMinutes + rotcVolunteerMinutes;
  const missingSocialMinutes = Math.max(
    0,
    targetSocialMinutes - totalSocialMinutes,
  );
  const passedByHours = missingSocialMinutes === 0;
  const passedOverall = passedByHours || cleanText(volEval).toUpperCase() === "PASS";

  return {
    targetSocialMinutes,
    socialMinutes,
    rotcVolunteerMinutes,
    totalSocialMinutes,
    missingSocialMinutes,
    rotcTermPassed,
    passedByHours,
    passedOverall,
  };
}
