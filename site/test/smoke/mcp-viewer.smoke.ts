import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { expectChartDrawn, watch } from './charts';

const example = new URL('../../../examples/mcp-app/', import.meta.url);
// The policy a host applies when the resource declares no csp, verbatim from the MCP Apps specification (2026-01-26).
const CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; connect-src 'none';";

// A host as the specification draws it: it answers ui/initialize, waits for initialized, then sends the tool's input and result.
const HOST = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>stub MCP Apps host</title></head>
  <body>
    <iframe src="/mcp/viewer.html" sandbox="allow-scripts" style="width: 640px; height: 420px; border: 0"></iframe>
    <script>
      const frame = document.querySelector('iframe');
      const post = message => frame.contentWindow.postMessage({ jsonrpc: '2.0', ...message }, '*');
      window.seen = [];
      window.ready = new Promise(resolve => {
        addEventListener('message', ({ source, data }) => {
          if (source !== frame.contentWindow) return;
          seen.push(data.method);
          if (data.method === 'ui/initialize')
            post({
              id: data.id,
              result: {
                protocolVersion: data.params.protocolVersion,
                hostInfo: { name: 'stub host', version: '1.0.0' },
                hostCapabilities: {},
                hostContext: { theme: 'light', displayMode: 'inline' },
              },
            });
          if (data.method === 'ui/notifications/initialized') resolve();
        });
      });
      window.deliver = (args, result) => {
        post({ method: 'ui/notifications/tool-input', params: { arguments: args } });
        post({ method: 'ui/notifications/tool-result', params: result });
      };
    </script>
  </body>
</html>`;

let viewer: string;
test.beforeAll(() => {
  execFileSync(process.execPath, [fileURLToPath(new URL('build.mjs', example))]);
  viewer = readFileSync(new URL('dist/viewer.html', example), 'utf8');
});

const spec = {
  chart: 'line',
  props: {
    data: [
      { day: 1, visits: 120 },
      { day: 2, visits: 180 },
      { day: 3, visits: 150 },
      { day: 4, visits: 210 },
    ],
    x: 'day',
    y: 'visits',
  },
};

async function open(page: Page) {
  await page.route('**/mcp/host.html', route => route.fulfill({ body: HOST, contentType: 'text/html' }));
  await page.route('**/mcp/viewer.html', route =>
    route.fulfill({ body: viewer, contentType: 'text/html', headers: { 'content-security-policy': CSP } }),
  );
  await page.addInitScript(() => {
    const seen: string[] = ((globalThis as { violations?: string[] }).violations = []);
    document.addEventListener('securitypolicyviolation', e =>
      seen.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  const errors = watch(page);
  await page.goto('/mcp/host.html');
  await page.evaluate(() => (window as unknown as { ready: Promise<void> }).ready);
  const frame = page.frames().find(f => f.url().endsWith('/mcp/viewer.html'))!;
  const deliver = (args: unknown, result: unknown) =>
    page.evaluate(
      ([args, result]) =>
        (window as unknown as { deliver(a: unknown, r: unknown): void }).deliver(args, result),
      [args, result],
    );
  const violations = () => frame.evaluate(() => (globalThis as { violations?: string[] }).violations);
  return { errors, deliver, violations, view: page.frameLocator('iframe') };
}

test('the MCP viewer completes the handshake and draws the chart of a tool result under the default CSP', async ({
  page,
}) => {
  const { errors, deliver, violations, view } = await open(page);
  const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect((await seen()).slice(0, 2)).toEqual(['ui/initialize', 'ui/notifications/initialized']);
  await deliver(spec, {
    content: [{ type: 'text', text: 'A line chart of 4 rows.' }],
    structuredContent: spec,
  });
  await expectChartDrawn(page, view.locator('swift-plot'));
  await expect(view.getByRole('alert')).toBeHidden();
  await expect.poll(seen).toContain('ui/notifications/size-changed');
  expect(await violations()).toEqual([]);
  expect(errors).toEqual([]);
});

test('the MCP viewer shows the error of a spec that fails the envelope check and keeps the last chart', async ({
  page,
}) => {
  const { errors, deliver, violations, view } = await open(page);
  await deliver(spec, { content: [], structuredContent: spec });
  const chart = view.locator('swift-plot');
  await expectChartDrawn(page, chart);

  const bad = { chart: 'line', props: [1, 2, 3] };
  await deliver(bad, { content: [], structuredContent: bad });
  await expect(view.getByRole('alert')).toHaveText('swift-plot: a spec is { chart: string, props: object }');
  await expectChartDrawn(page, chart);

  await deliver({}, { isError: true, content: [{ type: 'text', text: 'Not a swiftplot line chart' }] });
  await expect(view.getByRole('alert')).toHaveText('Not a swiftplot line chart');
  expect(await violations()).toEqual([]);
  expect(errors).toEqual([]);
});
