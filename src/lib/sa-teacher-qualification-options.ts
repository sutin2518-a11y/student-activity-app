/**
 * SA-41A | Official qualification option catalogue for uniformed-activity teachers.
 *
 * Use as the source for the activity-filtered multi-select dropdown in
 * TeacherQualificationsClient.tsx.
 *
 * Storage convention:
 * - qualification_level = option.code
 * - qualification_name = option.name
 * - one selected qualification = one row in sa_teacher_qualifications_41a
 * - "อื่น ๆ" requires a custom qualification_name
 * - "ไม่มีวุฒิ" is mutually exclusive with other options for the same activity
 *
 * Scout nomenclature cross-checked against:
 * - National Scout Organization of Thailand, Scout administration/training rules
 * - NSOT service qualification categories
 *
 * Red Cross course titles and durations cross-checked against Ministry of Education
 * and provincial education office documents. User-supplied form wording remains
 * the controlling school-specific list.
 * Guide levels are sourced from the actual 2569 CKW workbook, column U,
 * not inferred from a generic "ผู้บำเพ็ญประโยชน์" label.
 */

export type QualificationOption = {
  code: string;
  name: string;
  label: string;
  kind?: "qualification" | "none" | "other";
};

const SCOUT_OPTIONS: QualificationOption[] = [
  {
    code: "S.S.B.T.C.",
    name: "ผ่านการฝึกอบรมวิชาผู้กำกับลูกเสือสามัญรุ่นใหญ่ ขั้นความรู้เบื้องต้น",
    label: "S.S.B.T.C. — ลูกเสือสามัญรุ่นใหญ่ ขั้นความรู้เบื้องต้น",
  },
  {
    code: "S.S.A.T.C.",
    name: "ผ่านการฝึกอบรมวิชาผู้กำกับลูกเสือสามัญรุ่นใหญ่ ขั้นความรู้ชั้นสูง",
    label: "S.S.A.T.C. — ลูกเสือสามัญรุ่นใหญ่ ขั้นความรู้ชั้นสูง",
  },
  {
    code: "S.S.W.B.",
    name: "ผ่านขั้นปฏิบัติการและประเมินผล และได้รับคุณวุฒิวูดแบดจ์ 2 ท่อน ประเภทสามัญรุ่นใหญ่",
    label: "S.S.W.B. — วูดแบดจ์ 2 ท่อน ประเภทสามัญรุ่นใหญ่",
  },
  {
    code: "R.B.T.C.",
    name: "ผ่านการฝึกอบรมวิชาผู้กำกับลูกเสือวิสามัญ ขั้นความรู้เบื้องต้น",
    label: "R.B.T.C. — ลูกเสือวิสามัญ ขั้นความรู้เบื้องต้น",
  },
  {
    code: "R.A.T.C.",
    name: "ผ่านการฝึกอบรมวิชาผู้กำกับลูกเสือวิสามัญ ขั้นความรู้ชั้นสูง",
    label: "R.A.T.C. — ลูกเสือวิสามัญ ขั้นความรู้ชั้นสูง",
  },
  {
    code: "R.W.B.",
    name: "ผ่านขั้นปฏิบัติการและประเมินผล และได้รับคุณวุฒิวูดแบดจ์ 2 ท่อน ประเภทวิสามัญ",
    label: "R.W.B. — วูดแบดจ์ 2 ท่อน ประเภทวิสามัญ",
  },
  {
    code: "A.L.T.C.",
    name: "ผ่านหลักสูตรผู้ช่วยหัวหน้าผู้ให้การฝึกอบรมผู้กำกับลูกเสือ (Assistant Leader Trainers Course)",
    label: "A.L.T.C. — หลักสูตรผู้ช่วยหัวหน้าผู้ให้การฝึกอบรม",
  },
  {
    code: "A.L.T.",
    name: "ได้รับแต่งตั้งให้มีคุณวุฒิผู้ช่วยหัวหน้าผู้ให้การฝึกอบรมผู้กำกับลูกเสือ และมีสิทธิประดับวูดแบดจ์ 3 ท่อน",
    label: "A.L.T. — ได้รับแต่งตั้งคุณวุฒิและวูดแบดจ์ 3 ท่อน",
  },
  {
    code: "L.T.C.",
    name: "ผ่านหลักสูตรหัวหน้าผู้ให้การฝึกอบรมผู้กำกับลูกเสือ (Leader Trainers Course)",
    label: "L.T.C. — หลักสูตรหัวหน้าผู้ให้การฝึกอบรม",
  },
  {
    code: "L.T.",
    name: "ได้รับแต่งตั้งให้มีคุณวุฒิหัวหน้าผู้ให้การฝึกอบรมผู้กำกับลูกเสือ และมีสิทธิประดับวูดแบดจ์ 4 ท่อน",
    label: "L.T. — ได้รับแต่งตั้งคุณวุฒิและวูดแบดจ์ 4 ท่อน",
  },
];

const RED_CROSS_OPTIONS: QualificationOption[] = [
  {
    code: "YOUTH_RED_CROSS_ADMIN",
    name: "ผู้บริหารงานยุวกาชาด",
    label: "ผู้บริหารงานยุวกาชาด (อบรม 5 วัน 4 คืน)",
  },
  {
    code: "YOUTH_RED_CROSS_LEADER",
    name: "ผู้นำยุวกาชาด",
    label: "ผู้นำยุวกาชาด (อบรม 6 วัน 5 คืน)",
  },
  {
    code: "YOUTH_RED_CROSS_TEACHER",
    name: "ครูผู้สอนกิจกรรมยุวกาชาด",
    label: "ครูผู้สอนกิจกรรมยุวกาชาด (อบรม 3 วัน ไม่พักค้าง)",
  },
  {
    code: "YOUTH_RED_CROSS_TRAINER",
    name: "ผู้ให้การอบรมเจ้าหน้าที่และผู้บังคับบัญชายุวกาชาด",
    label: "ผู้ให้การอบรมเจ้าหน้าที่และผู้บังคับบัญชายุวกาชาด (อบรม 7 วัน 6 คืน)",
  },
  {
    code: "YOUTH_RED_CROSS_TRAINING_DIRECTOR",
    name: "ผู้อำนวยการฝึกอบรมยุวกาชาด",
    label: "ผู้อำนวยการฝึกอบรมยุวกาชาด (อบรม 5 วัน 4 คืน)",
  },
];

// School source: CKW2021(2), worksheet "ครูกิจกรรมเครื่องแบบ 22569", column U.
// These are the actual training stages recorded for school Guide leaders.
// One historical row combines all three stages; preserve it as imported.
const BENEFIT_GUIDE_OPTIONS: QualificationOption[] = [
  {
    code: "BENEFIT_GUIDE_BASIC",
    name: "ผ่านการอบรมขั้นพื้นฐาน",
    label: "ผู้บำเพ็ญประโยชน์ — ผ่านการอบรมขั้นพื้นฐาน",
  },
  {
    code: "BENEFIT_GUIDE_ADVANCED",
    name: "ผ่านการอบรมขั้นสูง",
    label: "ผู้บำเพ็ญประโยชน์ — ผ่านการอบรมขั้นสูง",
  },
  {
    code: "BENEFIT_GUIDE_LEADER",
    name: "ผ่านการอบรมขั้นผู้นำ",
    label: "ผู้บำเพ็ญประโยชน์ — ผ่านการอบรมขั้นผู้นำ",
  },
];

const COMMON_OPTIONS: QualificationOption[] = [
  { code: "NO_QUALIFICATION", name: "ไม่มีวุฒิ", label: "ไม่มีวุฒิ", kind: "none" },
  { code: "OTHER", name: "อื่น ๆ", label: "อื่น ๆ (ระบุชื่อวุฒิ)", kind: "other" },
];

/**
 * Scout leader course qualifications are classified by Scout section/age group,
 * not by the gender of the troop. The school may therefore use the same choices
 * for ลูกเสือ and เนตรนารี.
 */
export const QUALIFICATION_OPTIONS_BY_ACTIVITY: Record<string, QualificationOption[]> = {
  ลูกเสือ: [...SCOUT_OPTIONS, ...COMMON_OPTIONS],
  เนตรนารี: [...SCOUT_OPTIONS, ...COMMON_OPTIONS],
  ยุวกาชาด: [...RED_CROSS_OPTIONS, ...COMMON_OPTIONS],
  ผู้บำเพ็ญประโยชน์: [...BENEFIT_GUIDE_OPTIONS, ...COMMON_OPTIONS],
};

/**
 * Suggested special-course names found in provincial education information.
 * Keep free-text entry enabled because special courses are not a closed national list.
 */
export const SPECIAL_COURSE_SUGGESTIONS_BY_ACTIVITY: Record<string, string[]> = {
  ลูกเสือ: [
    "ลูกเสือช่อสะอาด",
    "บุกเบิก",
    "แผนที่และเข็มทิศ",
    "ระเบียบแถว",
    "การบันเทิงในกองลูกเสือ",
  ],
  เนตรนารี: [
    "ลูกเสือช่อสะอาด",
    "บุกเบิก",
    "แผนที่และเข็มทิศ",
    "ระเบียบแถว",
    "การบันเทิงในกองลูกเสือ",
  ],
  ยุวกาชาด: [
    "ปฐมพยาบาล",
    "ยุวกาชาดด้านนันทนาการ",
    "ระเบียบแถวยุวกาชาด",
    "ยุวกาชาดด้านการประชาสัมพันธ์",
  ],
  ผู้บำเพ็ญประโยชน์: [],
};

export const SPECIAL_COURSE_SECTION = {
  title: "หลักสูตรพิเศษที่ได้รับ",
  description: "เลือกจากรายการแนะนำหรือพิมพ์เพิ่มได้ และบันทึกแยกได้หลายหลักสูตร",
  allowMultiple: true,
  suggestionsByActivity: SPECIAL_COURSE_SUGGESTIONS_BY_ACTIVITY,
} as const;

export function getQualificationOptions(activityType: string): QualificationOption[] {
  return QUALIFICATION_OPTIONS_BY_ACTIVITY[activityType] ?? [];
}

export function isExclusiveQualificationOption(option: QualificationOption): boolean {
  return option.kind === "none";
}
