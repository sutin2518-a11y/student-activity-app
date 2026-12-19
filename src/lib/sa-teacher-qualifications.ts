// SA-41A.09.07: Pure UI validation. RLS is the authority for data access.
export const UNIFORM_QUALIFICATION_ACTIVITIES = [
  "ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์",
] as const;

export type QualificationRecord = {
  id: string;
  teacher_id: number;
  activity_type: string;
  qualification_name: string;
  qualification_level: string | null;
  issued_on: string | null;
  issued_by: string | null;
  certificate_no: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};
export type QualificationDraft = {
  activity_type: string;
  qualification_name: string;
  qualification_level: string;
  issued_on: string;
  issued_by: string;
  certificate_no: string;
  notes: string;
};

export const blankQualification = (): QualificationDraft => ({
  activity_type: "", qualification_name: "", qualification_level: "",
  issued_on: "", issued_by: "", certificate_no: "", notes: "",
});

export function draftFromRecord(row: QualificationRecord): QualificationDraft {
  return {
    activity_type: row.activity_type,
    qualification_name: row.qualification_name,
    qualification_level: row.qualification_level ?? "",
    issued_on: row.issued_on ?? "",
    issued_by: row.issued_by ?? "",
    certificate_no: row.certificate_no ?? "",
    notes: row.notes ?? "",
  };
}

function validCalendarDate(ymd: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const date = new Date(`${ymd}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === ymd;
}

export function checkedQualificationPayload(draft: QualificationDraft) {
  const activity_type = draft.activity_type.trim();
  const qualification_name = draft.qualification_name.trim().replace(/\s+/g, " ");
  if (!UNIFORM_QUALIFICATION_ACTIVITIES.some(a => a === activity_type)) {
    throw Error("กรุณาเลือกประเภทกิจกรรมให้ถูกต้อง");
  }
  if (qualification_name.length < 2 || qualification_name.length > 300) {
    throw Error("กรุณาระบุชื่อวุฒิ 2–300 ตัวอักษร");
  }
  if (draft.issued_on && !validCalendarDate(draft.issued_on)) {
    throw Error("วันที่ได้รับวุฒิไม่ถูกต้อง");
  }
  const limits = {qualification_level: 150, issued_by: 250, certificate_no: 100, notes: 2000};
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    if (draft[key].trim().length > limits[key]) throw Error(`ข้อมูลช่อง ${key} ยาวเกินกำหนด`);
  }
  return {
    activity_type,
    qualification_name,
    qualification_level: draft.qualification_level.trim() || null,
    issued_on: draft.issued_on || null,
    issued_by: draft.issued_by.trim() || null,
    certificate_no: draft.certificate_no.trim() || null,
    notes: draft.notes.trim() || null,
  };
}

export function hasDuplicateQualification(
  rows: QualificationRecord[],
  record: ReturnType<typeof checkedQualificationPayload>,
  editingId: string | null,
) {
  const norm = (s: string | null) => (s ?? "").normalize("NFC").trim().toLocaleLowerCase();
  return rows.some(row =>
    row.id !== editingId &&
    norm(row.activity_type) === norm(record.activity_type) &&
    norm(row.qualification_name) === norm(record.qualification_name) &&
    norm(row.certificate_no) === norm(record.certificate_no) &&
    (row.issued_on ?? "") === (record.issued_on ?? ""),
  );
}
