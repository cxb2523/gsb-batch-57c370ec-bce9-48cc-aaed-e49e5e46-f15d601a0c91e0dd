import { createElement as h } from 'react';
import { expect, onTestFinished, test } from 'vitest';

import { LineChart as VueLineChart } from '../../vue/src/index.js';
import { h as vh, render as renderVue } from '../../vue/test/helpers.js';
import shipped from '../styles.css?raw';
import { LineChart } from '../src/index.js';
import { other, render } from './helpers.js';

const rows = [
  { x: 0, a: 0.5 },
  { x: 1, a: 0.5 },
];

test('a React and a Vue chart in one shadow root share one nonced fallback style, and add none beside styles.css', async () => {
  const { doc } = await other();
  doc.head.appendChild(doc.createElement('style')).setAttribute('nonce', 'style');
  const [bare, own] = [0, 1].map(() =>
    doc.body.appendChild(doc.createElement('div')).attachShadow({ mode: 'open' }),
  );
  own!.appendChild(doc.createElement('style')).textContent = shipped;
  const heights = [bare!, own!].flatMap(root => {
    const react = render(
      h(LineChart<typeof rows>, { data: rows }),
      root.appendChild(doc.createElement('div')),
    );
    const vue = renderVue(
      () => vh(VueLineChart<typeof rows>, { data: rows }),
      root.appendChild(doc.createElement('div')),
    );
    onTestFinished(() => (react.unmount(), vue.unmount()));
    return [react.el.clientHeight, vue.el.clientHeight];
  });
  expect(heights).toEqual([300, 300, 300, 300]);
  expect([...bare!.querySelectorAll('style')].map(s => s.nonce)).toEqual(['style']);
  expect(own!.querySelectorAll('style')).toHaveLength(1);
});
