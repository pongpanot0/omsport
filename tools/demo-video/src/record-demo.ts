import { chromium, type Page } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';

const BASE = 'http://localhost:3001';
const PASSWORD = 'Demo1234!';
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
  const only = process.argv
    .find((a) => a.startsWith('--scenes='))
    ?.slice('--scenes='.length)
    .split(',');
  const selected = only ? scenes.filter((s) => only.includes(s.name)) : scenes;
  if (selected.length === 0) throw new Error(`no scenes matched ${only}`);

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: !HEADED, slowMo: 120 });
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
