import type { HTMLAttributes } from 'react';
import { lineChart } from 'swiftplot/charts';
import { define, type Spec } from 'swiftplot/element';

define({ line: lineChart });

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'swift-plot': HTMLAttributes<HTMLElement> & { spec?: Spec };
    }
  }
}

const weeks = [
  { week: 1, visits: 420, signups: 31 },
  { week: 2, visits: 465, signups: 38 },
  { week: 3, visits: 510, signups: 35 },
  { week: 4, visits: 488, signups: 42 },
  { week: 5, visits: 560, signups: 47 },
  { week: 6, visits: 602, signups: 51 },
  { week: 7, visits: 585, signups: 49 },
  { week: 8, visits: 640, signups: 58 },
];

const spec: Spec = { chart: 'line', props: { data: weeks, x: 'week', y: ['visits', 'signups'] } };

export function Chart() {
  return <swift-plot spec={spec} style={{ display: 'block', height: 320 }} />;
}
