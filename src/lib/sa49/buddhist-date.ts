// SA-49.4C: Strict, timezone-independent date-only conversion for the UI.
// Database/API MUST continue to store Gregorian ISO YYYY-MM-DD dates.
export const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
] as const;

export type ThaiDateParts = { day: number; month: number; year: number };

function dateIsReal(year: number, month: number, day: number): boolean {
  if (!Number.isSafeInteger(year) || !Number.isSafeInteger(month) || !Number.isSafeInteger(day) ||
      year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day;
}

export function gregorianISOToThaiParts(iso: string): ThaiDateParts | null {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split("-").map(Number);
  return dateIsReal(year, month, day) ? { day, month, year: year + 543 } : null;
}

export function thaiPartsToGregorianISO(parts: ThaiDateParts): string | null {
  const year = parts.year - 543;
  if (!Number.isSafeInteger(parts.year) || parts.year < 2500 || parts.year > 2700 ||
      !dateIsReal(year, parts.month, parts.day)) return null;
  return `${year.toString().padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function formatThaiBuddhistDate(iso: string): string {
  const parts = gregorianISOToThaiParts(iso);
  return parts ? `${parts.day} ${THAI_MONTHS[parts.month - 1]} ${parts.year}` : "วันที่ไม่ถูกต้อง";
}

export function formatThaiBuddhistDateShort(iso: string): string {
  const parts = gregorianISOToThaiParts(iso);
  return parts ? `${parts.day}/${String(parts.month).padStart(2, "0")}/${parts.year}` : "วันที่ไม่ถูกต้อง";
}

export function formatThaiBuddhistDateRange(start: string, end: string): string {
  return `${formatThaiBuddhistDate(start)} – ${formatThaiBuddhistDate(end)}`;
}
