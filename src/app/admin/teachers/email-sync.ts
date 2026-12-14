import { clean, emailKey, type Teacher, type Advisor } from "./registry";
import { nameKey, schoolEmail, type TeacherWrite } from "./teacher-import";

export type SyncRow = { id: number; name: string; email: string; status: "fill" | "same" | "missing" | "review"; reason: string };
export type SyncPreview = { year: string; rows: SyncRow[]; unmatched: { name: string; email: string }[] };

// Match exact full names apart from whitespace/case. No fuzzy matching or guessed emails.
// advisor.teacher_id belongs to the authentication/authority model, not teachers.id.
export function buildEmailSync(teachers: Teacher[], advisors: Advisor[], year: string): SyncPreview {
  const current = advisors.filter(a => clean(a.academic_year) === year);
  const rows: SyncRow[] = teachers.map(t => {
    const key = nameKey(t.full_name);
    const existing = emailKey(t.directory_email);
    const matches = current.filter(a => nameKey(a.teacher_name) === key && key);
    const values = [...new Set(matches.map(a => emailKey(a.teacher_email)).filter(Boolean))];
    const email = values.length === 1 ? values[0] : "";
    const row = (status: SyncRow["status"], reason: string): SyncRow => ({id:t.id,name:t.full_name,email:email || existing,status,reason});
    if (!key || teachers.filter(x => nameKey(x.full_name) === key).length !== 1) return row("review", "ชื่อซ้ำหรือไม่สมบูรณ์ในทะเบียน");
    if (values.length > 1 || values.some(e => !schoolEmail(e))) return row("review", "อีเมลต้นทางไม่ตรงกันหรือไม่ใช่อีเมลโรงเรียน");
    if (email && (teachers.some(x => x.id !== t.id && emailKey(x.directory_email) === email) || current.some(a => emailKey(a.teacher_email) === email && nameKey(a.teacher_name) !== key))) return row("review", "อีเมลซ้ำกับชื่ออื่น");
    if (existing && !schoolEmail(existing)) return row("review", "อีเมลทะเบียนเดิมไม่ถูกต้อง");
    if (existing && email && existing !== email) return row("review", "อีเมลต่างจากทะเบียนเดิม");
    if (existing) return row("same", "มีอีเมลในทะเบียนแล้ว");
    if (!email) return row("missing", matches.length ? "ครูที่ปรึกษายังไม่มีอีเมล" : "ไม่พบชื่อในครูที่ปรึกษาปีปัจจุบัน");
    return row("fill", "ตรงชื่อและอีเมลไม่ซ้ำ");
  });
  const unmatched = current.filter(a => clean(a.teacher_name) && !teachers.some(t => nameKey(t.full_name) === nameKey(a.teacher_name)))
    .map(a => ({name:clean(a.teacher_name),email:emailKey(a.teacher_email)}));
  return {year, rows, unmatched:[...new Map(unmatched.map(a=>[JSON.stringify(a),a])).values()]};
}

export function syncWrites(teachers: Teacher[], preview: SyncPreview, selected: {id:number;email:string}[]): TeacherWrite[] | null {
  if (!selected.length || new Set(selected.map(r=>r.id)).size !== selected.length) return null;
  const writes: TeacherWrite[] = [];
  for (const s of selected) {
    const row = preview.rows.find(r=>r.id===s.id && r.status==="fill" && r.email===s.email);
    const old = teachers.find(t=>t.id===s.id);
    if (!row || !old || clean(old.directory_email)) return null;
    writes.push({id:old.id,old,full_name:old.full_name,department:clean(old.department),directory_email:row.email});
  }
  return writes;
}
