import type {QualificationRecord} from "@/lib/sa-teacher-qualifications";

export type StaffRef = {id: string; full_name: string; department: string; email: string};
export type UniformAssignmentRef = {master_teacher_id: string | number | null; activity_name: string; assignment_role: string; is_active: boolean};
export type TeacherQualificationSummary = {
  id: string;
  name: string;
  activities: string[];
  count: number;
  latest: QualificationRecord | null;
  qualified: boolean;
};
export const QUALIFICATION_ACTIVITY_COLORS: Record<string, string> = {
  "ลูกเสือ": "#16a34a",
  "เนตรนารี": "#2563eb",
  "ยุวกาชาด": "#f97316",
  "ผู้บำเพ็ญประโยชน์": "#eab308",
  "อื่น ๆ": "#8b5cf6",
};
export function getQualificationDashboard(teachers: StaffRef[], qualifications: QualificationRecord[], assignments: UniformAssignmentRef[]) {
  const known = new Set(teachers.map(t => t.id));
  const byTeacher = new Map<string, QualificationRecord[]>();
  const activityCounts = new Map<string, number>();
  for (const record of qualifications) {
    const key = String(record.teacher_id);
    if (!known.has(key)) continue;
    if (!byTeacher.has(key)) byTeacher.set(key, []);
    byTeacher.get(key)!.push(record);
    const type = QUALIFICATION_ACTIVITY_COLORS[record.activity_type] ? record.activity_type : "อื่น ๆ";
    activityCounts.set(type, (activityCounts.get(type) || 0) + 1);
  }
  const assignmentMap = new Map<string, Set<string>>();
  for (const assignment of assignments) {
    const id = String(assignment.master_teacher_id ?? "");
    if (!known.has(id) || !assignment.is_active || assignment.assignment_role !== "TEACHER") continue;
    if (!assignmentMap.has(id)) assignmentMap.set(id, new Set());
    assignmentMap.get(id)!.add(assignment.activity_name);
  }
  const summaries: TeacherQualificationSummary[] = teachers.map(teacher => {
    const records = byTeacher.get(teacher.id) || [];
    const latest = [...records].sort((a,b) => (b.issued_on || b.created_at || "").localeCompare(a.issued_on || a.created_at || ""))[0] || null;
    return {id: teacher.id, name: teacher.full_name, activities: [...(assignmentMap.get(teacher.id) || [])], count: records.length, latest, qualified: records.length > 0};
  });
  const qualifiedCount = summaries.filter(x => x.qualified).length;
  return {
    summaries,
    teacherCount: teachers.length,
    qualifiedCount,
    missingCount: teachers.length - qualifiedCount,
    qualificationCount: summaries.reduce((n, s) => n + s.count, 0),
    percent: teachers.length ? Math.round(qualifiedCount / teachers.length * 1000) / 10 : 0,
    activityCounts: [...activityCounts.entries()].map(([name, count]) => ({name, count, color: QUALIFICATION_ACTIVITY_COLORS[name]})),
  };
}
