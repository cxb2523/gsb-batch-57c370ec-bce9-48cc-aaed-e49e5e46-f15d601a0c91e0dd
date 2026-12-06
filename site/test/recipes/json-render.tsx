import { defineCatalog } from '@json-render/core';
import { defineRegistry } from '@json-render/react';
import { schema } from '@json-render/react/schema';
import { AreaChart, BarChart, LineChart, PieChart } from '@swiftplot/react';
import { useState, type ComponentType } from 'react';
import { z } from 'zod';

// z.any(), not z.unknown(): the charts' y and value take only a field whose values are numbers.
const data = z
  .array(z.record(z.string(), z.any()))
  .describe('The rows, one object of numbers and text each, such as { "month": "Jan", "sales": 120 }.');
const x = z.string().optional().describe('The field along the bottom axis, such as a date or a name.');
const y = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .describe('The field of numbers to draw, or several fields, one series each.');
const curve = z
  .enum(['linear', 'step', 'smooth'])
  .optional()
  .describe('How the points are joined: straight, stepped or smooth.');
const stack = z.boolean().optional().describe('Stacks the series on top of each other.');
const height = z.number().optional().describe('Height in pixels; 300 when left out.');

export const catalog = defineCatalog(schema, {
  components: {
    LineChart: {
      props: z.strictObject({ data, x, y, curve, height }),
      description: 'A line chart: how numbers change over time or along an ordered axis.',
    },
    AreaChart: {
      props: z.strictObject({ data, x, y, curve, stack, height }),
      description: 'An area chart: a line chart shaded below, stacked to show parts of a total over time.',
    },
    BarChart: {
      props: z.strictObject({ data, x, y, stack, height }),
      description: 'A bar chart: numbers compared across categories.',
    },
    PieChart: {
      props: z.strictObject({
        data,
        label: z.string().optional().describe('The field that names each slice.'),
        value: z.string().optional().describe('The field of numbers the slices stand for.'),
        height,
      }),
      description: 'A pie chart: the shares of a whole, for a handful of parts.',
    },
  },
  actions: {},
});

type OnError = { onError?: (error: unknown) => void };

function Drawn<P extends object>({ Chart, props }: { Chart: ComponentType<P & OnError>; props: P }) {
  const [failed, setFailed] = useState<{ props: P; error: string }>();
  if (failed?.props === props) return <p role="alert">{failed.error}</p>;
  return <Chart {...props} onError={(e: unknown) => setFailed({ props, error: String(e) })} />;
}

export const { registry } = defineRegistry(catalog, {
  components: {
    LineChart: ({ props }) => <Drawn Chart={LineChart} props={props} />,
    AreaChart: ({ props }) => <Drawn Chart={AreaChart} props={props} />,
    BarChart: ({ props }) => <Drawn Chart={BarChart} props={props} />,
    PieChart: ({ props }) => <Drawn Chart={PieChart} props={props} />,
  },
});
