# Mapping CKW GAS public-service activity system → SA-43A.2

| GAS source behavior | SA-43A.2 approach |
|---|---|
| `Student List` student code is logged in by 5-digit string | Use existing authenticated student and `student_database` master; never accept another student card from browser |
| `TeacherList` email identifies assigned teacher and class | Reuse `sa_advisor_my_class_23a` (supports 2 teachers per class) and verified Workspace login |
| `Activities` stores one row per group with `AbsentStudents` comma-delimited | Store a unique event_key and one row per targeted student, with `participated=false` and approved_minutes=0 for absent |
| `Activity_Master` has name and preset duration | New admin-maintained `sa43_activity_catalog`; users can still enter other valid activities |
| Activity scopes room / M.1–3 / M.4–6 / whole school | Admin group entry with ROOM / JUNIOR / SENIOR / ALL |
| Multiple activity images in Google Drive | Up to 4 images via same GAS uploader; links stored in Supabase |
| `onscreen` teacher signature vs email approval | Verified signed-in teacher approves or reduces time in server API; a signature image is not accepted as identity proof |
| `getIndividualStudentHours` calculates per-student hours | Sum minutes by approved and participated status; split NORMAL/SPECIAL |
| GAS `getDashboardStats` deduplicates group activity ID | The central event key is shared across student rows; reports sum per-student credit, group event list aggregates one event |
| GAS `saveOrUpdateSpecialActivity` updates existing row | Atomic revision-based group roster correction; audit each change; no deletion of student activity history |
| GAS `Evaluation` records pass/fail | Deliberately not developed in SA-43A.2; keep evaluation separate |
| GAS A4 report | School report supports A4 print + CSV export |

## Deliberate corrections

- GAS sometimes used `status.includes('อนุมัติ')`, which can match the word `ไม่อนุมัติ`; SA uses exact `APPROVED`.
- GAS sometimes used `absentStr.includes(student.id)`, which can cause partial student-code matches; SA uses exact student-card membership.
- GAS `special` report sometimes summed one group row for each student or ignored rows with no room; SA separates group event identity and student participation.
- GAS admin operations relied on spreadsheet row numbers; SA uses record ID, event UUID, and revision checks.
- Existing `volunteer_records` do not identify a verified year, so SA never silently mixes them into 2569 totals.

## Not included here

Automatic outbound email, handwritten signature upload as proof of teacher identity, issuance of certificates, pass/fail evaluation, historical GAS sheet import. These require separate controlled integration; they should not block the core recording workflow.
