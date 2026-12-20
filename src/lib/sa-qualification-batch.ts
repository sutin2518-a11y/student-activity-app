import { getQualificationOptions, type QualificationOption } from "@/lib/sa-teacher-qualification-options";
import { checkedQualificationPayload, type QualificationDraft, type QualificationRecord } from "@/lib/sa-teacher-qualifications";

export type QualificationPayload = ReturnType<typeof checkedQualificationPayload>;

export function normalizeQualificationCode(value: string): string {
  return value.normalize("NFC").trim().toLocaleUpperCase().replace(/[\s.\-–—_/]/g, "");
}

// The CKW2021 import used SS.B.T.C. / SS.A.T.C. (without the extra dot).
export function qualificationOptionStorageName(option: QualificationOption): string {
  if (option.code === "S.S.B.T.C.") return "SS.B.T.C.";
  if (option.code === "S.S.A.T.C.") return "SS.A.T.C.";
  if (/^(S\.S\.|R\.|S\.|C\.|A\.L\.|L\.T\.)/.test(option.code)) return option.code;
  return option.name;
}

function existingIsEquivalent(row: QualificationRecord, payload: QualificationPayload) {
  if (row.activity_type !== payload.activity_type) return false;
  // The CKW 2569 workbook has a historical single-cell value
  // "ผ่านการอบรมขั้นพื้นฐาน /ขั้นสูง/ขั้นผู้นำ". Do not duplicate its stages.
  if (row.activity_type === "ผู้บำเพ็ญประโยชน์") {
    const legacy = (row.qualification_name || "").replace(/\s+/g, "");
    const stages = ["ขั้นพื้นฐาน", "ขั้นสูง", "ขั้นผู้นำ"];
    if (stages.every((stage) => legacy.includes(stage)) &&
        stages.some((stage) => payload.qualification_name === `ผ่านการอบรม${stage}`)) {
      return true;
    }
  }
  const candidateNames = [payload.qualification_name, payload.qualification_level || ""]
    .map(normalizeQualificationCode).filter(Boolean);
  const rowNames = [row.qualification_name, row.qualification_level || ""]
    .map(normalizeQualificationCode).filter(Boolean);
  if (!candidateNames.some((n) => rowNames.includes(n))) return false;
  const sameDocument = (row.certificate_no || "") === (payload.certificate_no || "") &&
    (row.issued_on || "") === (payload.issued_on || "");
  const historicalUnspecified = !row.certificate_no && !row.issued_on;
  return sameDocument || historicalUnspecified;
}

export type BatchInput = {
  draft: QualificationDraft;
  selectedCodes: string[];
  otherQualification: string;
  specialCourses: string[];
  existingRows: QualificationRecord[];
};

export function makeQualificationBatch(input: BatchInput): {
  payloads: QualificationPayload[];
  skippedDuplicates: number;
  noQualificationSelected: boolean;
} {
  const { draft, selectedCodes, otherQualification, specialCourses, existingRows } = input;
  const options = getQualificationOptions(draft.activity_type);
  if (!options.length) throw Error("กรุณาเลือกประเภทกิจกรรมก่อนเลือกวุฒิ");
  const codes = [...new Set(selectedCodes)];
  const specialNames = [...new Set(specialCourses.map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean))];
  const noneSelected = codes.includes("NO_QUALIFICATION");
  if (noneSelected) {
    if (codes.length !== 1 || specialNames.length) {
      throw Error("ไม่สามารถเลือก 'ไม่มีวุฒิ' ร่วมกับวุฒิหรือหลักสูตรอื่นได้");
    }
    return { payloads: [], skippedDuplicates: 0, noQualificationSelected: true };
  }
  const payloads: QualificationPayload[] = [];
  let skippedDuplicates = 0;
  const pushOne = (name: string, level: string) => {
    const record = checkedQualificationPayload({ ...draft, qualification_name: name, qualification_level: level });
    const repeatedInBatch = payloads.some((p) =>
      p.activity_type === record.activity_type &&
      normalizeQualificationCode(p.qualification_name) === normalizeQualificationCode(record.qualification_name)
    );
    if (repeatedInBatch || existingRows.some((r) => existingIsEquivalent(r, record))) {
      skippedDuplicates++;
      return;
    }
    payloads.push(record);
  };
  for (const code of codes) {
    const option = options.find((o) => o.code === code);
    if (!option || option.kind === "none") throw Error("รายการวุฒิที่เลือกไม่ถูกต้อง");
    if (option.kind === "other") {
      const custom = otherQualification.trim();
      if (custom.length < 2) throw Error("กรุณาระบุชื่อวุฒิอื่น ๆ");
      pushOne(custom, "อื่น ๆ");
    } else {
      pushOne(qualificationOptionStorageName(option), option.code);
    }
  }
  for (const special of specialNames) pushOne(special, "หลักสูตรพิเศษ");
  if (!codes.length && !specialNames.length) throw Error("กรุณาเลือกวุฒิหรือหลักสูตรพิเศษอย่างน้อย 1 รายการ");
  return { payloads, skippedDuplicates, noQualificationSelected: false };
}
