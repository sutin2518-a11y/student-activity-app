SA-37.2 SQL only
1. Back up database. Stop roster edits/imports. Run rollback test first.
2. Inspect resolved_students, removed_rows, pending_students and identical unique counts.
3. Apply only after review. SQL rechecks all candidates under locks.
Only year 2569, active unique master students M1-M3. One row remains. If roster metadata differs, distinct nonempty history differs, or a removed ID is referenced, defer the group. Full deleted row and retained snapshot archived privately. Unknown inbound FK or DELETE triggers/rules abort. No changes to attendance_records or student_database. No automatic prevention of future duplicates yet.
No live SQL test performed.
