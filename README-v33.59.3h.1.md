# v33.59.3h.1 — เปิดให้โรงเรียนส่งเอกสารพิธีเปิดใหม่

- Base: v33.59.3h (code + SQL 103). Compare the two replacement source files against local changes first. If h has not been installed, install h and 103 first.
- Add principal-only action “ยกเลิกการส่ง / เปิดให้ส่งใหม่” in /group-sports/opening/manage, for submitted or historically accepted Word. A confirmation is required; optional note defaults to school requesting a new document. API and SQL enforce the principal role independently.
- The new RPC delegates to the existing 103 RPC: validates competition, school, revision, file path and existing status; changes status to returned and records an audit with principal cancellation prefix. No file or row is deleted. On new upload the existing school submission flow is used. Ordinary delegated managers keep their existing optional “ส่งคืนแก้ไข” action, not the separate principal action.
- ZIP excludes returned files (including ordinary correction returns); individual authorized Word downloads and Excel status report still include them. No schema/status enum or other sport changes. Previously downloaded ZIPs cannot be recalled; refresh/download again before use. ZIP list is a snapshot at request time.

## Install
1. Back up DB and commit current changes; install v33.59.3h and SQL 103 first if not already installed. Copy this ZIP contents into project root; run `node tests/check-v33.59.3h.1.cjs` and `npm run build`.
2. On staging, apply `supabase/migrations/202612040104_sports_opening_admin_reopen.sql`. Expected READY: v33.59.3h.1. Run `tests/verify-v33.59.3h.1-readonly.sql` (both rows all true). No document mutations on migration installation.
3. Start `npm run dev`, open /group-sports/opening/manage as principal. Test accepted → returned → school new upload → submitted; verify audit, old file download, ZIP counts, and delegate/unauthorized principal action rejection. Use staging or the real school explicitly requesting resubmission, not dummy production data. Commit/push only after checks.
4. If rolling back code, leave additive 104 RPC or revoke its execute permission after checking callers; do not revert legitimate resubmissions.

## Verification
10/10 local TS syntax, mocked PATCH and static contract tests passed; no full Next.js build, live PostgreSQL or actual school upload/Storage test here. The existing school submit RPC is not modified. Actual database policies and migration 103 installation must be confirmed. SQL 104 depends on 103.
