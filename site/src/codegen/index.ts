import { plain as isObject } from 'swiftplot/charts';
import { resolve, type ChartName, type EasyExample, type Example, type State } from '../examples/define';
import { contents, isNode } from '../examples/tree';
import type { Entry } from '../reference/extract';
import type { Framework } from '../scripts/preferences';
import { importOf, js, literal, packages, type Prop } from './js';
import { plotCode, printer } from './plot';
import { react } from './react';
import { keyword, plain, text, type Token } from './tokens';
import { setup, vue } from './vue';

export type Defaults = Readonly<Record<string, string>>;

export const defaults = (entries: readonly Entry[]): Defaults =>
  Object.fromEntries(entries.flatMap(e => (e.default === undefined ? [] : [[e.name, e.default]])));

export const frameworks: Record<Framework, { file: string; packages: string }> = {
  js: { file: 'chart.js', packages: 'swiftplot' },
  react: { file: 'Chart.tsx', packages: 'swiftplot @swiftplot/react' },
  vue: { file: 'Chart.vue', packages: 'swiftplot @swiftplot/vue' },
};

const isDefault = (defaults: Defaults, name: string, value: unknown) =>
  ['string', 'number', 'boolean'].includes(typeof value) && defaults[name] === text(literal(value));

/** The light theme's --c1, --c2 and --c3 in tokens.css; a stylesheet cannot be imported where the smoke tests read the examples. */
export const siteColors = ['#0891b2', '#2563eb', '#9333ea'];

export function props(definition: EasyExample, state: State, defaults: Defaults) {
  return Object.entries(resolve(definition, state)).flatMap(([name, value]): [string, unknown][] => {
    if (name === 'data') return definition.live || value === contents(definition.data) ? [] : [[name, value]];
    if (isDefault(defaults, name, value)) return [];
    if (Array.isArray(value) || !isObject(value) || isNode(value)) return [[name, value]];
    const kept = Object.entries(value).filter(([k, v]) => !isDefault(defaults, `${name}.${k}`, v));
    return kept.length || !Object.keys(value).length ? [[name, Object.fromEntries(kept)]] : [];
  });
}

const componentOf = (chart: ChartName) => chart[0]!.toUpperCase() + chart.slice(1);

function plotSignature(framework: Framework): Token[] {
  if (framework === 'vue')
    return [
      ...setup,
      ...importOf('{ Plot, type PlotProps }', packages.vue),
      plain('\n'),
      keyword('const'),
      plain(
        ' options: PlotProps = { marks: [] };\n</script>\n\n<template>\n  <Plot v-bind="options" />\n</template>\n',
      ),
    ];
  if (framework === 'react')
    return [...importOf('{ Plot }', packages.react), plain('\n<Plot {...options} />\n')];
  return [
    ...importOf('{ plot }', 'swiftplot'),
    plain('\n'),
    keyword('const'),
    plain(' chart = plot(el, options);\nchart.update(partialOptions);\nchart.destroy();\n'),
  ];
}

export function signature(framework: Framework, chart: ChartName | 'plot'): Token[] {
  if (chart === 'plot') return plotSignature(framework);
  const name = framework === 'js' ? chart : componentOf(chart);
  if (framework === 'vue') return vue(name, { file: 'rows.json' }, []);
  const head = [...importOf(`{ ${name} }`, packages[framework]), plain('\n')];
  if (framework === 'react') return [...head, plain(`<${name} data={rows} {...props} />\n`)];
  return [
    ...head,
    keyword('const'),
    plain(` chart = ${name}(el, props);\nchart.update(partialProps);\nchart.destroy();\n`),
  ];
}

export function code(framework: Framework, definition: Example, state: State, defaults: Defaults): Token[] {
  if (definition.kind === 'plot') return plotCode(framework, definition, state);
  const { chart, data, live, palette } = definition;
  const shown = props(definition, state, defaults);
  if (!palette && !shown.some(([name]) => name === 'colors')) shown.push(['colors', siteColors]);
  const { value: print, imports } = printer(data);
  const from = shown.some(([name]) => name === 'data') ? undefined : data;
  const order = from && definition.reorder;
  const printed = shown.map(([name, value]): Prop =>
    order && name === 'locale' ? [name, null, [plain(name)]] : [name, value, print(value)],
  );
  const component = componentOf(chart);
  const locale = shown.find(([name]) => name === 'locale')?.[1];
  const reorder = order && { name: order.name, source: order.by.source, locale: String(locale) };
  if (framework === 'react') return react(component, from, printed, { imports, live, reorder });
  if (framework === 'vue') return vue(component, from, printed, { imports, live, reorder });
  return js(chart, from, printed, { imports, live, reorder });
}
