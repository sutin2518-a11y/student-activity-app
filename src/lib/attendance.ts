// SA-38B.3A: retire unscoped browser queries. Restore via a verified student API in SA-39.
export async function getStudentAttendanceSummary(_studentKey: string, _activityType: "CLUB" | "UNIFORM"): Promise<never> {
  throw new Error("ยังไม่เปิดระบบสรุปการเข้าเรียนรายบุคคล");
}
