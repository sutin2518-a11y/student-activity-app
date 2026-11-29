Phayao Games v33.47 — Clean UI & Smart Dashboard
================================================
Based on v33.46 with v33.41.1 published fixes. Only homepage and central admin publish instructions.

Changes:
- Compact filter button hides secondary options until opened; status tabs stay available.
- Preserve three-column layout on desktop / landscape iPad and vertical one-sport-per-row photo carousel.
- Remove redundant image slideshow instructions and background captions; keep actual photo captions.
- Shorten medal header, hide repetitive summary line; keep all sport filters, totals, rankings.
- Remove repetitive snippets from news and stats; keep all data and actions.
- Central admin publish screen: expand help only when needed. Warnings, confirmation before publish, user permissions, sport checks, and error notices remain.
- The dark blue "latest results" ticker is unchanged.

Files to copy to project root (preserving paths):
  src/components/group-sports/SportsGamesHome.tsx
  src/components/group-sports/GalleryPreview.tsx
  src/components/group-sports/sports-games-home.css
  src/app/group-sports/publish/page.tsx

Install:
1) Back up current project or commit.
2) Unzip into project root and overwrite these four files.
3) npm run build
4) npm run dev
5) On desktop and landscape iPad: verify 3 columns, full-size photos, filters, latest ticker, medal table.
6) Admin: verify /group-sports/publish shows warnings and expandable help; do not publish test scores.
7) Only if verified: commit, push, and check Vercel deployment.

No SQL required. No database / scoring / registration / photo API / permissions modified.

Verification: TSX parse (3/3), CSS parse and structural checks passed in this environment. Production Build not run here due to missing installed Next.js dependencies.
