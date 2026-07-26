# Demo Video Tutorial — Design

**Date:** 2026-07-26
**Goal:** Produce a repeatable, narration-free product walkthrough video of the Business Operations SaaS app for the Upwork portfolio.

## Approach

A standalone Playwright script (not part of the e2e test suite) drives the web app against the local dev stack and records the session as video. English caption banners are injected into the page at each step so the video is self-explanatory without audio. The recorded `.webm` is converted to `.mp4` with ffmpeg.

## Deliverables

- `tools/demo-video/record-demo.ts` — the recording script, rerunnable whenever the app changes
- `tools/demo-video/package.json` + a root `demo:video` convenience script
- `tools/demo-video/output/demo-tutorial.mp4` — final video (output directory is gitignored; video files are never committed)

## Recording parameters

- Viewport / video size: 1280×720
- Chromium with `slowMo` so interactions read at human pace
- Caption overlay: fixed bottom banner injected via `page.evaluate`, one caption per scene, styled to be legible at 720p
- Target length: ~3.5–4 minutes

## Storyline (scenes)

1. **Intro** — marketing page `/`, brief scroll, then navigate to `/login` and sign in with the seeded demo account
2. **Dashboard** — KPIs and the realtime notification bell
3. **Catalog** — create/edit a product and upload a product image (MinIO)
4. **Inventory** — branch inventory view, branch filter, CSV export then import
5. **Order flow** — Staff creates an order at a branch → logout → Manager logs in → approves the pending order → audit timeline shown
6. **Invoice** — fulfill the order and open the printable invoice view
7. **Outro** — closing caption summarizing the stack (Next.js 15, NestJS, PostgreSQL RLS, Redis, MinIO)

## Prerequisites handled by the runner

- Docker services up (PostgreSQL, Redis, MinIO)
- API and web dev servers running
- Prisma seed applied (provides OWNER / ADMIN / MANAGER / STAFF demo accounts and demo data)

The script assumes a freshly seeded database so scene state (e.g., a pending order to approve) is predictable; the runner re-seeds before recording.

## Error handling

- Each scene waits on concrete UI signals (visible text/roles), not fixed timeouts, so the video never shows half-loaded pages
- If a selector fails, the script aborts with the failing scene name; partial videos are discarded
- Selectors are verified against the running app before finalizing the script

## Out of scope

- Voice-over / audio (user adds later if desired)
- The Expo mobile app (browser recording only)
- Committing video binaries to git

## Success criteria

A single `pnpm demo:video` run on a machine with the dev stack produces `demo-tutorial.mp4` showing all seven scenes with readable English captions and no loading jank.
