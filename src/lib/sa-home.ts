export const roles = { teacher: "ครู", student: "นักเรียน", admin: "ผู้ดูแลระบบ" };
export type Role = keyof typeof roles;
export function isRole(role: unknown): role is Role {
  return role === "student" || role === "teacher" || role === "admin";
}
export const destinations = { teacher: "/teacher", student: "/student", admin: "/admin" };
export const sections = [
  { key: "club", title: "ชุมนุม", icon: "👥", image: "club", bg: "bg-red-600", text: "text-red-700",
    student: "สมัครและดูชุมนุมของฉัน", teacher: "เช็กชื่อและประเมินผล", admin: "จัดการทะเบียนชุมนุม" },
  { key: "uniform", title: "กิจกรรมในเครื่องแบบ", icon: "🎓", image: "scout", bg: "bg-blue-700", text: "text-blue-700",
    student: "ดูสถานะบริการ · พักการแก้สังกัด", teacher: "เช็กชื่อและประเมินผล", admin: "จัดการทะเบียนเครื่องแบบ" },
  { key: "volunteer", title: "กิจกรรมเพื่อสังคมฯ", icon: "🌱", image: "volunteer", bg: "bg-emerald-700", text: "text-emerald-700",
    student: "บันทึกกิจกรรมและดูชั่วโมง", teacher: "ตรวจและอนุมัติชั่วโมง", admin: "จัดการกิจกรรมเพื่อสังคมฯ" },
] as const;

export function activityPath(role: Role, key: string) {
  if (role === "teacher" && key === "my-class") return "/teacher/my-class";
  if (!sections.some(s => s.key === key)) return destinations[role];
  return "/" + role + "/" + (role === "admin" && key === "club" ? "clubs" : key);
}

// A requested destination is only a hint. Never accept an arbitrary URL or role.
export function landing(role: Role, request: string) {
  const [audience, key] = request.split(".");
  if (audience === role || (role === "admin" && audience === "teacher")) {
    return activityPath(audience, key);
  }
  return destinations[role];
}
export async function readProfile(token: string, userId: string, signal?: AbortSignal) {
  const response = await fetch("/api/profile/me", {
    headers: { Authorization: "Bearer " + token }, cache: "no-store", signal,
  });
  if (!response.ok) throw Error("ตรวจสอบสิทธิ์กิจกรรมไม่ได้");
  const body = await response.json();
  if (body.status === "NOT_PROVISIONED") return null;
  const p = body.profile;
  if (p?.id !== userId || !isRole(p.role)) throw Error("ข้อมูลบัญชีไม่ตรงกัน");
  return { role: p.role, name: String(p.full_name ?? "").trim() };
}
