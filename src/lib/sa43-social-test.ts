// SA-43T.1: a pure, in-memory social-activity sandbox.
// NEVER import the production social-activity API or write a Supabase record here.
import { testProfiles } from "@/lib/sa-student-test";

export type DemoProfile = { id: string; name: string; grade: string; room: string };
export type DemoKind = "NORMAL" | "SPECIAL";
export type DemoScope = "INDIVIDUAL" | "ROOM" | "JUNIOR" | "SENIOR" | "ALL";
export type DemoStatus = "PENDING" | "APPROVED" | "REJECTED";
export type DemoActor = "teacher" | "admin";
export type DemoEvent = {
  id: string;
  source: "STUDENT" | "TEACHER" | "ADMIN";
  activityName: string;
  date: string;
  kind: DemoKind;
  scope: DemoScope;
  grade?: string;
  room?: string;
  requestedMinutes: number;
  approvedMinutes: number;
  status: DemoStatus;
  participants: { studentId: string; participated: boolean }[];
  note: string;
  revision: number;
};
export type DemoState = { nextId: number; events: DemoEvent[] };
export type DemoForm = { activityName: string; date: string; hours: number; minutes: number; note: string };
export type DemoResult = { ok: true; state: DemoState; message: string } | { ok: false; state: DemoState; message: string };
export type DemoTotals = { normalMinutes: number; specialMinutes: number; totalMinutes: number; pending: number; rejected: number; approved: number; absent: number };

// The four existing SA-40T identities, plus two sandbox-only classmates to test absences.
// All are synthetic, and none is a row in the school's student_database.
export const demoProfiles: DemoProfile[] = [
  ...testProfiles.map(p => ({ id: p.id, name: p.name, grade: p.grade, room: p.room })),
  { id: "TEST005", name: "นักเรียนทดสอบ 05", grade: "ม.1", room: "1" },
  { id: "TEST006", name: "นักเรียนทดสอบ 06", grade: "ม.4", room: "1" },
];
export const teacherDemoRoom = { grade: "ม.1", room: "1" } as const;
export const initialDemoState = (): DemoState => ({ nextId: 1, events: [] });
const fail = (state: DemoState, message: string): DemoResult => ({ ok: false, state, message });
const ok = (state: DemoState, message: string): DemoResult => ({ ok: true, state, message });
const clean = (v: string) => v.trim().replace(/\s+/g, " ");

function minutes(form: DemoForm, currentDate: string): number | null {
  const { date, hours, minutes } = form;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "2026-05-01" || date > "2027-04-30" || date > currentDate) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 24 || minutes < 0 || minutes >= 60) return null;
  const result = hours * 60 + minutes;
  return result > 0 && result <= 1440 ? result : null;
}
function validForm(form: DemoForm, currentDate: string) {
  if (clean(form.activityName).length < 2 || clean(form.activityName).length > 200 || form.note.length > 2000) return false;
  return minutes(form, currentDate) !== null;
}
function append(state: DemoState, event: Omit<DemoEvent, "id" | "revision">): DemoState {
  return { nextId: state.nextId + 1, events: [...state.events, { ...event, id: `DEMO-SA43-${String(state.nextId).padStart(4, "0")}`, revision: 0 }] };
}
export function groupRoster(scope: DemoScope, grade?: string, room?: string): DemoProfile[] {
  if (scope === "ROOM") return demoProfiles.filter(p => p.grade === grade && p.room === room);
  if (scope === "JUNIOR") return demoProfiles.filter(p => ["ม.1", "ม.2", "ม.3"].includes(p.grade));
  if (scope === "SENIOR") return demoProfiles.filter(p => ["ม.4", "ม.5", "ม.6"].includes(p.grade));
  if (scope === "ALL") return [...demoProfiles];
  return [];
}
export function submitDemoStudent(state: DemoState, studentId: string, form: DemoForm, currentDate: string): DemoResult {
  if (!demoProfiles.some(p => p.id === studentId)) return fail(state, "ไม่พบนักเรียนจำลอง");
  if (!validForm(form, currentDate)) return fail(state, "ตรวจสอบชื่อกิจกรรม วันที่ และจำนวนเวลา (ปีการศึกษา 2569)");
  const name = clean(form.activityName);
  if (state.events.some(e => e.source === "STUDENT" && e.date === form.date && e.activityName === name &&
      e.participants.some(p => p.studentId === studentId) && e.status !== "REJECTED"))
    return fail(state, "เคยส่งกิจกรรมจำลองนี้แล้ว ไม่สร้างรายการซ้ำ");
  const time = minutes(form, currentDate)!;
  return ok(append(state, { source: "STUDENT", activityName: name, date: form.date,
    kind: "NORMAL", scope: "INDIVIDUAL", requestedMinutes: time, approvedMinutes: 0,
    status: "PENDING", participants: [{ studentId, participated: true }], note: form.note }),
  "ส่งคำขอจำลองแล้ว (ยังไม่คิดชั่วโมง)");
}
export function submitDemoGroup(state: DemoState, role: DemoActor, scope: DemoScope, grade: string, room: string,
  presentIds: string[], form: DemoForm, kind: DemoKind, currentDate: string): DemoResult {
  if (scope === "INDIVIDUAL" || (role === "teacher" && (scope !== "ROOM" || grade !== teacherDemoRoom.grade || room !== teacherDemoRoom.room)))
    return fail(state, "สิทธิ์จำลองครูจำกัดเฉพาะห้อง ม.1/1; กิจกรรมหลายห้องใช้โหมดแอดมิน");
  if (!validForm(form, currentDate)) return fail(state, "ตรวจสอบชื่อกิจกรรม วันที่ และจำนวนเวลา");
  const roster = groupRoster(scope, grade, room), available = new Set(roster.map(p => p.id));
  const present = new Set(presentIds);
  if (!roster.length || !present.size || present.size !== presentIds.length || [...present].some(id => !available.has(id)))
    return fail(state, "รายชื่อผู้เข้าร่วมไม่ถูกต้อง ต้องมีอย่างน้อย 1 คนและไม่มีรหัสซ้ำ");
  const name = clean(form.activityName);
  if (state.events.some(e => e.source !== "STUDENT" && e.status === "APPROVED" && e.date === form.date &&
      e.activityName === name && e.scope === scope && e.grade === (scope === "ROOM" ? grade : undefined) &&
      e.room === (scope === "ROOM" ? room : undefined)))
    return fail(state, "กิจกรรมกลุ่มวันนี้ถูกบันทึกแล้ว กรุณาแก้ไขรายการเดิมแทน");
  const time = minutes(form, currentDate)!;
  return ok(append(state, { source: role === "admin" ? "ADMIN" : "TEACHER", activityName: name, date: form.date,
    kind, scope, grade: scope === "ROOM" ? grade : undefined, room: scope === "ROOM" ? room : undefined,
    requestedMinutes: time, approvedMinutes: time, status: "APPROVED",
    participants: roster.map(p => ({ studentId: p.id, participated: present.has(p.id) })), note: form.note }),
  `บันทึกกิจกรรมจำลอง ${roster.length} คน (เข้าร่วม ${present.size} คน) ไม่มีการเขียนฐานจริง`);
}
export function reviewDemoStudent(state: DemoState, role: DemoActor, eventId: string, decision: "APPROVED" | "REJECTED", approvedMinutes?: number): DemoResult {
  const event = state.events.find(e => e.id === eventId);
  if (!event || event.source !== "STUDENT" || event.status !== "PENDING") return fail(state, "ไม่พบคำขอรอตรวจ หรือรายการถูกดำเนินการแล้ว");
  const student = demoProfiles.find(p => p.id === event.participants[0]?.studentId);
  if (role === "teacher" && (student?.grade !== teacherDemoRoom.grade || student?.room !== teacherDemoRoom.room))
    return fail(state, "ครูจำลองไม่มีสิทธิ์อนุมัตินักเรียนต่างห้อง");
  const time = decision === "REJECTED" ? 0 : (approvedMinutes ?? event.requestedMinutes);
  if (!Number.isSafeInteger(time) || time < 0 || time > event.requestedMinutes) return fail(state, "เวลารับรองต้องไม่เกินเวลาที่นักเรียนขอ");
  return ok({ ...state, events: state.events.map(e => e.id === eventId ? { ...e, status: decision, approvedMinutes: time, revision: e.revision + 1 } : e) },
    decision === "APPROVED" ? "รับรองชั่วโมงจำลองแล้ว" : "ไม่อนุมัติรายการจำลองแล้ว");
}
export function reviseDemoGroup(state: DemoState, role: DemoActor, eventId: string, presentIds: string[]): DemoResult {
  const event = state.events.find(e => e.id === eventId);
  if (!event || event.source === "STUDENT" || event.status !== "APPROVED") return fail(state, "ไม่พบกิจกรรมกลุ่มที่แก้ไขได้");
  if (role === "teacher" && (event.scope !== "ROOM" || event.grade !== teacherDemoRoom.grade || event.room !== teacherDemoRoom.room))
    return fail(state, "ครูจำลองไม่มีสิทธิ์แก้ไขกิจกรรมนอกห้อง");
  const allowed = new Set(event.participants.map(p => p.studentId)), present = new Set(presentIds);
  if (!present.size || present.size !== presentIds.length || [...present].some(id => !allowed.has(id)))
    return fail(state, "รายชื่อแก้ไขไม่ถูกต้อง");
  return ok({ ...state, events: state.events.map(e => e.id === eventId ? { ...e,
    participants: e.participants.map(p => ({ ...p, participated: present.has(p.studentId) })), revision: e.revision + 1 } : e) },
    "อัปเดตผู้เข้าร่วมจำลองแล้ว ชั่วโมงคำนวณใหม่โดยไม่สร้างรายการซ้ำ");
}
export function cancelDemoGroup(state: DemoState, eventId: string): DemoResult {
  const event = state.events.find(e => e.id === eventId);
  if (!event || event.source === "STUDENT" || event.status !== "APPROVED") return fail(state, "ไม่พบกิจกรรมกลุ่มสำหรับยกเลิก");
  return ok({ ...state, events: state.events.map(e => e.id === eventId ? { ...e, status: "REJECTED", approvedMinutes: 0, revision: e.revision + 1 } : e) },
    "ยกเลิกกิจกรรมจำลองแล้ว ข้อมูลยังปรากฏในประวัติ");
}
export function demoTotals(state: DemoState, studentId: string): DemoTotals {
  const totals: DemoTotals = { normalMinutes: 0, specialMinutes: 0, totalMinutes: 0, pending: 0, rejected: 0, approved: 0, absent: 0 };
  for (const e of state.events) {
    const person = e.participants.find(p => p.studentId === studentId);
    if (!person) continue;
    if (e.status === "PENDING") { totals.pending++; continue; }
    if (e.status === "REJECTED") { totals.rejected++; continue; }
    if (!person.participated) { totals.absent++; continue; }
    totals.approved++;
    if (e.kind === "SPECIAL") totals.specialMinutes += e.approvedMinutes;
    else totals.normalMinutes += e.approvedMinutes;
  }
  totals.totalMinutes = totals.normalMinutes + totals.specialMinutes;
  return totals;
}
