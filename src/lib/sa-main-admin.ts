import "server-only";

/** The email allowlist is NOT sufficient: a verified school Google account and a
 * server-read profiles.role=admin are both required by every caller. */
export function isSchoolMainAdmin(email: unknown, role: unknown): boolean {
  const normalized = String(email ?? "").trim().toLowerCase();
  if (role !== "admin" || !normalized.endsWith("@chiangkham.ac.th")) return false;
  const permitted = new Set([
    "sutin@chiangkham.ac.th",
    ...(process.env.STUDENT_ADMIN_EMAILS ?? "")
      .split(",").map(x => x.trim().toLowerCase()).filter(Boolean),
  ]);
  return permitted.has(normalized);
}
