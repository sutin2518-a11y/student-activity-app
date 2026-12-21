/** SA-49.4E5: pure validation for review-before-write workflows. No database mutation. */
import { placementLabel, readStatusThai, validatePlacementRows, type PlacementInput, type PlacementStatus } from "./roster-placement";

export type RosterSnapshot = { student_code: string; snapshot_name: string; source_grade: string;
  source_room: string; target_grade: string | null; draft_status: string };
export type SavedPlacement = { student_code: string; student_name: string; source_kind: string; target_grade: string | null;
  target_room: string | null; target_roll_no: number | null; placement_status: string; note: string | null };
export type ImportReview = { rows: PlacementInput[]; skipped: number; unchanged: number; added: number;
  errors: string[]; warnings: string[]; selected: number; summary: Record<PlacementStatus, number> };
const labels = [
  ["รหัสนักเรียน", "student_code", "studentCode"], ["ชื่อ-สกุล", "ชื่อสกุล", "student_name", "studentName"],
  ["ชั้นปีใหม่", "ระดับชั้น", "target_grade", "targetGrade"], ["ห้องปีใหม่", "ห้อง", "target_room", "targetRoom"],
  ["เลขที่ปีใหม่", "เลขที่", "target_roll_no", "targetRollNo"], ["สถานะ", "placement_status", "placementStatus"],
  ["หมายเหตุ", "note"],
];
const asString = (v: unknown) => v == null ? "" : String(v).trim();
const cleanName = (v: string) => v.replace(/\s+/g, " ").trim();
const recordId = (x: PlacementInput | SavedPlacement) => "studentCode" in x ? x.studentCode : x.student_code;
const emptySummary = (): Record<PlacementStatus, number> => ({ enrolled: 0, not_continuing: 0, transferred_out: 0, graduated: 0 });
function same(a: PlacementInput, b: SavedPlacement) {
  return a.studentCode === b.student_code && cleanName(a.studentName) === cleanName(b.student_name) &&
    a.placementStatus === b.placement_status && a.targetGrade === b.target_grade && a.targetRoom === b.target_room &&
    a.targetRollNo === b.target_roll_no && (a.note ?? "") === (b.note ?? "");
}
export const columnHeaders = ["รหัสนักเรียน", "ชื่อ-สกุล", "ชั้นปีใหม่", "ห้องปีใหม่", "เลขที่ปีใหม่", "สถานะ", "หมายเหตุ"];

export function reviewImport(matrix: unknown[][], roster: RosterSnapshot[], saved: SavedPlacement[]): ImportReview {
  const errors: string[] = [], warnings: string[] = [], rows: PlacementInput[] = [], summary = emptySummary();
  if (!Array.isArray(matrix) || matrix.length < 2 || matrix.length > 6001) {
    return { rows, skipped: 0, unchanged: 0, added: 0, selected: 0, errors: ["ไฟล์ต้องมีหัวตาราง และข้อมูลไม่เกิน 6,000 แถว"], warnings, summary };
  }
  const names = matrix[0].map(v => asString(v).replace(/\s+/g, "").toLowerCase());
  const indexes = labels.map(group => names.findIndex(name => group.some(x => x.replace(/\s+/g, "").toLowerCase() === name)));
  if (indexes.some(idx => idx < 0) || new Set(indexes).size !== indexes.length) {
    return { rows, skipped: 0, unchanged: 0, added: 0, selected: 0, errors: ["หัวตารางไม่ครบหรือซ้ำ กรุณาใช้แบบฟอร์ม E3/E5"], warnings, summary };
  }
  const snapshotMap = new Map(roster.map(r => [r.student_code, r]));
  const savedMap = new Map(saved.map(r => [r.student_code, r]));
  const codes = new Set<string>(), seats = new Set<string>();
  let skipped = 0, unchanged = 0, added = 0, selected = 0;
  for (let line = 1; line < matrix.length; line++) {
    const cells = matrix[line] ?? [];
    if (!Array.isArray(cells) || !cells.some(c => asString(c))) { skipped++; continue; }
    const rawCode = cells[indexes[0]];
    if (typeof rawCode !== "string") {
      errors.push(`Excel แถว ${line + 1}: รหัสนักเรียนต้องกำหนดเป็นข้อความ (Text) เพื่อรักษาเลขศูนย์นำหน้า`); continue;
    }
    const read = (i: number) => asString(cells[indexes[i]]);
    const code = read(0), statusText = read(5), noteText = read(6);
    if (!statusText) {
      if (read(3) || read(4) || noteText) errors.push(`Excel แถว ${line + 1}: กรอกข้อมูลแล้วแต่ยังไม่เลือกสถานะ`);
      else skipped++;
      continue;
    }
    selected++;
    if (codes.has(code)) { errors.push(`Excel แถว ${line + 1}: รหัส ${code} ซ้ำในไฟล์`); continue; }
    codes.add(code);
    const status = readStatusThai(statusText);
    if (!status) { errors.push(`Excel แถว ${line + 1}: สถานะไม่ถูกต้อง (${statusText})`); continue; }
    const original = snapshotMap.get(code);
    const existing = savedMap.get(code);
    const name = read(1);
    if (original && cleanName(name) !== cleanName(original.snapshot_name)) {
      errors.push(`Excel แถว ${line + 1}: ชื่อไม่ตรงกับทะเบียนร่าง (${code})`); continue;
    }
    if (!original && existing && (existing.source_kind !== "new" || cleanName(name) !== cleanName(existing.student_name))) {
      errors.push(`Excel แถว ${line + 1}: ข้อมูลไม่ตรงกับทะเบียนเดิม (${code})`); continue;
    }
    if (!original && status !== "enrolled") { errors.push(`Excel แถว ${line + 1}: รหัสใหม่ต้องอยู่ในสถานะเข้าเรียน`); continue; }
    if (status === "graduated" && original?.source_grade !== "ม.6") {
      errors.push(`Excel แถว ${line + 1}: ให้สถานะสำเร็จการศึกษาได้เฉพาะ ม.6 เดิม`); continue;
    }
    if ((status === "not_continuing" || status === "transferred_out") && noteText.length < 10) {
      errors.push(`Excel แถว ${line + 1}: ไม่ศึกษาต่อ/ย้ายออกต้องมีหมายเหตุอย่างน้อย 10 ตัวอักษร`); continue;
    }
    const rawRoll = read(4);
    const roll = rawRoll ? /^\d{1,3}$/.test(rawRoll) ? Number(rawRoll) : Number.NaN : null;
    const enrolled = status === "enrolled";
    const row: PlacementInput = { studentCode: code, studentName: name, targetGrade: enrolled ? read(2) : null,
      targetRoom: enrolled ? read(3) : null, targetRollNo: enrolled ? roll : null, placementStatus: status, note: noteText || null };
    const checked = validatePlacementRows([row]);
    if (!checked.ok) { errors.push(`Excel แถว ${line + 1}: ${checked.message}`); continue; }
    if (!enrolled && (read(2) || read(3) || rawRoll)) {
      errors.push(`Excel แถว ${line + 1}: สถานะไม่เข้าเรียนต้องล้างชั้น/ห้อง/เลขที่ปีใหม่`); continue;
    }
    if (original && enrolled && row.targetGrade !== original.target_grade && noteText.length < 10) {
      errors.push(`Excel แถว ${line + 1}: การเปลี่ยนระดับชั้นนอกแผนต้องระบุเหตุผลอย่างน้อย 10 ตัวอักษร`); continue;
    }
    if (enrolled) {
      const seat = `${row.targetGrade}/${row.targetRoom}/${row.targetRollNo}`;
      if (seats.has(seat)) { errors.push(`Excel แถว ${line + 1}: ชั้น/ห้อง/เลขที่ ${seat} ซ้ำในไฟล์`); continue; }
      seats.add(seat);
    }
    if (existing && same(row, existing)) { unchanged++; continue; }
    if (!original && !existing) { added++; warnings.push(`พบรหัสนักเรียนเข้าใหม่ ${code} · ต้องตรวจสอบกับฝ่ายทะเบียนก่อนบันทึก`); }
    rows.push(row); summary[status]++;
  }
  // Compare proposed seats with currently saved seats, excluding rows explicitly being replaced.
  const changedCodes = new Set(rows.map(r => r.studentCode));
  const occupied = new Map<string, string>();
  for (const p of saved) {
    if (p.placement_status !== "enrolled" || changedCodes.has(p.student_code)) continue;
    occupied.set(`${p.target_grade}/${p.target_room}/${p.target_roll_no}`, p.student_code);
  }
  for (const row of rows) if (row.placementStatus === "enrolled") {
    const seat = `${row.targetGrade}/${row.targetRoom}/${row.targetRollNo}`;
    const other = occupied.get(seat);
    if (other) errors.push(`ชั้น/ห้อง/เลขที่ ${seat} มีนักเรียนรหัส ${other} ใช้อยู่ในทะเบียนร่างแล้ว`);
  }
  return { rows, skipped, unchanged, added, selected, errors: errors.slice(0, 150),
    warnings: warnings.slice(0, 30), summary };
}

/** Preview a tightly scoped exception group. This function never assigns rooms automatically. */
export function previewExceptionGroup(codes: string[], status: Exclude<PlacementStatus, "enrolled">,
  note: string, roster: RosterSnapshot[], saved: SavedPlacement[]): ImportReview {
  const errors: string[] = [], warnings: string[] = [], rows: PlacementInput[] = [], summary = emptySummary();
  const originalMap = new Map(roster.map(r => [r.student_code, r]));
  const savedMap = new Map(saved.map(r => [r.student_code, r]));
  const unique = [...new Set(codes)];
  if (!unique.length || unique.length > 500) errors.push("เลือกนักเรียนอย่างน้อย 1 คน และไม่เกิน 500 คนต่อกลุ่ม");
  if (note.trim().length < 10 || note.trim().length > 250) errors.push("ระบุเหตุผลจากฝ่ายทะเบียนอย่างน้อย 10 และไม่เกิน 250 ตัวอักษร");
  let unchanged = 0;
  for (const code of unique) {
    const student = originalMap.get(code);
    if (!student) { errors.push(`ไม่พบรหัส ${code} ในทะเบียนร่าง`); continue; }
    if (savedMap.has(code)) { warnings.push(`ข้าม ${code}: มีผลตัดสินใจเดิมแล้ว (แก้ไขผ่านรายคน/Excel)`); continue; }
    if (status === "graduated" && student.source_grade !== "ม.6") {
      errors.push(`นักเรียน ${code} ไม่ใช่ ม.6 เดิม ไม่อนุญาตให้บันทึกสำเร็จการศึกษา`); continue;
    }
    const row: PlacementInput = { studentCode: code, studentName: student.snapshot_name,
      targetGrade: null, targetRoom: null, targetRollNo: null, placementStatus: status, note: note.trim() };
    rows.push(row); summary[status]++;
  }
  const checked = rows.length ? validatePlacementRows(rows, 500) : { ok: true as const, rows };
  if (!checked.ok) errors.push(checked.message);
  return { rows, skipped: unique.length - rows.length, unchanged, added: 0, selected: unique.length,
    errors, warnings: warnings.slice(0, 30), summary };
}
export { placementLabel };
