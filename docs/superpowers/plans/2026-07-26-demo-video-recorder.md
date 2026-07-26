# Demo Video Recorder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A rerunnable Playwright script that records a captioned 7-scene walkthrough video of the app and outputs `demo-tutorial.mp4`.

**Architecture:** Standalone script package in `tools/demo-video/` (not part of the pnpm workspace test suites). One Chromium context with `recordVideo` at 1280×720 drives the seeded local app; a `caption()` helper injects a bottom banner per scene; after the browser closes, ffmpeg converts the `.webm` to `.mp4`.

**Tech Stack:** Playwright (chromium), tsx for running TypeScript, ffmpeg (system binary).

## Global Constraints

- Web app URL: `http://localhost:3001` (Next.js dev server)
- Demo accounts (all password `Demo1234!`): `demo@example.com` (OWNER), `admin@example.com` (ADMIN), `manager@example.com` (MANAGER), `staff@example.com` (STAFF)
- Video: 1280×720, target ~3.5–4 min total, English captions only
- Never commit video binaries; `tools/demo-video/output/` is gitignored
- Scene waits use visible UI signals (`expect(locator).toBeVisible()` style waits), never bare `waitForTimeout` for correctness (short pauses for pacing are allowed on top)
- Selectors must be verified against the live app during implementation; the code in this plan is the starting draft, adjusted in the "run and verify" steps

---

### Task 1: Scaffold `tools/demo-video` package

**Files:**
- Create: `tools/demo-video/package.json`
- Create: `tools/demo-video/tsconfig.json`
- Create: `tools/demo-video/.gitignore`
- Modify: `package.json` (root — add `demo:video` script)
- Modify: `pnpm-workspace.yaml` (add `tools/*`)

**Interfaces:**
- Produces: a workspace package `@repo/demo-video` whose `pnpm --filter @repo/demo-video record` runs `src/record-demo.ts`

- [ ] **Step 1: Create package files**

`tools/demo-video/package.json`:
```json
{
  "name": "@repo/demo-video",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "record": "tsx src/record-demo.ts"
  },
  "devDependencies": {
    "playwright": "^1.49.0",
    "tsx": "^4.19.0"
  }
}
```

`tools/demo-video/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

`tools/demo-video/.gitignore`:
```
output/
```

- [ ] **Step 2: Register workspace + root script**

In `pnpm-workspace.yaml` add `- "tools/*"` to `packages:`. In root `package.json` scripts add:
```json
"demo:video": "pnpm --filter @repo/demo-video record"
```

- [ ] **Step 3: Install and verify**

Run: `pnpm install && pnpm --filter @repo/demo-video exec playwright install chromium`
Expected: install succeeds, chromium downloaded.

- [ ] **Step 4: Commit**

```bash
git add tools/demo-video package.json pnpm-workspace.yaml pnpm-lock.yaml
git commit -m "chore: scaffold demo video recorder package"
```

### Task 2: Recorder framework (context, captions, scene runner, ffmpeg)

**Files:**
- Create: `tools/demo-video/src/record-demo.ts`

**Interfaces:**
- Produces: `caption(page, text)`, `login(page, email)`, `logout(page)`, `pause(page, ms)` helpers and a `scenes: Scene[]` array where `type Scene = { name: string; run: (page: Page) => Promise<void> }`; CLI flag `--scenes intro,dashboard` runs a subset for fast iteration; on completion converts webm → `output/demo-tutorial.mp4` via ffmpeg.

- [ ] **Step 1: Write the framework with one placeholder-free smoke scene**

```ts
import { chromium, type Page } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';

const BASE = 'http://localhost:3001';
const PASSWORD = 'Demo1234!';
const OUT = path.join(import.meta.dirname, '..', 'output');
const SIZE = { width: 1280, height: 720 };

type Scene = { name: string; run: (page: Page) => Promise<void> };

async function pause(page: Page, ms: number) {
  await page.waitForTimeout(ms); // pacing only, never correctness
}

async function caption(page: Page, text: string) {
  await page.evaluate((t) => {
    let el = document.getElementById('demo-caption');
    if (!el) {
      el = document.createElement('div');
      el.id = 'demo-caption';
      Object.assign(el.style, {
        position: 'fixed', left: '50%', bottom: '28px',
        transform: 'translateX(-50%)', zIndex: '2147483647',
        background: 'rgba(15,23,42,0.92)', color: '#fff',
        padding: '10px 22px', borderRadius: '10px',
        font: '600 17px/1.4 system-ui, sans-serif',
        maxWidth: '80%', textAlign: 'center', pointerEvents: 'none',
        boxShadow: '0 4px 18px rgba(0,0,0,0.35)',
      });
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
  await pause(page, 400);
}

async function login(page: Page, email: string) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await page.waitForURL(/dashboard/);
}

async function logout(page: Page) {
  // verified against live UI in Task 4 (user menu → sign out)
  await page.getByRole('button', { name: /account|user menu/i }).click();
  await page.getByRole('menuitem', { name: /log out|sign out/i }).click();
  await page.waitForURL(/login|\/$/);
}

const scenes: Scene[] = [
  {
    name: 'smoke',
    run: async (page) => {
      await page.goto(BASE);
      await caption(page, 'Business Operations SaaS — recorder smoke test');
      await pause(page, 1500);
    },
  },
];

async function main() {
  const only = process.argv.find((a) => a.startsWith('--scenes='))?.slice(9).split(',');
  const selected = only ? scenes.filter((s) => only.includes(s.name)) : scenes;
  if (selected.length === 0) throw new Error(`no scenes matched ${only}`);

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, slowMo: 120 });
  const context = await browser.newContext({
    viewport: SIZE,
    recordVideo: { dir: OUT, size: SIZE },
  });
  const page = await context.newPage();

  for (const scene of selected) {
    console.log(`▶ scene: ${scene.name}`);
    await scene.run(page);
  }

  await context.close();
  await browser.close();

  const webm = readdirSync(OUT).find((f) => f.endsWith('.webm'));
  if (!webm) throw new Error('no video produced');
  const src = path.join(OUT, webm);
  const dst = path.join(OUT, 'demo-tutorial.mp4');
  try {
    execFileSync('ffmpeg', ['-y', '-i', src, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', dst], { stdio: 'inherit' });
    rmSync(src);
    console.log(`✔ wrote ${dst}`);
  } catch {
    renameSync(src, path.join(OUT, 'demo-tutorial.webm'));
    console.log('ffmpeg not available — kept webm');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
```

- [ ] **Step 2: Start the dev stack and seed**

Run (each in background / separate check): `docker compose up -d`, then `pnpm --filter @repo/api prisma:seed`, then start API + web dev servers, wait until `curl -sf http://localhost:3001` succeeds.
Expected: marketing page HTML returned.

- [ ] **Step 3: Run the smoke scene**

Run: `pnpm demo:video -- --scenes=smoke`
Expected: `output/demo-tutorial.mp4` (or `.webm` if no ffmpeg) exists, shows marketing page with caption banner.

- [ ] **Step 4: Commit**

```bash
git add tools/demo-video/src/record-demo.ts
git commit -m "feat: demo video recorder framework with caption overlay"
```

### Task 3: Scenes 1–3 — intro/login, dashboard, catalog

**Files:**
- Modify: `tools/demo-video/src/record-demo.ts` (replace `smoke` with real scenes)

**Interfaces:**
- Consumes: `caption`, `login`, `pause` from Task 2
- Produces: scenes named `intro`, `dashboard`, `catalog`

- [ ] **Step 1: Write the three scenes (draft — selectors verified in Step 2)**

```ts
{
  name: 'intro',
  run: async (page) => {
    await page.goto(BASE);
    await caption(page, 'Business Operations SaaS — multi-tenant operations workspace');
    await pause(page, 2500);
    await page.mouse.wheel(0, 500); await pause(page, 1500);
    await caption(page, 'Signing in as a Staff user');
    await login(page, 'staff@example.com');
  },
},
{
  name: 'dashboard',
  run: async (page) => {
    await caption(page, 'Dashboard — live KPIs across branches, with realtime notifications');
    await pause(page, 3000);
  },
},
{
  name: 'catalog',
  run: async (page) => {
    await page.goto(`${BASE}/products`);
    await caption(page, 'Catalog — manage products with tenant-scoped image uploads');
    await pause(page, 2000);
    // open first product / create product, upload generated PNG fixture,
    // exact interaction confirmed against live UI in Step 2
  },
},
```

Image fixture: write a 200×200 PNG at runtime from a base64 constant into `output/fixture-product.png` and use `setInputFiles` on the upload input.

- [ ] **Step 2: Run headed against live app and fix selectors**

Run: `pnpm demo:video -- --scenes=intro,dashboard,catalog` after temporarily setting `headless: false`. Watch the run; adjust labels/roles until every step passes and the flow looks natural. Restore `headless: true`.
Expected: video shows all three scenes without stalls or error states.

- [ ] **Step 3: Commit**

```bash
git add tools/demo-video/src/record-demo.ts
git commit -m "feat: demo video scenes — intro, dashboard, catalog"
```

### Task 4: Scenes 4–6 + outro — inventory/CSV, order flow with approval, invoice

**Files:**
- Modify: `tools/demo-video/src/record-demo.ts`

**Interfaces:**
- Consumes: helpers from Task 2; `logout` verified here
- Produces: scenes `inventory`, `orders`, `invoice`, `outro`

- [ ] **Step 1: Write the scenes (draft — selectors verified in Step 2)**

```ts
{
  name: 'inventory',
  run: async (page) => {
    await page.goto(`${BASE}/inventory`);
    await caption(page, 'Branch inventory — filter by branch, export and import CSV');
    await pause(page, 2000);
    // select a branch filter, trigger CSV export (download), re-import same file
  },
},
{
  name: 'orders',
  run: async (page) => {
    await page.goto(`${BASE}/orders`);
    await caption(page, 'Staff creates an order at their branch');
    // new order → pick customer, branch, add product lines, submit
    await caption(page, 'Orders route through multi-stage approval');
    await logout(page);
    await caption(page, 'Now signing in as a Manager to approve');
    await login(page, 'manager@example.com');
    await page.goto(`${BASE}/approvals`);
    // approve the pending order, then open it and show the audit timeline
    await caption(page, 'Every action is captured in the audit timeline');
  },
},
{
  name: 'invoice',
  run: async (page) => {
    await caption(page, 'Fulfilled orders print a clean invoice');
    // open fulfilled order → invoice/print view
    await pause(page, 3000);
  },
},
{
  name: 'outro',
  run: async (page) => {
    await page.goto(`${BASE}/dashboard`);
    await caption(page, 'Next.js 15 · NestJS · PostgreSQL RLS · Redis · MinIO — thanks for watching');
    await pause(page, 3500);
  },
},
```

- [ ] **Step 2: Run headed, fix selectors, verify logout/login role switch works**

Run: `pnpm demo:video -- --scenes=inventory,orders,invoice,outro` (headed). Re-seed first (`pnpm --filter @repo/api prisma:seed`) so a pending-approval order state is reachable.
Expected: full role-switch flow completes; invoice view renders.

- [ ] **Step 3: Commit**

```bash
git add tools/demo-video/src/record-demo.ts
git commit -m "feat: demo video scenes — inventory, order approval, invoice"
```

### Task 5: Full recording + docs

**Files:**
- Modify: `README.md` (add "Demo video" section)
- Output: `tools/demo-video/output/demo-tutorial.mp4` (not committed)

- [ ] **Step 1: Fresh seed + full run**

Run: `pnpm --filter @repo/api prisma:seed && pnpm demo:video`
Expected: `tools/demo-video/output/demo-tutorial.mp4`, ~3.5–4 min, all scenes, captions legible.

- [ ] **Step 2: Watch the video end to end**

Verify: no loading jank, no error toasts, captions match on-screen action. If a scene drags, trim `pause` values and re-run.

- [ ] **Step 3: Add README section and commit**

```markdown
## Demo video

`pnpm demo:video` records a captioned product walkthrough (requires the dev
stack running and a seeded database; ffmpeg for mp4 output). The video lands
in `tools/demo-video/output/demo-tutorial.mp4`.
```

```bash
git add README.md
git commit -m "docs: add demo video recording instructions"
```

## Self-Review Notes

- Spec coverage: all 7 scenes, prerequisites, mp4 conversion, no-commit rule, rerunnable root script — all mapped to tasks. ✔
- Draft-selector caveat is intentional and declared in Global Constraints: the live-UI verification steps (Task 3 Step 2, Task 4 Step 2) are the test cycle for this plan, replacing unit tests, since the deliverable is a recording script whose only meaningful test is a real run.
- Type consistency: `Scene`, `caption`, `login`, `logout`, `pause` used identically across tasks. ✔
