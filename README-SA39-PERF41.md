# SA-39-PERF.4.1 — Dashboard Usability & Registry Review (phase A)
Base: PERF.4 + PERF.4 Merge Fix. Only monitor page and attendance API are replaced. The merged admin wrapper remains unchanged.
- Automatically load current week after session initialization, with stale response protection. Preset buttons load their chosen dates; manual dates/weekday use refresh.
- List excluded scope items and explain which of mappingApproved/orderNo/sourceTitle checks failed. This is a diagnostic, not a definitive diagnosis of each registry row; do not auto-approve any mapping.
- Show current-roster review reasons, Thai formatted report/session dates, softer table styling and loading indicator. Native date-picker format still depends on browser locale.
- No SQL, no data mutation, no changes to attendance POST, no sports changes. Existing authorization unchanged. No new environment variables.
- Sidebar entry, scheduled activity calendar, and teacher combobox are deferred pending current source and actual schedule; no guessed calendar or sidebar code.
Install: stop dev server, copy src and tests into existing project. Run node tests/sa39-perf41-static-test.cjs, node tests/sa39-perf4-static-test.cjs, node tests/sa39-perf2-on-demand-test.cjs, npm run build. Then npm run dev. Verify /admin/club-attendance and /club-monitor, automatic week report, excluded list, individual detail, CSV, and teacher attendance. Test with authorized monitor and ordinary teacher separately. Do not push until validated.
