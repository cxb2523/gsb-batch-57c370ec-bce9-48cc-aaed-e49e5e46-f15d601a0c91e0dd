// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toBlob } from 'swiftplot';
import { lineChart } from 'swiftplot/charts';
import { expect, test } from 'vitest';

const guide = readFileSync(join(import.meta.dirname, '../src/content/guides/export.mdx'), 'utf8');
const snippet = /```js\n(async function exportAt[\s\S]*?)```/.exec(guide)![1]!;
// oxlint-disable-next-line no-implied-eval -- runs the exact snippet a reader copies
const exportAt = new Function('lineChart', 'toBlob', `${snippet}; return exportAt;`)(lineChart, toBlob) as (
  props: object,
  width: number,
  height: number,
) => Promise<Blob>;

test("the guide's exportAt removes its off-screen host when the chart throws as it is made", async () => {
  const before = document.body.childElementCount;
  await expect(exportAt({ data: [{ v: 1 }], y: 'nope' }, 1100, 400)).rejects.toThrow(/nope/);
  expect(document.body.childElementCount).toBe(before);
});
