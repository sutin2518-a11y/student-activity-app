# v33.48 - Gallery load optimization (low-risk)

Goal: reduce repeated metadata and image-download requests without altering image storage, registration, results, or gallery access controls.

## What changes
- `GalleryPreview.tsx`: published photo metadata is reused in the same browser session for up to 75 seconds when navigating away/back. Existing viewport-based lazy loading and individual sports slides remain unchanged. A currently visible card still refreshes every 120 seconds. No images are preloaded all at once.
- `[id]/route.ts`: let browsers cache *published* gallery image responses for up to 60 seconds, matching the existing shared-edge cache limit of 60 seconds. Preview/hidden/deleted images continue to use private/no-store or cannot be fetched.

## Install
Copy files over the corresponding paths in the current v33.47 codebase (or v33.46 with v33.47 applied). Back up originals. Run `npm run build` followed by `npm run dev`. No SQL migration is required.

## Verify
Compare DevTools Network timings for `/api/group-sports/gallery/` on first and second visits; in Chrome disable neither cache nor use hard refresh when comparing repeat visits. Confirm gallery hide/publish and image slides; cached public images could remain visible for up to 60 seconds after hiding.

## Important limitation
The first uncached thumbnail request still goes through Next.js -> Google Apps Script -> Google Drive. This patch reduces repeat work but does NOT eliminate that first-request latency. If initial load remains slow, the next step is to mirror thumbnails (not original files) into a CDN-backed store such as Supabase Storage with appropriate usage monitoring and immediate revocation design. Do not claim the slowdown is confirmed without network timing evidence.

No deployment, real database write, or full Next.js build was performed by the patch generator.
