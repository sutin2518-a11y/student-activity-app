/** SA-49.4E3: validate draft-only year-room placements; NEVER mutate active student master. */
export type PlacementStatus = "enrolled" | "not_continuing" | "transferred_out" | "graduated";
export type PlacementInput = {
  studentCode: string;
  studentName: string;
  targetGrade: string | null;
  targetRoom: string | null;
  targetRollNo: number | null;
  placementStatus: PlacementStatus;
  note: string | null;
};
export const YEAR_GRADES = ["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"] as const;
export const PLACEMENT_STATUSES: PlacementStatus[] = ["enrolled", "not_continuing", "transferred_out", "graduated"];
const codePattern = /^\d{4,12}$/;
const roomPattern = /^[\p{L}\p{N}/._-]{1,24}$/u;
const own = (x: object, k: string) => Object.prototype.hasOwnProperty.call(x, k);
const clean = (v: unknown) => typeof v === "string" ? v.trim() : "";

export function validatePlacementRows(value: unknown, maxRows = 200):
  | { ok: true; rows: PlacementInput[] }
  | { ok: false; message: string } {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxRows) {
    return { ok: false, message: `กรุณาระบุข้อมูล 1–${maxRows} รายการต่อชุด` };
  }
  const rows: PlacementInput[] = [];
  const codes = new Set<string>();
  const seats = new Set<string>();
  for (let i = 0; i < value.length; i++) {
    const row = value[i];
    const line = i + 1;
    if (!row || typeof row !== "object" || Array.isArray(row)) return { ok: false, message: `รายการ ${line}: รูปแบบไม่ถูกต้อง` };
    const x = row as Record<string, unknown>;
    if (Object.keys(x).length !== 7 || !["studentCode", "studentName", "targetGrade", "targetRoom", "targetRollNo", "placementStatus", "note"].every(key => own(x, key))) {
      return { ok: false, message: `รายการ ${line}: พบช่องข้อมูลไม่ตรงกับแบบฟอร์ม` };
    }
    const code = clean(x.studentCode), name = clean(x.studentName), status = x.placementStatus;
    const grade = x.targetGrade === null ? null : clean(x.targetGrade);
    const room = x.targetRoom === null ? null : clean(x.targetRoom);
    const roll = x.targetRollNo;
    const note = x.note === null ? null : clean(x.note);
    if (!codePattern.test(code) || name.length < 2 || name.length > 200 || /[\r\n\t]/.test(name)) return { ok: false, message: `รายการ ${line}: รหัสนักเรียนหรือชื่อไม่ถูกต้อง (ตรวจเลขศูนย์นำหน้าด้วย)` };
    if (codes.has(code)) return { ok: false, message: `รายการ ${line}: รหัสนักเรียน ${code} ซ้ำในไฟล์` };
    codes.add(code);
    if (!PLACEMENT_STATUSES.includes(status as PlacementStatus)) return { ok: false, message: `รายการ ${line}: สถานะไม่ถูกต้อง` };
    if (note !== null && (note.length > 250 || /[\r\n\t]/.test(note))) return { ok: false, message: `รายการ ${line}: หมายเหตุยาวหรือรูปแบบไม่ถูกต้อง` };
    if (status === "enrolled") {
      if (!YEAR_GRADES.includes(grade as typeof YEAR_GRADES[number]) || !room || !roomPattern.test(room) ||
        !Number.isSafeInteger(roll) || (roll as number) < 1 || (roll as number) > 150) {
        return { ok: false, message: `รายการ ${line}: ผู้เข้าเรียนต้องมีระดับชั้น ห้อง และเลขที่ 1–150` };
      }
      const seat = `${grade}/${room}/${roll}`;
      if (seats.has(seat)) return { ok: false, message: `รายการ ${line}: ชั้น–ห้อง–เลขที่ ${seat} ซ้ำในไฟล์` };
      seats.add(seat);
    } else if (grade !== null || room !== null || roll !== null) {
      return { ok: false, message: `รายการ ${line}: ผู้ไม่เข้าเรียน/จบการศึกษา ต้องเว้นชั้น ห้อง และเลขที่ปีใหม่` };
    }
    rows.push({ studentCode: code, studentName: name, targetGrade: grade, targetRoom: room,
      targetRollNo: roll as number | null, placementStatus: status as PlacementStatus, note });
  }
  return { ok: true, rows };
}

export const placementLabel: Record<PlacementStatus, string> = {
  enrolled: "เข้าเรียน", not_continuing: "ไม่ศึกษาต่อ", transferred_out: "ย้ายออก", graduated: "สำเร็จการศึกษา",
};
export function readStatusThai(value: unknown): PlacementStatus | null {
  const key = clean(value);
  if (key === "เข้าเรียน" || key === "enrolled") return "enrolled";
  if (key === "ไม่ศึกษาต่อ" || key === "not_continuing") return "not_continuing";
  if (key === "ย้ายออก" || key === "transferred_out") return "transferred_out";
  if (key === "สำเร็จการศึกษา" || key === "graduated") return "graduated";
  return null;
}
