export type Evaluation = "PASS" | "FAIL" | "PENDING";

// Draft only: the existing authorized, revision-checked save handles persistence.
export function buildPassAllDraft(
  rows: readonly { student_id: string }[],
  current: Readonly<Record<string, Evaluation>>,
  canEdit: boolean,
  saving: boolean,
): { results: Record<string, Evaluation>; total: number; changed: number; failed: number } | null {
  if (!canEdit || saving) return null;
  const ids = [...new Set(rows.map(row => row.student_id))];
  const changed = ids.filter(id => current[id] !== "PASS").length;
  if (!changed) return null;
  const failed = ids.filter(id => current[id] === "FAIL").length;
  const passes = Object.fromEntries(ids.map(id => [id, "PASS" as const]));
  return { results: { ...current, ...passes }, total: ids.length, changed, failed };
}
