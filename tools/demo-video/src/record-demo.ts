import { chromium, type Page } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = 'http://localhost:3001';
const OUT = path.join(import.meta.dirname, '..', 'output');
const SIZE = { width: 1280, height: 720 };
const HEADED = process.argv.includes('--headed');

type Scene = { name: string; run: (page: Page) => Promise<void> };

// pacing only — correctness always comes from visibility waits
async function pause(page: Page, ms: number) {
  await page.waitForTimeout(ms);
}

async function caption(page: Page, text: string) {
  await page.evaluate((t) => {
    let el = document.getElementById('demo-caption');
    if (!el) {
      el = document.createElement('div');
      el.id = 'demo-caption';
      Object.assign(el.style, {
        position: 'fixed',
        left: '50%',
        bottom: '28px',
        transform: 'translateX(-50%)',
        zIndex: '2147483647',
        background: 'rgba(15,23,42,0.92)',
        color: '#fff',
        padding: '10px 22px',
        borderRadius: '10px',
        font: '600 17px/1.4 system-ui, sans-serif',
        maxWidth: '80%',
        textAlign: 'center',
        pointerEvents: 'none',
        boxShadow: '0 4px 18px rgba(0,0,0,0.35)',
      });
      el.style.setProperty('display', 'block', 'important');
      el.style.setProperty('visibility', 'visible', 'important');
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
  await pause(page, 600);
}

async function loginAs(page: Page, persona: 'Owner' | 'Admin' | 'Manager' | 'Staff') {
  await page.goto(`${BASE}/login`);
  await page.getByRole('button', { name: persona, exact: true }).click();
  await pause(page, 800);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/dashboard/);
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/login/);
}

// simple product shot rendered in-page so the repo needs no binary fixture
async function makeProductImage(page: Page): Promise<string> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600;
    c.height = 400;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 600, 400);
    grad.addColorStop(0, '#7f1d1d');
    grad.addColorStop(1, '#b91c1c');
    g.fillStyle = grad;
    g.fillRect(0, 0, 600, 400);
    g.fillStyle = 'rgba(255,255,255,0.15)';
    for (let i = 0; i < 6; i++) g.fillRect(0, 60 + i * 60, 600, 14);
    g.fillStyle = '#fff';
    g.font = 'bold 56px system-ui';
    g.textAlign = 'center';
    g.fillText('WAGYU A5', 300, 190);
    g.font = '28px system-ui';
    g.fillText('Premium Beef · SKU-0100', 300, 240);
    return c.toDataURL('image/png');
  });
  const file = path.join(OUT, 'fixture-product.png');
  writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
  return file;
}

let orderNo = '';

const scenes: Scene[] = [
  {
    name: 'intro',
    run: async (page) => {
      await page.goto(BASE, { waitUntil: 'networkidle' });
      await caption(page, 'Business Operations SaaS — a multi-tenant operations workspace');
      await pause(page, 2600);
      await page.mouse.wheel(0, 500);
      await pause(page, 1800);
      await caption(page, 'Signing in with the seeded Staff persona');
      await loginAs(page, 'Staff');
    },
  },
  {
    name: 'dashboard',
    run: async (page) => {
      await page.getByText('Revenue trend').waitFor();
      await caption(page, 'Dashboard — live KPIs, revenue trend, and orders by status');
      await pause(page, 3200);
      await caption(page, 'Realtime notifications keep every branch in sync');
      await page.getByRole('button', { name: /notifications/i }).click();
      await pause(page, 2200);
      await page.keyboard.press('Escape');
      await pause(page, 600);
    },
  },
  {
    name: 'orders',
    run: async (page) => {
      await page.goto(`${BASE}/orders`);
      await caption(page, 'Orders — every sale across branches, filterable and exportable');
      await pause(page, 2200);
      await page.getByRole('link', { name: 'New order' }).click();
      await page.waitForURL(/orders\/new/);
      await caption(page, 'Staff creates a draft order for a customer at their branch');
      const combos = page.getByRole('combobox');
      await combos.nth(0).selectOption({ label: 'ABC Restaurant 500 (CUS-00500)' });
      await pause(page, 800);
      await combos.nth(1).selectOption({ label: 'Phuket (HKT)' });
      await pause(page, 800);
      const productValue = await combos
        .nth(2)
        .evaluate((el: HTMLSelectElement) => {
          const opts = [...el.options];
          const hit = opts.find((o) => /wagyu/i.test(o.text)) ?? opts[1];
          return hit.value;
        });
      await combos.nth(2).selectOption(productValue);
      await page.getByRole('button', { name: 'Add' }).click();
      await pause(page, 1200);
      await caption(page, 'Totals preview updates as items are added');
      await pause(page, 1200);
      await page.getByRole('button', { name: 'Create order' }).click();
      await page.waitForURL(/orders\/(?!new)[0-9a-f-]+/);
      const heading = await page.locator('h1').first().textContent();
      orderNo = heading?.match(/ORD-\d+/)?.[0] ?? '';
      await caption(page, `Order ${orderNo} created — submitting for approval`);
      await page.getByRole('button', { name: 'Submit for approval', exact: true }).click();
      const confirm = page.getByRole('button', { name: 'Confirm submit for approval' });
      await confirm.scrollIntoViewIfNeeded();
      await page.getByPlaceholder(/optional comment/i).fill('Please review — customer needs delivery this week');
      await pause(page, 1200);
      await confirm.click();
      await page.getByText(/pending approval/i).first().waitFor();
      await pause(page, 1800);
      await caption(page, 'Signing out — a Manager takes it from here');
      await pause(page, 1000);
      await signOut(page);
    },
  },
  {
    name: 'approvals',
    run: async (page) => {
      await loginAs(page, 'Manager');
      await caption(page, 'The Manager reviews requests waiting for a decision');
      await page.goto(`${BASE}/approvals`);
      await page.getByRole('heading', { name: 'Approvals' }).waitFor();
      const card = page.locator('div.rounded-xl').filter({ hasText: orderNo });
      await card.scrollIntoViewIfNeeded();
      await pause(page, 1500);
      await caption(page, `Approving order ${orderNo}`);
      await card.getByRole('button', { name: 'Approve' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox').fill('Approved — stock reserved for delivery');
      await pause(page, 1200);
      await dialog.getByRole('button', { name: 'Approve' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await pause(page, 2000);
      await page.goto(`${BASE}/orders`);
      await page.getByPlaceholder('Search order number…').fill(orderNo);
      await pause(page, 1500);
      await page.getByRole('link', { name: orderNo }).click();
      await page.getByText('Timeline').waitFor();
      await caption(page, 'Every transition is captured in the order timeline and audit log');
      await pause(page, 3000);
    },
  },
  {
    name: 'catalog',
    run: async (page) => {
      await page.goto(`${BASE}/products`);
      await page.getByRole('button', { name: 'New product' }).waitFor();
      await caption(page, 'Catalog — search, filter, and manage the product list');
      await page.getByPlaceholder('Search SKU or name…').fill('SKU-0100');
      await pause(page, 1800);
      await page.getByRole('link', { name: 'View' }).first().click();
      await page.getByText('Product information').waitFor();
      await caption(page, 'Product details with image upload to tenant-scoped MinIO storage');
      await pause(page, 1200);
      const img = await makeProductImage(page);
      await page.locator('input[type=file]').setInputFiles(img);
      await pause(page, 1500);
      await page.getByRole('button', { name: 'Save changes' }).click();
      await pause(page, 2200);
    },
  },
  {
    name: 'inventory',
    run: async (page) => {
      await page.goto(`${BASE}/inventory`);
      await caption(page, 'Branch inventory — reservation-aware stock across branches');
      await page.getByRole('combobox').first().selectOption({ label: 'Phuket (HKT)' });
      await pause(page, 2000);
      await caption(page, 'Export the current view as CSV');
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export CSV' }).click();
      const csv = path.join(OUT, 'inventory-export.csv');
      await (await download).saveAs(csv);
      await pause(page, 1500);
      await caption(page, 'Re-import the same file — absolute quantities, reservation-safe');
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Upload CSV' }).click();
      await (await chooser).setFiles(csv);
      await pause(page, 3000);
    },
  },
  {
    name: 'invoice',
    run: async (page) => {
      await page.goto(`${BASE}/orders`);
      await page.getByRole('combobox').first().selectOption('COMPLETED');
      await pause(page, 1500);
      await page.getByRole('link', { name: 'View' }).first().click();
      await page.getByRole('button', { name: 'Print / Save PDF' }).waitFor();
      await caption(page, 'Completed orders print a clean invoice in one click');
      await pause(page, 1800);
      await page.emulateMedia({ media: 'print' });
      await caption(page, 'Print-ready invoice layout — save as PDF straight from the browser');
      await pause(page, 4200);
      await page.emulateMedia({ media: 'screen' });
      await pause(page, 600);
    },
  },
  {
    name: 'outro',
    run: async (page) => {
      await page.goto(`${BASE}/dashboard`);
      await caption(
        page,
        'Next.js 15 · NestJS · PostgreSQL row-level security · Redis · MinIO — thanks for watching',
      );
      await pause(page, 4200);
    },
  },
];

async function main() {
  const only = process.argv
    .find((a) => a.startsWith('--scenes='))
    ?.slice('--scenes='.length)
    .split(',');
  const selected = only ? scenes.filter((s) => only.includes(s.name)) : scenes;
  if (selected.length === 0) throw new Error(`no scenes matched ${only}`);

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: !HEADED, slowMo: 120 });

  // warm up the Next.js dev server so on-demand compilation never stalls the recording
  {
    const warm = await browser.newContext({ viewport: SIZE });
    const p = await warm.newPage();
    await p.goto(BASE, { waitUntil: 'networkidle' });
    await loginAs(p, 'Manager');
    for (const route of ['/orders/new', '/approvals', '/inventory', '/notifications']) {
      await p.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    }
    for (const route of ['/orders', '/products']) {
      await p.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
      await p.getByRole('link', { name: 'View' }).first().click();
      await p.waitForLoadState('networkidle');
    }
    await warm.close();
    console.log('✔ dev server warmed up');
  }

  const context = await browser.newContext({
    viewport: SIZE,
    recordVideo: { dir: OUT, size: SIZE },
    acceptDownloads: true,
    colorScheme: 'dark',
  });
  // keep dev-only chrome out of the recording and never open a real print dialog
  await context.addInitScript(() => {
    window.print = () => {};
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent =
        '.tsqd-parent-container, button[aria-label*="Tanstack"], button[aria-label*="TanStack"] { display: none !important; }';
      document.head.appendChild(style);
    });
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
  if (ffmpegPath) {
    execFileSync(
      ffmpegPath,
      ['-y', '-i', src, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', dst],
      { stdio: 'inherit' },
    );
    rmSync(src);
    console.log(`✔ wrote ${dst}`);
  } else {
    renameSync(src, path.join(OUT, 'demo-tutorial.webm'));
    console.log('ffmpeg not available — kept webm');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
