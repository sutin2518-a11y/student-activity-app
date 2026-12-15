// SA-34.3: Prepare explicit, conservative selections; actual writes use SA-34's authenticated API.
export type BulkRequest = {
  key: string;
  label: string;
  action: 'club_update' | 'group_update' | 'adviser_update';
  payload: Record<string, unknown>;
  expected: Record<string, unknown>;
};
type Club = { academic_year: string; order_no: number; title: string; is_active: boolean; transcription_reviewed: boolean };
type Group = { academic_year: string; source_title: string; suggested_order_no: number | null; suggestion_type: string; approved: boolean };
type Adviser = { academic_year: string; order_no: number; adviser_no: number; source_name: string; candidate_master_teacher_id: number | string | null; candidate_count: number; review_status: string; approved: boolean; is_active: boolean; master_name: string; directory_email: string };
type Teacher = { id: string; directory_email: string };
const YEAR = '2569';
const normalized = (value: string) => value.trim().replace(/\s+/g, ' ');
const keyTitle = (value: string) => normalized(value).toLowerCase();
const emailKey = (value: string) => value.trim().toLowerCase();
export const clubKey = (row: Club) => `club:${row.academic_year}:${row.order_no}`;
export const groupKey = (row: Group) => `group:${row.academic_year}:${row.source_title}`;
export const adviserKey = (row: Adviser) => `adviser:${row.academic_year}:${row.order_no}:${row.adviser_no}`;

export function buildBulkRequests(tab: 'clubs' | 'groups' | 'advisers' | 'audit', visible: { clubs: Club[]; groups: Group[]; advisers: Adviser[] }, registry: { clubs: Club[]; advisers: Adviser[]; teachers: Teacher[] }): BulkRequest[] {
  const activeReviewed = new Map(registry.clubs.filter(c => c.academic_year === YEAR && c.is_active && c.transcription_reviewed).map(c => [c.order_no, c]));
  if (tab === 'clubs') return visible.clubs.filter(c => c.academic_year === YEAR && c.is_active && !c.transcription_reviewed && c.title.length >= 2 && c.title.length <= 200 && c.title === normalized(c.title)).map(c => ({
    key: clubKey(c), label: c.title, action: 'club_update', payload: { order_no: c.order_no, title: c.title, transcription_reviewed: true }, expected: { title: c.title, transcription_reviewed: false },
  }));
  if (tab === 'groups') return visible.groups.filter(g => {
    const c = g.suggested_order_no == null ? undefined : activeReviewed.get(g.suggested_order_no);
    return g.academic_year === YEAR && !g.approved && g.suggestion_type === 'EXACT_TITLE' && !!c && !!g.source_title && g.source_title.length <= 200 && g.source_title === g.source_title.trim() && keyTitle(g.source_title) === keyTitle(c.title);
  }).map(g => ({ key: groupKey(g), label: g.source_title, action: 'group_update', payload: { source_title: g.source_title, suggested_order_no: g.suggested_order_no, suggestion_type: g.suggestion_type, approved: true }, expected: { suggested_order_no: g.suggested_order_no, suggestion_type: g.suggestion_type, approved: false } }));
  if (tab === 'advisers') return visible.advisers.filter(a => {
    if (a.academic_year !== YEAR || !a.is_active || a.approved || !activeReviewed.has(a.order_no) || a.review_status !== 'EXACT_CANDIDATE' || a.candidate_count !== 1 || a.candidate_master_teacher_id == null || !a.master_name || a.source_name.length < 2 || a.source_name.length > 200 || a.source_name !== normalized(a.source_name)) return false;
    const email = emailKey(a.directory_email);
    if (!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email)) return false;
    const owners = registry.teachers.filter(t => emailKey(t.directory_email) === email);
    if (owners.length !== 1 || owners[0].id !== String(a.candidate_master_teacher_id)) return false;
    return registry.advisers.filter(other => other.academic_year === YEAR && other.is_active && other.order_no === a.order_no && String(other.candidate_master_teacher_id) === String(a.candidate_master_teacher_id)).length === 1;
  }).map(a => ({ key: adviserKey(a), label: `${a.source_name} · ${activeReviewed.get(a.order_no)?.title ?? a.order_no}`, action: 'adviser_update', payload: { order_no: a.order_no, adviser_no: a.adviser_no, source_name: a.source_name, candidate_master_teacher_id: String(a.candidate_master_teacher_id), approved: true }, expected: { source_name: a.source_name, candidate_master_teacher_id: a.candidate_master_teacher_id, approved: false, is_active: true } }));
  return [];
}

// One request per row, never claim the full batch is atomic. Stop at first error; a lost response may have committed.
export async function runBulkReview(items: BulkRequest[], submit: (item: BulkRequest) => Promise<void>, stopped: () => boolean, progress: (completed: number, total: number) => void) {
  let completed = 0;
  let uncertain: { label: string; reason: string } | null = null;
  for (const item of items) {
    if (stopped()) break;
    try { await submit(item); completed++; progress(completed, items.length); }
    catch (err) { uncertain = { label: item.label, reason: err instanceof Error ? err.message : 'ไม่ทราบผลการบันทึก' }; break; }
  }
  return { completed, uncertain, remaining: items.length - completed - (uncertain ? 1 : 0) };
}
