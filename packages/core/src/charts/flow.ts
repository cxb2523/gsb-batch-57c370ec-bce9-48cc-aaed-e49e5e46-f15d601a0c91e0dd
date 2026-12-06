import { worth } from '../marks/common.js';
import { checkOrder, flowOf, fromLinks, sankeyOf } from '../marks/sankey.js';
import type { Grouped } from '../features/tooltip.js';
import { sunburst } from '../marks/sunburst.js';
import { fromTree, type Nested, type TreeColumns } from '../marks/tree.js';
import { treemap, type TreemapOptions } from '../marks/treemap.js';
import { plain } from '../equal.js';
import { percent } from '../text.js';
import type { Mark, Options } from '../types.js';
import { defined, easyChart, featuresOf, given, install, noAxes, sizeOf, unfocused } from './build.js';
import type { Build } from './controller.js';
import { asChart, bySeries, colorsFor, namesOf, numbersIn } from './defaults.js';
import { reader, type Field } from './fields.js';
import type { Column, Source } from './source.js';
import type { Base, SankeyProps, TreemapProps } from './types.js';

type LinkFields<R> = { source?: Field<R>; target?: Field<R>; value?: Field<R> };
type SankeyInput = Base &
  LinkFields<never> &
  Pick<SankeyProps<undefined>, 'blend' | 'text' | 'order' | 'labels'> & { data?: unknown };
type Links = ReturnType<typeof fromLinks> & { label: string; totals: Float64Array; rows: number[] };
type TreeInput = Base & Pick<TreemapProps, 'data' | 'shade' | 'text'>;
/** tops names the branches that take a colour each: the roots, or the children of a lone root. */
type Tree = TreeColumns & { tops: string[]; totals: Float64Array };

const SANKEY = 'sankeyChart';

// Only finite sizes are added up, so a total that is not finite is a sum past the largest number.
const formatTotal = (
  v: number,
  { number, locale }: { number: (v: number) => string; locale: Base['locale'] },
) => {
  if (Number.isFinite(v)) return number(v);
  const most = locale
    ? new Intl.NumberFormat(locale as string[], { notation: 'scientific' }).format(1.79e308)
    : '1.79e+308';
  return `over ${most}`;
};
/** Each node's larger of its sums in and out, every value taken times scale. */
const totalsOf = ({ nodes, source, target, value }: ReturnType<typeof fromLinks>, scale = 1) => {
  const [out, into] = [new Float64Array(nodes.length), new Float64Array(nodes.length)];
  value.forEach((v, i) => {
    out[source[i]!]! += worth(v) * scale;
    into[target[i]!]! += worth(v) * scale;
  });
  return out.map((v, i) => Math.max(v, into[i]!));
};
const hidden = (text: boolean | undefined) => (text === false ? false : undefined);
const MODES = ['name', 'value', 'share'];

/** What the mark writes on each node: the ids as `true` does, none, or a string per node. */
function written(
  text: Exclude<SankeyInput['text'], true | 'name'>,
  picked: Links,
  names: string[],
  { column }: ReturnType<typeof flowOf>,
  locale: Base['locale'],
) {
  if (typeof text !== 'function' && text !== 'value' && text !== 'share')
    return text ?? (names === picked.nodes ? undefined : names);
  const { totals } = picked;
  if (text === 'value') {
    const number = numbersIn(locale);
    return Array.from(totals, v => formatTotal(v, { number, locale }));
  }
  const share = percent(locale || undefined);
  const firstOf = (sums: Float64Array) => sums.reduce((sum, s, i) => (column[i] ? sum : sum + s), 0);
  const first = firstOf(totals);
  let scaled: Float64Array | undefined;
  let ofScaled = 0;
  const ratio = (i: number) => {
    if (Number.isFinite(first) && Number.isFinite(totals[i])) return totals[i]! / first;
    if (!scaled) {
      // A power of two scales exactly, so a sum past the largest number divides as it would unscaled.
      scaled = totalsOf(picked, 2 ** -64);
      ofScaled = firstOf(scaled);
    }
    return scaled[i]! / ofScaled;
  };
  return names.map((name, i) => {
    const part = first ? ratio(i) : undefined;
    if (text === 'share') return part === undefined ? '' : share(part);
    return text({ name, value: totals[i]!, share: part });
  });
}

function links<R>(s: Source<R>, p: LinkFields<R>, locale: SankeyInput['locale']): Links | undefined {
  const { kinds, fail, check, sole, read, numeric } = reader(s, SANKEY);
  if (!s.length) return undefined;
  if (s.shape)
    fail(
      'a list of numbers or pairs has no links',
      'rows or columns with fields for source, target and value',
    );
  const pool = check(
    [
      ['source', p.source],
      ['target', p.target],
      ['value', p.value],
    ],
    ['value'],
  );
  const named = pool.filter(f => kinds.get(f) === 'text');
  const end = (role: 'source' | 'target') =>
    p[role] ??
    named.shift() ??
    fail(`there is no field of text left for ${role}`, `${role} as a field of the nodes' names`);
  const from = end('source');
  const to = end('target');
  const value = sole('value', p.value, pool);

  const { values } = numeric(value, 'value');
  const ends = [
    read(from, 'the accessor source', 'source'),
    read(to, 'the accessor target', 'target'),
  ] as const;
  const namer = ({ kind, categories }: Column) =>
    namesOf(
      kind,
      categories,
      ends.filter(c => c.kind === kind).map(c => c.values),
      true,
      locale,
    );
  const [source, target] = ends;
  const [sourceName, targetName] = [namer(source), namer(target)];
  const list: Parameters<typeof fromLinks>[0] = [];
  const rows: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const [a, b] = [source.values[i]!, target.values[i]!];
    if (Number.isFinite(a) && Number.isFinite(b)) {
      list.push({ source: sourceName(a), target: targetName(b), value: values[i]! });
      rows.push(i);
    }
  }
  const flow = fromLinks(list);
  return {
    ...flow,
    label: typeof value === 'string' ? value : 'value',
    totals: totalsOf(flow),
    rows,
  };
}

export const sankeyBuild: Build<SankeyInput> = (p, { source: s, theme, palette, memo }) => {
  if (s.length) {
    for (const k of ['x', 'y', 'label', 'series'])
      if (given(p, k)) throw new Error(`${SANKEY}: use source, target and value, not ${k}`);
    noAxes(p, SANKEY);
  }
  if (typeof p.text === 'string' && !MODES.includes(p.text))
    throw new Error(
      `${SANKEY}: text takes true, false, 'name', 'value', 'share' or a function, not "${p.text}". Pass one of those.`,
    );
  asChart(SANKEY, () => checkOrder(p.order));
  const { labels } = p;
  if (
    labels != null &&
    (!plain(labels) ||
      Array.isArray(labels) ||
      Object.getOwnPropertyNames(labels).some(k => typeof labels[k] !== 'string'))
  )
    throw new Error(`${SANKEY}: labels takes an object of names by node id`);
  const picked = memo('fields', [s, p.source, p.target, p.value, String(p.locale)], () =>
    links(s, p, p.locale),
  );
  const colors = colorsFor(theme, p.colors, picked?.nodes ?? 0, palette);
  const writes =
    typeof p.text === 'function' || p.text === 'value' || p.text === 'share'
      ? p.text
      : p.text === false
        ? false
        : undefined;
  const names = picked && (labels ? bySeries(labels, picked.nodes, i => picked.nodes[i]!) : picked.nodes);
  const named = labels && (writes === undefined || typeof writes === 'function');
  const laid = JSON.stringify([p.order ?? [], named ? names : []]);
  const marks = memo('marks', [picked, p.blend, writes, String(p.locale), laid, ...colors], (): Mark[] => {
    if (!picked) return [];
    const { nodes, source, target, value, label } = picked;
    return asChart(SANKEY, () => {
      const flow = flowOf(picked);
      return [
        sankeyOf(
          defined({
            key: 'sankey',
            label,
            nodes,
            source,
            target,
            value,
            colors,
            blend: p.blend,
            order: p.order ?? undefined,
            text: written(writes, picked, names!, flow, p.locale),
          }),
          flow,
        ),
      ];
    });
  });
  const features = featuresOf({ ...p, zoom: false }, 0);
  const shown = picked && { ...picked, names: names!, number: numbersIn(p.locale), locale: p.locale };
  const ref = memo<{ current?: typeof shown }>('tooltip', [], () => ({}));
  const adopt = () => void (ref.current = shown);
  // A node's name and total, or a link's two ends and its value.
  const parts = (row: number) => {
    const now = ref.current!;
    const { names, source, target, value, totals, number } = now;
    const link = row - names.length;
    return link < 0
      ? [names[row]!, formatTotal(totals[row]!, now)]
      : [names[source[link]!]!, names[target[link]!]!, number(worth(value[link]!))];
  };
  const text: Grouped = {
    mode: 'nearest',
    text: (_label, _x, _y, row) => {
      const said = parts(row!);
      return `${said.slice(0, -1).join(' → ')}: ${said.at(-1)}`;
    },
    cells: (_label, _x, _y, row) => {
      const said = parts(row!);
      const headers = said.length === 2 ? ['node', 'value'] : ['source', 'target', 'value'];
      return said.map((value, i) => ({ header: headers[i]!, value }));
    },
  };
  return {
    options: { ...sizeOf(p), theme, frame: 'blank', marks },
    features,
    // With text: false or a mode, a change of labels leaves the mark as it was.
    texts: labels ? names : undefined,
    text,
    // A link's row follows the nodes' rows; a node stands for no one row.
    rowOf: (_, row) => picked?.rows[row - picked.nodes.length],
    unfocused: unfocused(SANKEY),
    adopt,
    use: () => {
      adopt();
      return install(features, text);
    },
  };
};

function grown(data: TreeInput['data'], name: string): Tree | undefined {
  if (!data || !Object.keys(data).length) return undefined;
  const tree = asChart(name, () => {
    const bad = (cause?: unknown) =>
      new Error('data must be a root { name, value, children } or a list of roots', { cause });
    try {
      const made = fromTree(data as Nested | Nested[]);
      if (made.nodes.some(n => typeof n !== 'string')) throw bad();
      return made;
    } catch (e) {
      throw e instanceof TypeError ? bad(e) : e;
    }
  });
  const { nodes, parent, value } = tree;
  const totals = new Float64Array(nodes.length);
  const leaf = new Uint8Array(nodes.length).fill(1);
  for (const at of parent) if (at >= 0) leaf[at] = 0;
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (leaf[i]) totals[i] = worth(value[i]!);
    if (parent[i]! >= 0) totals[parent[i]!]! += totals[i]!;
  }
  const below = (at: number) => nodes.filter((_, i) => parent[i] === at);
  const roots = below(-1);
  const children = roots.length === 1 ? below(0) : [];
  return { ...tree, totals, tops: children.length ? children : roots };
}

function trees(
  kind: 'treemap' | 'sunburst',
  frame: Options['frame'],
  draw: (o: TreemapOptions) => Mark,
): Build<TreeInput> {
  const name = `${kind}Chart`;
  return (p, { source: s, theme, palette, memo }) => {
    // The source stands for the data: a new one is made when the data or its version changes.
    const tree = memo('tree', [s], () => grown(p.data, name));
    if (tree) {
      for (const k of ['x', 'y', 'series', 'label', 'value', 'source', 'target'])
        if (given(p, k))
          throw new Error(`${name}: ${k} does not apply, as data is a tree of { name, value, children }`);
      noAxes(p, name);
    }
    const colors = colorsFor(theme, p.colors, tree?.tops ?? 0, palette);
    const marks = memo('marks', [tree, p.shade, hidden(p.text), ...colors], () => {
      if (!tree) return [];
      const { nodes, parent, value } = tree;
      return [
        draw(defined({ key: kind, nodes, parent, value, colors, shade: p.shade, text: hidden(p.text) })),
      ];
    });
    const features = featuresOf({ ...p, zoom: false }, 0);
    const shown = tree && { ...tree, number: numbersIn(p.locale), locale: p.locale };
    const ref = memo<{ current?: typeof shown }>('tooltip', [], () => ({}));
    const adopt = () => void (ref.current = shown);
    const parts = (row: number) => {
      const { nodes, parent, totals } = ref.current!;
      const path: string[] = [];
      for (let i = row; i >= 0; i = parent[i]!) path.push(nodes[i]!);
      return [path.reverse().join(' · '), formatTotal(totals[row]!, ref.current!)] as const;
    };
    const text: Grouped = {
      mode: 'nearest',
      text: (_label, _x, _y, row) => parts(row!).join(': '),
      cells: (_label, _x, _y, row) => {
        const [path, total] = parts(row!);
        return [
          { header: 'name', value: path },
          { header: 'value', value: total },
        ];
      },
    };
    return {
      options: { ...sizeOf(p), theme, frame, marks },
      features,
      text,
      unfocused: unfocused(name),
      adopt,
      use: () => {
        adopt();
        return install(features, text);
      },
    };
  };
}

export const sankeyChart = easyChart('sankey', sankeyBuild);
export const treemapBuild = trees('treemap', 'blank', treemap);
export const sunburstBuild = trees('sunburst', 'polar', sunburst);
export const treemapChart = easyChart('treemap', treemapBuild);
export const sunburstChart = easyChart('sunburst', sunburstBuild);
