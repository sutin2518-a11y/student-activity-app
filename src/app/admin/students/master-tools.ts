export type Student = {
  id: number; student_id_card: string; full_name: string | null;
  grade_level: string | null; classroom: string | null; no: number | null;
  gender: string | null; is_active: boolean; created_at: string | null;
};
export type StudentInput = {
  student_id_card: string; full_name: string; grade_level: string;
  classroom: string; no: number; gender: string;
};
export type ImportRow = { line: number; student: StudentInput; issue: string; state: "ready" | "skip" | "invalid" | "done" | "failed" };
export const grades = ["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"];
export const headers = ["รหัสนักเรียน", "ชื่อ–นามสกุล", "ระดับชั้น", "ห้อง", "เลขที่", "เพศ"];
const collator = new Intl.Collator("th", { numeric: true, sensitivity: "base" });
export function sortStudents(a: Student, b: Student) {
  return collator.compare(a.grade_level || "ม.99", b.grade_level || "ม.99") ||
    collator.compare(a.classroom || "999", b.classroom || "999") ||
    (a.no ?? 999) - (b.no ?? 999) || collator.compare(a.student_id_card, b.student_id_card) || a.id - b.id;
}
export function filterStudents(rows: Student[], q: string, grade: string, room: string, status: string) {
  const term = q.normalize("NFC").trim().toLocaleLowerCase("th");
  return rows.filter(s => (!grade || s.grade_level === grade) && (!room || s.classroom === room) &&
    (status === "all" || (status === "active" ? s.is_active === true : s.is_active === false)) &&
    (!term || String(s.student_id_card).includes(term) || (s.full_name || "").normalize("NFC").toLocaleLowerCase("th").includes(term)));
}
export function parseImport(grid: unknown[][], existing: Student[]): ImportRow[] {
  if (!grid.length || headers.some((h, i) => String(grid[0][i] ?? "").trim() !== h)) throw new Error("หัวตารางไม่ตรง กรุณาใช้แบบฟอร์ม Excel");
  const records = grid.slice(1).map((r, i) => ({r, line: i + 2})).filter(({r}) => r.some(v => String(v ?? "").trim()));
  if (!records.length || records.length > 1000) throw new Error("นำเข้าได้ครั้งละ 1–1,000 รายชื่อ");
  const known = new Set(existing.map(s => String(s.student_id_card).trim()));
  const ids = new Map<string, number>();
  for (const {r} of records) { const id = String(r[0] ?? "").trim(); ids.set(id, (ids.get(id) ?? 0) + 1); }
  return records.map(({r, line}) => {
    const [id, name, grade, room, no, gender] = headers.map((_, i) => String(r[i] ?? "").trim());
    const student = {student_id_card: id, full_name: name.replace(/\s+/g, " "), grade_level: grade, classroom: room, no: Number(no), gender};
    let issue = "";
    if (!/^\d{4,12}$/.test(id)) issue = "รหัสนักเรียนไม่ถูกต้อง";
    else if (student.full_name.length < 2 || student.full_name.length > 160) issue = "ชื่อ–นามสกุลไม่ถูกต้อง";
    else if (!grades.includes(grade)) issue = "ระดับชั้นไม่ถูกต้อง";
    else if (!/^(?:[1-9]|[12]\d|30)$/.test(room)) issue = "ห้องไม่ถูกต้อง";
    else if (!Number.isInteger(student.no) || student.no < 1 || student.no > 100) issue = "เลขที่ไม่ถูกต้อง";
    else if (gender && !["ชาย", "หญิง", "อื่น ๆ", "ไม่ระบุ"].includes(gender)) issue = "เพศไม่ถูกต้อง";
    else if ((ids.get(id) ?? 0) > 1) issue = "รหัสซ้ำในไฟล์";
    if (issue) return {line, student, issue, state: "invalid"};
    if (known.has(id)) return {line, student, issue: "มีรหัสนี้แล้ว (ไม่แก้ไขข้อมูลเดิม)", state: "skip"};
    return {line, student, issue: "พร้อมนำเข้า", state: "ready"};
  });
}
