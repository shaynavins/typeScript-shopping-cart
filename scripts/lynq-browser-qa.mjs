#!/usr/bin/env node
/**
 * LYNQ generated branch browser QA.
 *
 * Usage:
 *   FRONTEND_URL=http://127.0.0.1:5173 LYNQ_BACKEND_URL=http://localhost:3002 node scripts/lynq-browser-qa.mjs
 *
 * Requires Playwright in the consuming repo:
 *   npm install -D playwright
 *   npx playwright install chromium
 */

const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5173';
const backendUrl = process.env.LYNQ_BACKEND_URL || "http://localhost:3002";
const fs = await import('node:fs/promises');
const path = await import('node:path');

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    if (['node_modules', '.git', 'dist', 'build', '.next', 'generated', 'generated-backend'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else if (/\.(js|jsx|ts|tsx|html)$/.test(entry.name)) files.push(full);
  }
  return files;
}

async function assertNoUnwiredPersistence() {
  const root = process.cwd();
  const offenders = [];
  for (const file of await walk(root)) {
    const text = await fs.readFile(file, 'utf8').catch(() => '');
    const badLines = text
      .split('\n')
      .filter((line) => /localStorage\.setItem\s*\([^)]*JSON\.stringify\s*\(/.test(line) && !/lynq\.session|SESSION_KEY|USERS_KEY/.test(line));
    if (badLines.length > 0) {
      offenders.push(`${path.relative(root, file)}:${badLines.length}`);
    }
  }
  if (offenders.length > 0) {
    throw new Error(`Unwired browser persistence remains in: ${offenders.join(', ')}`);
  }
}

async function main() {
  await assertNoUnwiredPersistence();

  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.error('Playwright is not installed. Run: npm install -D playwright && npx playwright install chromium');
    process.exit(2);
  }

  const health = await fetch(`${backendUrl}/health`).then((res) => res.ok).catch(() => false);
  if (!health) {
    throw new Error(`Generated backend is not healthy at ${backendUrl}/health`);
  }

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));

  await page.goto(frontendUrl, { waitUntil: 'networkidle' });
  const bodyText = await page.locator('body').innerText({ timeout: 10000 });
  if (!bodyText.trim()) {
    throw new Error('Frontend rendered an empty page.');
  }

  const lynqAvailable = await page.evaluate(() => Boolean(window.Lynq || document.querySelector('script[src*="lynq-api"]')));
  if (!lynqAvailable) {
    console.warn('LYNQ browser client was not detected. This may be expected for framework apps using TypeScript imports.');
  }

  if (consoleErrors.length > 0) {
    throw new Error(`Browser console/page errors:\n${consoleErrors.join('\n')}`);
  }

  await browser.close();
  console.log(JSON.stringify({ ok: true, frontendUrl, backendUrl }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
