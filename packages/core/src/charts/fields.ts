import type { Col } from '../types.js';
import type { Accessor, Column, Kind, Source, Zone } from './source.js';
import type { Labelled } from './types.js';

export type Field<R> = string | Accessor<R>;
export type FieldProps<R> = {
  x?: Field<R>;
  y?: Labelled<Field<R>> | readonly Labelled<Field<R>>[];
  y2?: Labelled<Field<R>> | readonly Labelled<Field<R>>[];
  series?: Field<R>;
  /** With series, the field that gives each series its group. */
  group?: string;
  r?: number | Field<R>;
  errorBars?: { low: Field<R>; high: Field<R>; axis?: 'x' | 'y' };
  /** A bar's colour per row: a field of CSS colours, or an accessor that returns one. */
  color?: Field<R>;
  xAxis?: false | Zone;
  /** The prop each field of y and then of y2 came from, where it is not those; nothing is then guessed for y. */
  roles?: readonly string[];
};
export type Family = 'xy' | 'scatter';
/** name is the series' id, which `hidden` and the lookups go by; label, where given, is what is shown for it. */
export type Series = {
  name: string;
  label?: string;
  x: Col;
  y: Col;
  r?: Col;
  low?: Col;
  high?: Col;
  /** Each row's own colour, where it has one. */
  colors?: (string | undefined)[];
  yAxis?: 'y2';
  /** The group its stack stands in, read from a field of the data. */
  inGroup?: string;
  /** The row of the data each row comes from; NaN where none does. */
  rows: Col;
};
export type Assigned = {
  x: { label: string; kind: Kind | 'index'; categories?: string[] };
  /** titled: the name is the single series' own label, which titles its axis. */
  y: { label: string; titled?: true; categories?: string[] };
  y2?: { label: string; titled?: true };
  ys: Series[];
  /** The error bars run along x: low and high are values on the x axis. */
  lying?: true;
  /** Without series, where some row has no place on x: the rows of the data that the rows of ys are. */
  rows?: number[];
  /** With series and firstSeen: the distinct x across all series in order of first appearance. */
  order?: number[];
};

export const list = <T>(f: T | readonly T[] | undefined): readonly T[] =>
  f === undefined ? [] : Array.isArray(f) ? f : [f as T];

const quote = (f: string) => `"${f}"`;
const BARE = Symbol('bare');

/** What a list of labelled fields gives a memo: field and label apart, as an inline object is new on every update. */
export const keysOf = <F>(f: Labelled<F> | readonly Labelled<F>[] | undefined) =>
  list(f).flatMap((g): unknown[] => (isLabelled(g) ? [g.field, g.label] : [g, BARE]));

const isLabelled = <F>(f: Labelled<F>): f is { field: F; label: string } =>
  typeof f === 'object' && f !== null;

/** A series' id: a field's name the first time, else its label or `unnamed`, numbered as `label (2)` when taken. */
export function idsOf<R>(
  fields: readonly Field<R>[],
  labels: readonly (string | undefined)[],
  unnamed: (i: number, taken: ReadonlySet<string>) => string,
): string[] {
  const taken = new Set(fields.filter(f => typeof f === 'string'));
  const seen = new Set<Field<R>>();
  return fields.map((f, i) => {
    const first = typeof f === 'string' && !seen.has(f);
    seen.add(f);
    if (first) return f;
    const base = typeof f === 'string' ? f : (labels[i] ?? unnamed(i, taken));
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base} (${n})`;
    taken.add(id);
    return id;
  });
}

export function reader<R>(s: Source<R>, name: string) {
  const own = <T>(read: () => T): T => {
    try {
      return read();
    } catch (e) {
      throw new Error(`${name}: ${(e as Error).message}`, { cause: e });
    }
  };
  const fields = own(() => s.fields());
  const kinds = new Map(fields.map(f => [f, own(() => s.kind(f))]));
  const unplottable = (f: string) => {
    if (kinds.get(f)) return false;
    try {
      s.column(f);
      return false;
    } catch {
      return true;
    }
  };
  const describe = (f: string) => kinds.get(f) ?? (unplottable(f) ? 'not plottable' : 'no values');
  const fail = (why: string, pass: string, cause?: unknown): never => {
    const list = fields.length
      ? `The fields are ${fields.map(f => `${f} (${describe(f)})`).join(', ')}`
      : 'There are no fields';
    throw new Error(`${name}: ${why}. ${list}. Pass ${pass}.`, { cause });
  };

  const check = (
    roles: readonly (readonly [string, Field<R> | undefined])[],
    numberRoles: readonly string[],
  ) => {
    for (const [role, f] of roles) {
      if (typeof f !== 'string') continue;
      if (!kinds.has(f)) {
        // fields() lists only the keys of the first rows, so a named field is looked up in every row
        const kind = ((): Kind | undefined | null => {
          try {
            return s.kind(f);
          } catch {
            return null;
          }
        })();
        if (kind === null || (!kind && !unplottable(f)))
          fail(`there is no field ${quote(f)}`, `${role} as one of these fields`);
        kinds.set(f, kind ?? undefined);
      }
      if (unplottable(f))
        fail(`${quote(f)} holds values that are not numbers, dates or text`, `${role} as another field`);
      const kind = kinds.get(f);
      if (numberRoles.includes(role) && kind && kind !== 'number')
        fail(`${role} ${quote(f)} is ${kind}, not numbers`, `${role} as a field of numbers`);
    }
    const names = roles.map(([, f]) => f);
    return fields.filter(f => kinds.get(f) && !names.includes(f));
  };
  const noNumbers = (role: string): never => {
    const asText = fields.filter(
      f =>
        kinds.get(f) === 'text' &&
        own(() => s.column(f)).categories!.every(c => c.trim() !== '' && Number.isFinite(Number(c))),
    );
    const hint = asText.length
      ? `; ${asText.map(quote).join(', ')} ${asText.length > 1 ? 'hold' : 'holds'} numbers as text: convert them with Number()`
      : '';
    return fail(`there is no field of numbers for ${role}${hint}`, `${role} as a field of numbers`);
  };
  const sole = (role: string, named: Field<R> | undefined, pool: readonly string[]): Field<R> => {
    if (named !== undefined) return named;
    const numbers = pool.filter(f => kinds.get(f) === 'number');
    if (numbers.length > 1)
      fail(
        `${numbers.map(quote).join(', ')} are all fields of numbers, so ${role} cannot be guessed`,
        `${role} as one of them`,
      );
    return numbers[0] ?? noNumbers(role);
  };
  const read = (f: Field<R>, what: string, role: string, zone?: Zone): Column => {
    if (typeof f === 'string') return own(() => s.column(f, zone));
    try {
      return s.column(f, zone);
    } catch (e) {
      return fail(`${what} cannot be read: ${(e as Error).message}`, `${role} as another field`, e);
    }
  };
  const numeric = (f: Field<R>, role: string, nth = '', orText = false): Column => {
    const what = typeof f === 'string' ? `${role} ${quote(f)}` : `the accessor ${role}${nth}`;
    const c = read(f, what, role);
    if (c.kind !== 'number' && !(orText && c.kind === 'text')) {
      const wanted = orText ? 'numbers or text' : 'numbers';
      fail(`${what} is ${c.kind}, not ${wanted}`, `${role} as a field of ${wanted}`);
    }
    return c;
  };
  /** The fields of a list that may label them, and the labels apart. */
  const unlabel = (fs: readonly Labelled<Field<R>>[], role: (i: number) => string) => {
    const labels = fs.map((f, i) => {
      if (!isLabelled(f)) return undefined;
      if (s.length && (typeof f.label !== 'string' || !['string', 'function'].includes(typeof f.field)))
        fail(
          `${role(i)} ${JSON.stringify(f)} is not a field, an accessor or { field, label }`,
          `${role(i)} as one of these fields`,
        );
      return f.label;
    });
    return { fields: fs.map(f => (isLabelled(f) ? f.field : f)), labels };
  };
  return { kinds, fail, check, noNumbers, sole, read, numeric, unlabel };
}

export function assign<R>(
  s: Source<R>,
  props: FieldProps<R>,
  family: Family,
  name: string,
  firstSeen = false,
): Assigned {
  const p: FieldProps<R> =
    s.shape === 'numbers'
      ? { xAxis: props.xAxis, y: 'value' }
      : s.shape === 'pairs'
        ? { xAxis: props.xAxis, x: 'x', y: 'y' }
        : props;
  const { kinds, fail, check, noNumbers, read, numeric, unlabel } = reader(s, name);
  const role = (i: number, otherwise: string) => p.roles?.[i] ?? otherwise;
  const { fields: named, labels } = unlabel(list(p.y), i => role(i, 'y'));
  const { fields: named2, labels: labels2 } = unlabel(list(p.y2), i => role(named.length + i, 'y2'));
  const labelled = (fs: readonly Field<R>[], ls: readonly (string | undefined)[]) => {
    const own = fs.length === 1 ? ls[0] : undefined;
    return own === undefined
      ? { label: fs.length === 1 && typeof fs[0] === 'string' ? fs[0] : '' }
      : { label: own, titled: true as const };
  };
  const second = named2.length ? { y2: labelled(named2, labels2) } : {};
  if (!s.length) {
    const own = labelled(named, labels);
    return { x: { label: '', kind: 'index' }, y: own.titled ? own : { label: '' }, ...second, ys: [] };
  }
  const r = family === 'scatter' && typeof p.r !== 'number' ? p.r : undefined;
  const roles: [string, Field<R> | undefined][] = [
    ['x', p.x],
    ...named.map((f, i) => [role(i, 'y'), f] as [string, Field<R>]),
    ...named2.map((f, i) => [role(named.length + i, 'y2'), f] as [string, Field<R>]),
    ['series', p.series],
    ['group', p.group],
    ['r', r],
    ['errorBars.low', p.errorBars?.low],
    ['errorBars.high', p.errorBars?.high],
    ['color', p.color],
  ];
  const pool = check(roles, [
    ...(family === 'scatter' ? [] : ['y']),
    'y2',
    'r',
    'errorBars.low',
    'errorBars.high',
    ...(p.roles ?? []),
  ]);
  const first = (k: Kind, not?: Field<R>) => pool.find(f => kinds.get(f) === k && f !== not);
  let x = p.x;
  if (x === undefined && family === 'scatter') x = first('time') ?? first('number');
  else if (x === undefined) {
    x = first('time') ?? first('text');
    const numbers = pool.filter(f => kinds.get(f) === 'number');
    if (x === undefined && numbers.length > (named.length || p.roles ? 0 : 1)) x = numbers[0];
  }
  const xField = x;
  const left = pool.filter(f => f !== xField && kinds.get(f) === 'number');
  const ys = named.length || p.roles ? named : family === 'scatter' ? left.slice(0, 1) : left;

  if (family === 'scatter') {
    if (named.length > 1) fail('a scatter chart has one y', 'y as one field');
    if (!ys.length || (x === undefined && !s.shape))
      fail('a scatter chart needs two fields of numbers or dates', 'x and y as fields of numbers or dates');
  } else if (!ys.length && !p.roles) noNumbers('y');
  const leftText = pool.find(f => f !== x && kinds.get(f) === 'text');
  if (family === 'xy' && p.series === undefined && !named2.length && !p.roles && leftText !== undefined)
    fail(
      `${quote(leftText)} is text, so the rows look like long data with one row per series and x`,
      `series: '${leftText}'`,
    );
  if (named2.length) {
    if (p.series !== undefined) fail('series and y2 do not go together', 'series or y2, not both');
    if (p.errorBars) fail('errorBars and y2 do not go together', 'errorBars or y2, not both');
  }
  if (p.errorBars?.axis !== undefined && family !== 'scatter')
    fail('errorBars.axis applies to scatterChart only', 'errorBars without axis');
  if (p.series !== undefined && ys.length > 1) fail('with series there is one y', 'y as one field');
  if (p.errorBars && ys.length > 1) fail('with errorBars there is one y', 'y as one field');

  const drawn = [...ys, ...named2];
  const twice = named2.find((f): f is Field<R> & string => typeof f === 'string' && ys.includes(f));
  if (twice !== undefined) fail(`${quote(twice)} is named in both y and y2`, 'it in one of them');
  const again = named2.find(
    (f, i): f is Field<R> & string => typeof f === 'string' && named2.indexOf(f) !== i,
  );
  if (again !== undefined) fail(`${quote(again)} is named twice in y2`, 'it once');
  const yLabels = ys === named ? labels : ys.map(() => undefined);
  const shown = [...yLabels, ...labels2];
  const names = idsOf(drawn, shown, (i, taken) => {
    let n = i + 1;
    while (taken.has(`y${n}`)) n++;
    return `y${n}`;
  });
  const yColumns = drawn.map((f, i) =>
    p.roles
      ? numeric(f, p.roles[i]!)
      : i < ys.length
        ? numeric(f, 'y', `${i + 1}`, family === 'scatter')
        : numeric(f, 'y2'),
  );
  const yCategories = yColumns[0]!.categories;
  const along = p.errorBars && (p.errorBars.axis ?? (yCategories ? 'x' : 'y'));
  if (yCategories && along === 'y')
    fail('errorBars along y do not apply to a text y', "errorBars.axis as 'x', or y as a field of numbers");
  const rColumn = r === undefined ? undefined : numeric(r, 'r', '1').values;
  const bounds = p.errorBars && {
    low: numeric(p.errorBars.low, 'errorBars.low').values,
    high: numeric(p.errorBars.high, 'errorBars.high').values,
  };
  const paint = p.color === undefined ? undefined : read(p.color, 'the accessor color', 'color');
  if (paint && paint.kind !== 'text' && Array.from(paint.values).some(v => Number.isFinite(v)))
    fail(
      `${typeof p.color === 'string' ? `color ${quote(p.color)}` : 'the accessor color'} is ${paint.kind}, not CSS colours as text`,
      'color as a field of CSS colours',
    );
  const xColumn = x === undefined ? undefined : read(xField!, 'the accessor x', 'x', p.xAxis || undefined);
  if (along === 'x' && xColumn?.kind !== 'number')
    fail('errorBars along x need an x of numbers', 'x as a field of numbers, or leave out errorBars');
  const xs = xColumn?.values ?? Float64Array.from({ length: s.length }, (_, i) => i);

  const kept: number[] = [];
  for (let i = 0; i < s.length; i++)
    if (Number.isFinite(xs[i]) && (!rColumn || Number.isFinite(rColumn[i]))) kept.push(i);
  const at = (c: Col, rows: number[]) => (rows.length === s.length ? c : Float64Array.from(rows, i => c[i]!));
  const series = (id: string, rows: number[], y: Col, label?: string): Series => ({
    name: id,
    ...(label !== undefined && { label }),
    x: at(xs, rows),
    rows,
    y: at(y, rows),
    ...(rColumn && { r: at(rColumn, rows) }),
    ...(bounds && { low: at(bounds.low, rows), high: at(bounds.high, rows) }),
    ...(paint && { colors: rows.map(i => paint.categories?.[paint.values[i]!]) }),
  });

  let out: Series[];
  let order: Set<number> | undefined;
  if (p.series === undefined)
    out = names.map((n, i) => ({
      ...series(n, kept, yColumns[i]!.values, shown[i]),
      ...(i >= ys.length && { yAxis: 'y2' as const }),
    }));
  else {
    const by = read(p.series, 'the accessor series', 'series');
    const sort = p.group === undefined ? undefined : read(p.group, 'the accessor group', 'group');
    const groups = new Map<number, number[]>();
    if (firstSeen) order = new Set();
    for (const i of kept) {
      const v = by.values[i]!;
      if (Number.isNaN(v)) continue;
      order?.add(xs[i]!);
      const rows = groups.get(v);
      if (rows) rows.push(i);
      else groups.set(v, [i]);
    }
    out = [...groups].map(([v, rows]) => {
      const id = by.categories?.[v] ?? String(v);
      const own = series(id, rows, yColumns[0]!.values);
      if (!sort) return own;
      const names = new Set<string>();
      for (const i of rows) {
        const g = sort.values[i];
        if (g !== undefined && !Number.isNaN(g)) names.add(sort.categories?.[g] ?? String(g));
      }
      const [inGroup, other] = names;
      if (other !== undefined)
        fail(
          `series ${quote(id)} is in two groups, ${quote(inGroup!)} and ${quote(other)}`,
          'group as a field with one value per series',
        );
      return inGroup === undefined ? own : { ...own, inGroup };
    });
  }
  return {
    x: {
      label: typeof x === 'string' ? x : '',
      kind: xColumn?.kind ?? 'index',
      ...(xColumn?.categories && { categories: xColumn.categories }),
    },
    y: { ...labelled(ys, yLabels), ...(yCategories && { categories: yCategories }) },
    ...second,
    ys: out,
    ...(p.series === undefined && kept.length < s.length && { rows: kept }),
    ...(order && { order: [...order] }),
    ...(along === 'x' && { lying: true as const }),
  };
}
