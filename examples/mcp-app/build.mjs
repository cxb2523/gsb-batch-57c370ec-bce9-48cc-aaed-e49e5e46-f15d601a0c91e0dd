import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const out = new URL('./dist/viewer.html', import.meta.url);

/** The viewer as one HTML file with its script inline: a host serves an MCP App as a single document. */
async function viewer() {
  const { output } = await build({
    configFile: false,
    root: fileURLToPath(new URL('.', import.meta.url)),
    logLevel: 'silent',
    build: { write: false, modulePreload: false, rollupOptions: { input: 'viewer.src.html' } },
  });
  const html = output.find(o => o.type === 'asset' && o.fileName.endsWith('.html'));
  const chunks = output.filter(o => o.type === 'chunk');
  if (!html || chunks.length !== 1 || output.length !== 2)
    throw new Error(`expected one page and one script, got ${output.map(o => o.fileName).join(', ')}`);
  const tag = /<script type="module"[^>]*><\/script>/;
  const page = String(html.source);
  if (!tag.test(page)) throw new Error('no script tag to inline in the built page');
  const code = chunks[0].code.replaceAll('</script', '<\\/script');
  return page.replace(tag, () => `<script type="module">${code}</script>`);
}

if (import.meta.main) {
  await mkdir(new URL('.', out), { recursive: true });
  await writeFile(out, await viewer());
}
