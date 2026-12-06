import type { ScriptedExample } from '../define';

const page = { kind: 'scripted', group: 'Interaction', tags: ['click'] } as const;

export const scripted: readonly ScriptedExample[] = [
  {
    kind: 'scripted',
    group: 'Bar',
    tags: ['compare'],
    id: 'bar-new-data',
    title: 'Bars that move to new data',
    summary:
      'Eight made-up teams and their points: give them new scores or sort them, and the bars move to their places.',
    notes: [
      'A chart animates unless told not to: given new data, bars move to their new heights, row for row.',
      'Pass a new array each time. The chart compares what it is given with what it drew, not the rows inside.',
      'animate takes a duration in milliseconds, and false draws each change at once.',
    ],
  },
  {
    ...page,
    id: 'click-pin',
    title: 'Click to pin',
    summary: 'Ten made-up cafes by price and rating: click a dot to pin it, and again to let it go.',
    notes: [
      'onClick gets what is within 20 px of the click or a dot it is inside, or null: its source is the index of the row in data, which names the cafe.',
      'selected names the rows to pick out by the series they belong to and their row in it, the hit’s row: they are outlined and the rest fade.',
      'The chart keeps nothing of this itself. The list of pinned rows is yours, and the chart draws what it is given.',
    ],
  },
  {
    ...page,
    id: 'bar-drill-down',
    title: 'Click a bar to drill down',
    summary:
      'Made-up orders by month: click a month to see its days below, and the empty plot to put them away.',
    notes: [
      'onClick gives the row of the bar, and null for a click on nothing, which clears the choice.',
      'selected keeps the clicked bar picked out while the second chart shows its days.',
      'The second chart is a chart of its own, given the rows of that month.',
    ],
  },
  {
    ...page,
    id: 'linked-crosshairs',
    title: 'Linked crosshairs',
    summary:
      'Made-up visits and errors over the same sixty days: point at one chart and the other shows the same day.',
    notes: [
      'onPointerChange reports where the pointer is in the values of the axes, and null once it leaves.',
      'pointer shows a tooltip as if the pointer were there. Only x is passed on, as the two y axes measure different things.',
      'A chart shows the pointer it is given only while the reader’s own is not on it.',
    ],
  },
  {
    ...page,
    id: 'series-hidden',
    title: 'Hide series from code',
    summary:
      'Three made-up series with checkboxes of your own beside the legend: either hides a series, and both agree.',
    notes: [
      'hidden names the series not drawn. Left out, the chart keeps the list itself as legend entries are clicked.',
      'onHiddenChange reports a click on the legend, so the checkboxes can follow it.',
      'The y axis fits the series that are shown.',
    ],
  },
  {
    kind: 'scripted',
    group: 'Line',
    tags: ['time'],
    id: 'line-dashed',
    title: 'Dashed forecasts, and a series picked out from outside',
    summary:
      'Thirty made-up days of three series, each dashed in its own way past today, and a row of buttons of your own that picks one out.',
    notes: [
      'dashFrom draws every line solid up to an x and dashed past it, here from today on, in its dash or else 6 px on and 6 off.',
      'dashes gives a line its own dash, by series id or as a list in order: [8, 4] is long dashes and [0, 6] dots, as the caps are round. dash would give every line one.',
      'focused draws one series on top and dims the others. Here pointing at or tabbing to a button sets it; the legend and the pointer on the chart win while they focus a series, and the prop shows again once they leave.',
    ],
  },
  {
    kind: 'scripted',
    group: 'Line',
    tags: ['click'],
    id: 'line-hit',
    title: 'Rows from a step line under the pointer',
    summary:
      'Made-up Kaplan–Meier curves of two arms of a trial: point at a step to read its month, its share event-free and how many were at risk.',
    notes: [
      "hit: true lets a line answer the pointer: onHover and onClick get the row of the line within 20 px, and its mark's label names the line.",
      'On a step line the row is the one whose level the step holds there, so the text matches the plateau pointed at; source is its index in data, to read the other columns by.',
      'A line without hit answers nothing, and the tooltip, here turned off, still reads at the pointer’s x.',
    ],
  },
  {
    ...page,
    id: 'overlay-tooltip',
    title: 'Your own markers and tooltip',
    summary:
      'Made-up cafes by price and rating: the name tags and the tooltip are the page’s own elements, kept over the chart.',
    notes: [
      'The chart keeps an overlay element for your own DOM. React children and the Vue slot render into it.',
      'onLayout gives the functions from values to pixels, first with the chart and again whenever its geometry changes.',
      'onHover gives what is under the pointer and the point to anchor a tooltip at, and null once the pointer leaves.',
    ],
  },
  {
    kind: 'scripted',
    group: 'Bar',
    tags: ['compare'],
    id: 'css-variables',
    title: 'Light and dark by CSS variables',
    summary:
      'Five made-up teams and their points: the bars and the theme name CSS variables, and a button changes them.',
    notes: [
      'A colour given as var(--name) is read where the chart stands, so it can come from any element around it.',
      'A changed variable is seen once theme is replaced with another object, even one of the same colours.',
      'In React keep the theme objects outside the component: one made in each render has the variables read each time.',
    ],
  },
  {
    kind: 'scripted',
    group: 'Bar',
    tags: ['compare'],
    id: 'css-defaults',
    followsTheme: true,
    title: 'Colours and a font set once in CSS',
    summary:
      'Made-up web and app visits by month in two charts that take their greys and series colours from one CSS rule, and a button that re-brands the right one with a class.',
    notes: [
      'Neither chart is given theme or colors: they take --swiftplot-text, -muted, -grid and --swiftplot-color-1 and -2 from the rule on the element around them.',
      'The class sets other colours, a font family and --swiftplot-font-size: 14px on the right chart’s section. Its text takes the family at once, and the colours, the size and the layout follow refresh().',
      'The greys are light-dark() pairs, so the charts follow the page’s light or dark colour-scheme.',
    ],
  },
  {
    ...page,
    tags: ['time'],
    id: 'download-png',
    title: 'Download a PNG',
    summary: 'Eight made-up weeks of visits and signups, and a button that saves the chart as a picture.',
    notes: [
      'toBlob takes the chart: its handle in JavaScript, the ref of the component in React and Vue.',
      'The picture holds the lines, the axes and the legend, and leaves out the tooltip. It is taken in the call.',
      'Fonts are yours to wait for: document.fonts.ready, before the call. scale: 2 gives twice the pixels.',
    ],
  },
  {
    ...page,
    tags: ['time'],
    id: 'custom-element',
    title: 'A chart as an HTML element',
    summary: 'Eight made-up weeks of visits and signups, drawn by a <swift-plot> element given a spec.',
    notes: [
      'define() registers the chart functions a spec may name. swiftplot/element/all registers all sixteen, for a page with no build step.',
      'spec is { chart, props }, set as a property or as a JSON attribute. Each spec replaces the last whole; functions go through the property only.',
      'In Vue, tell the compiler the tag is an element: compilerOptions.isCustomElement = tag => tag === "swift-plot".',
    ],
  },
];
