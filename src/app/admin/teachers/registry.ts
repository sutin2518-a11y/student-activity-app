export type OrderEntry = { room: string; name: string; position: string };
export type Teacher = { id: number; full_name: string; department: string | null; directory_email: string | null };
export type Advisor = { id: number; teacher_id: string | null; grade_level: string | number | null; classroom: string | number | null; teacher_name: string | null; teacher_email: string | null; academic_year: string | number | null };
export type RoomInput = { grade_level: string; classroom: string; count: number };
export const clean = (value: unknown) => String(value ?? "").trim();
export const emailKey = (value: unknown) => clean(value).toLowerCase();
export const validEmail = (value: unknown) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailKey(value));
export const roomKey = (grade: unknown, classroom: unknown) => {
  const g = clean(grade).replace(/^ม\.?\s*/, ""); const r = clean(classroom);
  if (!/^[1-6]$/.test(g) || !/^\d{1,2}$/.test(r) || Number(r) < 1 || Number(r) > 30) return "";
  return `${Number(g)}/${Number(r)}`;
};
export function auditRooms(inputs: RoomInput[], advisors: Advisor[], year: string, order: OrderEntry[]) {
  const roomMap = new Map<string, number>();
  let invalidStudents = 0;
  for (const r of inputs) {
    const key = roomKey(r.grade_level, r.classroom);
    if (!key) { invalidStudents += r.count; continue; }
    roomMap.set(key, (roomMap.get(key) ?? 0) + r.count);
  }
  const selected = advisors.filter(a => clean(a.academic_year) === year);
  const orphan = selected.filter(a => !roomMap.has(roomKey(a.grade_level, a.classroom)));
  const normName = (v: unknown) => clean(v).normalize("NFC").replace(/\s+/g, "");
  const rooms = [...roomMap.entries()].map(([key, count]) => {
    const [grade, classroom] = key.split("/").map(Number);
    const rows = selected.filter(a => roomKey(a.grade_level, a.classroom) === key);
    const emails = rows.filter(a => validEmail(a.teacher_email) && clean(a.teacher_name)).map(a => emailKey(a.teacher_email));
    const unique = new Set(emails).size;
    const invalid = rows.length - emails.length;
    const duplicate = emails.length - unique;
    const expected = year === "2569" ? order.filter(a => a.room === key) : [];
    const actualNames = rows.map(a => normName(a.teacher_name));
    const expectedNames = expected.map(a => normName(a.name));
    const matched = expectedNames.filter(n => actualNames.includes(n)).length;
    const status = expected.length === 0 ? "untracked" : duplicate || rows.length > expected.length || rows.some(a => !expectedNames.includes(normName(a.teacher_name))) || new Set(actualNames).size !== actualNames.length ? "review" : matched === expected.length ? "complete" : "missing";
    return { key, grade, classroom, count, rows, unique, invalid, duplicate, status, expected, matched };
  }).sort((a,b) => a.grade-b.grade || a.classroom-b.classroom);
  return { rooms, orphan, invalidStudents, selected, unassignedYear: advisors.filter(a=>!clean(a.academic_year)).length };
}
