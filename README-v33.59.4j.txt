Patch v33.59.4j — MC Awards Excel Export
1. Run 29-install-mc-awards-export.sql in Supabase SQL Editor (READY_MC_AWARDS_594J).
2. Copy src and install-mc-awards-export.cjs into the existing project root.
3. In project terminal: node install-mc-awards-export.cjs
4. npm run build, Commit / Push / Deploy.
5. Log in as competition_admin/super_admin > เหรียญรางวัล > ดาวน์โหลดผลรางวัลสำหรับพิธีกร (Excel).
Exports all published awards (not the medal sport filter), 11 sheets including empty sports. No athlete names. Reads current published central placements, not inferred medal totals. Missing ranks remain blank. Uses existing ExcelJS package.
SQL installs read-only RPC with server-side admin check; no changes to registration/results/medals. Installer modifies only two anchors in existing Dashboard, so preserves other local changes. No new packages.
