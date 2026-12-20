# SA-43A.3.1 — Repair two-adviser email recipient lookup

## Why the 72-room readiness CSV is failing
- All 72 classrooms show teacher_count=0 although 67 rooms have two different valid school emails.
- The old SQL counted only classroom_advisors.teacher_id; the same NULL foreign key blocks the email outbox insertion.
- Five rooms have just one distinct school email: ม.1/9, ม.2/3, ม.2/5, ม.2/9, ม.5/1.

## What the fix does
- Resolves the master teacher ID *at send time* from TWO independent matching sources: the adviser full name and school email from sa_teacher_directory_22b.
- Requires two uniquely resolved different teacher IDs with two distinct @chiangkham.ac.th emails for the classroom.
- Does not write classroom_advisors, teachers, student_database, or activity records.
- Does not change permissions or send mails immediately.
- Does not change other outbox/delivery functions or the email provider.
- Already-approved older activities are not remailed automatically.

## Apply
1. Ensure you are working in the correct student-activity-app Supabase project and have a recoverable database backup.
2. SQL Editor > run `SA-43A.3.1-Resolve-Two-Adviser-Emails.sql` once.
3. Look at the ONE result row: `rooms_ready_two_emails`, `rooms_needing_review`, and the list of unresolved rooms.
4. Do not rerun the old SA-43A.3 readiness query to assess the fix: it only counts the still-null teacher_id field. Use the postcheck included in this script.
5. Live mail delivery still requires the Resend key, verified sender domain, and enabled deployment config per SA-43A.3.

## If needed
Run `SA-43A.3.1-Rollback-Recipient-Resolution.sql` to restore the original enqueue function without deleting the queued messages.

**Unverified:** This SQL has been checked structurally, but no live connection to your school's Supabase database is available here. The actual ready-room count will be known only from the SQL Editor result.
