import { supabase } from "@/lib/supabase";

export type MasterStudent = {
  id: number; student_id_card: string; full_name: string; grade_level: string;
  classroom: string; no: number; gender: string | null; is_active: boolean;
};
// Only an authorized admin can obtain a full registry. Never fall back to browser DB reads.
export async function loadAdminStudentMaster(signal?: AbortSignal): Promise<MasterStudent[]> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีแอดมิน");
  const response = await fetch("/api/admin/students?mode=master", {
    headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store", signal,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(body?.students)) throw new Error(body?.error || "โหลดทะเบียนนักเรียนไม่สำเร็จ");
  return body.students as MasterStudent[];
}
