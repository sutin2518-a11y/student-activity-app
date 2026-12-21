export type CentralAcademicYear = {
  academic_year: number;
  semester: 1 | 2 | null;
  semester_mode: "auto" | "manual";
  revision: number;
  updated_at: string;
};

type ApiResult =
  | { ok: true; data: CentralAcademicYear }
  | { ok: false; error: string };

/** Explicitly fetches CURRENT shared year; no fallback to a guessed year. */
export async function fetchCentralAcademicYear(signal?: AbortSignal): Promise<CentralAcademicYear> {
  const response = await fetch("/api/sa49/academic-year", {
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });
  const body: ApiResult = await response.json();
  if (!response.ok || !body.ok) {
    throw new Error("ไม่สามารถอ่านค่าปีการศึกษากลางได้");
  }
  return body.data;
}
