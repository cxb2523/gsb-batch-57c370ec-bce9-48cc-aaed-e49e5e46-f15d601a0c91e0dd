import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { build, type Rolldown } from 'vite';
import { expectChartDrawn, hover, tooltipOf, watch } from './charts';

const host = new URL('../host/csp/', import.meta.url);
const STRICT = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:";
const NONCED =
  "default-src 'self'; script-src 'nonce-script-nonce'; style-src 'nonce-style-nonce'; img-src 'self' data:";

// One build per entry: two in one build could share a chunk, which the page would not be served.
const bundle = async (name: string) => {
  const out = (await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, minify: false, rollupOptions: { input: fileURLToPath(new URL(name, host)) } },
  })) as Rolldown.RolldownOutput;
  return out.output.find((o): o is Rolldown.OutputChunk => o.type === 'chunk' && o.isEntry)!.code;
};
let entry: string;
let element: string;
test.beforeAll(async () => {
  [entry, element] = await Promise.all([bundle('entry.ts'), bundle('element.ts')]);
});

async function open(page: Page, name: string, policy: string) {
  const files: Record<string, [string, string]> = {
    [`${name}.html`]: [readFileSync(new URL(`${name}.html`, host), 'utf8'), 'text/html'],
    'entry.js': [entry, 'text/javascript'],
    'element.js': [element, 'text/javascript'],
    'page.css': [readFileSync(new URL('page.css', host), 'utf8'), 'text/css'],
    'styles.css': [
      readFileSync(new URL(import.meta.resolve('@swiftplot/react/styles.css')), 'utf8'),
      'text/css',
    ],
  };
  await page.route(
    url => url.pathname.startsWith('/csp/'),
    route => {
      const [body, type] = files[new URL(route.request().url()).pathname.slice('/csp/'.length)] ?? [];
      if (body === undefined) return route.fulfill({ status: 404 });
      return route.fulfill({ body, contentType: type, headers: { 'content-security-policy': policy } });
    },
  );
  await page.addInitScript(() => {
    const seen: string[] = ((globalThis as { violations?: string[] }).violations = []);
    document.addEventListener('securitypolicyviolation', e =>
      seen.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
  });
  const errors = watch(page);
  await page.goto(`/csp/${name}.html`);
  return errors;
}

for (const [name, policy] of [
  ['self', STRICT],
  ['nonce', NONCED],
] as const)
  test(`a core chart and both wrappers draw under ${policy}`, async ({ page }) => {
    const errors = await open(page, name, policy);
    for (const id of ['core', 'react', 'vue']) {
      const chart = page.locator(`#${id}`);
      await expectChartDrawn(page, chart);
      if (id !== 'core') expect(await chart.locator('> div').evaluate(e => e.clientHeight)).toBe(240);
      await hover(page, chart);
      await expect(tooltipOf(chart)).toBeVisible();
    }
    expect(await page.evaluate(() => (globalThis as { violations?: string[] }).violations)).toEqual([]);
    expect(errors).toEqual([]);
  });

test(`<swift-plot> draws at its fallback height under ${STRICT}, with no stylesheet`, async ({ page }) => {
  const errors = await open(page, 'element', STRICT);
  const chart = page.locator('#element');
  await expectChartDrawn(page, chart);
  expect(await chart.evaluate(e => e.clientHeight)).toBe(300);
  await hover(page, chart);
  await expect(tooltipOf(chart)).toBeVisible();
  expect(await page.evaluate(() => (globalThis as { violations?: string[] }).violations)).toEqual([]);
  expect(errors).toEqual([]);
});
