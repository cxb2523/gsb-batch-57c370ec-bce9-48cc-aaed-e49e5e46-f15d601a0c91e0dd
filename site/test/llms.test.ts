import { readFileSync } from 'node:fs';
import type { APIContext } from 'astro';
import { describe, expect, test } from 'vitest';
import { chartNames, referencePath } from '../src/examples/define';
import { examples, unlisted } from '../src/examples/index';
import { featureNames, markNames } from '../src/examples/tree';
import { type Guide, llms } from '../src/llms';
import { GET } from '../src/pages/llms-full.txt';

const frontmatter = import.meta.glob<Omit<Guide, 'id'>>('../src/content/guides/*.mdx', {
  eager: true,
  import: 'frontmatter',
});
const guides = Object.entries(frontmatter).map(([file, data]) => ({
  id: file.split('/').pop()!.replace('.mdx', ''),
  ...data,
}));

const site = new URL('https://swiftplot.dev');
const text = llms(site, guides);
const links = [...text.matchAll(/^- \[[^\]]+\]\(([^)]+)\): \S/gm)].map(m => m[1]);

describe('llms()', () => {
  test('is in the llms.txt form: a title, a summary, then sections of one-line links', () => {
    const [head, ...sections] = text.split(/^(?=## )/m);
    expect(head).toMatch(/^# swiftplot\n\n> \S/);
    expect(sections.map(s => s.split('\n')[0])).toEqual([
      '## Docs',
      '## Reference',
      '## Examples',
      '## Optional',
    ]);
    for (const s of sections)
      for (const line of s.split('\n').slice(1).filter(Boolean))
        expect(line).toMatch(/^- \[[^\]]+\]\(https:\/\/swiftplot\.dev\/[^)]*\): \S/);
  });

  test('links every listed example, every reference page and every guide, and no unlisted example', () => {
    expect(guides.length).toBeGreaterThan(0);
    const pages = links.map(l => new URL(l!).pathname);
    for (const id of examples.keys()) expect(pages).toContain(`/examples/${id}`);
    expect(chartNames).toHaveLength(16);
    expect(pages).toEqual(
      expect.arrayContaining([
        '/reference/radial-bar-chart',
        '/reference/pie-chart',
        '/reference/combo-chart',
      ]),
    );
    for (const name of [...chartNames, 'plot', 'scales', ...markNames, ...featureNames])
      expect(pages).toContain(referencePath(name));
    for (const g of guides) expect(pages).toContain(`/guides/${g.id}`);
    for (const e of unlisted) expect(pages).not.toContain(`/examples/${e.id}`);
    expect(pages).toContain('/llms-full.txt');
    expect(pages).toContain('/changelog');
  });

  test("describes each guide by its llms note, which leaves out the site's own controls", () => {
    for (const g of guides.filter(g => g.llms)) {
      expect(text).toContain(`/guides/${g.id}): ${g.llms}\n`);
      expect(text).not.toContain(g.summary);
    }
    expect(text).not.toMatch(/top bar/i);
  });
});

test('llms-full.txt gives the explicit API the overlay, its callbacks and the axis rule of onLayout', () => {
  const full = readFileSync(new URL('../../llms-full.txt', import.meta.url), 'utf8');
  const section = full.split(/^(?=## )/m).find(s => s.startsWith('## 5. The explicit API'));
  for (const name of ['overlay', 'onLayout', 'onHover', 'to', 'from'])
    expect(section).toContain(`\`${name}\``);
});

test('llms-full.txt has a section for each feature of 0.7, a Testing section, and their props in the props table', () => {
  const full = readFileSync(new URL('../../llms-full.txt', import.meta.url), 'utf8');
  for (const heading of [
    '### Series labels, a donut centre, a number locale',
    '### Keyboard and screen readers',
    '### A data table',
    '### Export to PNG',
    '### The custom element',
    '## 7. Testing',
  ])
    expect(full).toContain(`\n${heading}\n`);
  const props = full.split('### Every prop (there are no others)')[1]!.split('\n### ')[0];
  for (const name of ['a11y', 'table', 'locale']) expect(props).toContain(`| \`${name}\` |`);
});

test('llms-full.txt has a section for bar labels and lying bars, and the props of 0.8 in the props table', () => {
  const full = readFileSync(new URL('../../llms-full.txt', import.meta.url), 'utf8');
  for (const heading of ['### Labels on bars', '### Bars lying down'])
    expect(full).toContain(`\n${heading}\n`);
  expect(full.split('\n### Bars lying down\n')[1]!.split('```')[0]).toContain('horizontal: true');
  const props = full.split('### Every prop (there are no others)')[1]!.split('\n### ')[0];
  for (const name of ['text', 'horizontal', 'grid']) expect(props).toContain(`| \`${name}\` |`);
  expect(props).toContain('source');
});

test('llms-full.txt has a section for colours and a font from CSS, with every variable and refresh()', () => {
  const full = readFileSync(new URL('../../llms-full.txt', import.meta.url), 'utf8');
  const section = full.split('\n### Colours and a font from CSS\n')[1]!.split('\n### ')[0];
  for (const name of ['text', 'muted', 'grid', 'surface', 'border', 'color-1', 'font-size'])
    expect(section).toContain(`--swiftplot-${name}`);
  expect(section).toContain('chart.refresh()');
  expect(full).not.toContain('it holds no methods');
});

test('llms-full.txt says where the installed copy is, has the props of 0.9 in the props tables and a dashboard section', () => {
  const full = readFileSync(new URL('../../llms-full.txt', import.meta.url), 'utf8');
  expect(full.split('\n## ')[0]).toContain('`node_modules/swiftplot/llms-full.txt`');
  expect(full).toContain('\n### A dashboard in Next.js\n');
  const props = full.split('### Every prop (there are no others)')[1]!.split('\n### ')[0];
  for (const name of ['focused', 'follow', 'color', 'shapes', 'dash', 'dashes', 'dashFrom'])
    expect(props).toContain(`| \`${name}\` |`);
});

test('llms-full.txt has the props of 0.10 in the props tables and a recipe each for a survival curve and a compared period', () => {
  const full = readFileSync(new URL('../../llms-full.txt', import.meta.url), 'utf8');
  for (const heading of ["### A survival curve's tooltip", '### Compare with the previous period'])
    expect(full).toContain(`\n${heading}\n`);
  expect(full.split("\n### A survival curve's tooltip\n")[1]!.split('```')[1]).toContain('hit: true');
  expect(full.split('\n### Compare with the previous period\n')[1]!.split('```')[1]).toContain(
    'compare: { days',
  );
  const props = full.split('### Every prop (there are no others)')[1]!.split('\n### ')[0];
  for (const name of ['group', 'hit', 'sparkline', 'compare']) expect(props).toContain(`| \`${name}\` |`);
  expect(props).toContain('timeZone');
  const sankey = props.split('\n').find(row => row.startsWith('| `sankeyChart` |'));
  for (const name of ['order', 'labels', "'share'"]) expect(sankey).toContain(`\`${name}\``);
  expect(props.split('\n').find(row => row.startsWith('| `pieChart` |'))).toContain("'outside'");
  const marks = full.split('Marks, each with its smallest call:')[1]!.split('```')[1]!.split('\n');
  expect(marks.find(line => line.startsWith('arcs('))).toContain('outside: true');
  expect(marks.find(line => line.startsWith('sankey('))).toContain('text: a string per node');
});

test('llms-full.txt has the props of 0.11: tooltip on <Plot> and mount(), tickWidth, yAxis.reverse and the text of an error bar', () => {
  const full = readFileSync(new URL('../../llms-full.txt', import.meta.url), 'utf8');
  const props = full.split('### Every prop (there are no others)')[1]!.split('\n### ')[0]!;
  expect(props).toContain('| `tickWidth` |');
  expect(props.split('\n').find(row => row.startsWith('| `yAxis` |'))).toContain('reverse');
  expect(props.split('\n').find(row => row.startsWith('| `errorBars` |'))).toContain('7 (5 – 8)');
  expect(full.split('\n### In React and Vue\n')[1]!.split('\n## ')[0]).toContain('tooltip={tip}');
  expect(full).toContain('A text y is a list and reads from the top');
});

test('/llms-full.txt is the root llms-full.txt byte for byte', async () => {
  const response = await GET({} as APIContext);
  expect(Buffer.from(await response.arrayBuffer())).toEqual(
    readFileSync(new URL('../../llms-full.txt', import.meta.url)),
  );
});
