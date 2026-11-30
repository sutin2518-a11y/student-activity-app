/**
 * Display-only schedule state. No database writes, no official-result updates.
 * All numbers below are estimates for a small home-page indicator, NOT rules
 * of play or assertions that referees have started/ended the fixture.
 */
export type ScheduledMatchPhase = "finished" | "excluded" | "time_window" | "awaiting_result" | "upcoming" | "session";

export type SchedulePhaseInput = {
  status: string;
  startMs: number;
  nowMs: number;
  sportName: string;
  isSession?: boolean;
  teamA?: string | null;
  teamB?: string | null;
};

export function estimatedScheduleMinutes(sport: string): number {
  if (/ฟุตบอล/i.test(sport)) return 80;
  if (/ฟุตซอล/i.test(sport)) return 65;
  if (/บาสเกต/i.test(sport)) return 90;
  if (/วอลเลย์/i.test(sport)) return 120;
  if (/ตะกร้อ/i.test(sport)) return 90;
  if (/มวย/i.test(sport)) return 60;
  if (/อีสปอร์ต|e-?sport|rov/i.test(sport)) return 110;
  if (/เทเบิลเทนนิส|ปิงปอง|เปตอง/i.test(sport)) return 75;
  return 90;
}

const unresolved = /(?:รอ(?:คู่แข่งขัน|ระบุ|ผล|ทีม)|ผู้ชนะ(?:คู่|จาก)|ชนะบาย|\bbye\b|\btbd\b)/i;

export function deriveScheduledMatchPhase(input: SchedulePhaseInput): ScheduledMatchPhase {
  const status = input.status.toLowerCase();
  // Actual recorded results are always authoritative, regardless of the clock.
  if (status === "completed" || status === "finished") return "finished";
  if (["draft", "cancelled", "canceled", "postponed", "void"].includes(status)) return "excluded";
  // Athletics sessions are not head-to-head matches: do not inflate active counts.
  if (input.isSession) return "session";
  if (input.teamA && unresolved.test(input.teamA)) return "upcoming";
  if (input.teamB && unresolved.test(input.teamB)) return "upcoming";
  if (status === "awaiting_result") return "awaiting_result";
  if (!Number.isFinite(input.startMs) || !Number.isFinite(input.nowMs)) return "upcoming";
  if (input.nowMs < input.startMs) return "upcoming";
  const end = input.startMs + estimatedScheduleMinutes(input.sportName) * 60_000;
  return input.nowMs < end ? "time_window" : "awaiting_result";
}
