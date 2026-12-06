import { Ajv2020, type ErrorObject } from 'ajv/dist/2020.js';
import { jsonSchema, tool, type JSONSchema7 } from 'ai';
import type { Spec } from 'swiftplot/element';
import schema from 'swiftplot/schema.json' with { type: 'json' };

const ajv = new Ajv2020().addSchema(schema, 'swiftplot');
const envelope: JSONSchema7 = {
  type: 'object',
  properties: {
    chart: {
      enum: schema.oneOf.map(b => b.properties.chart.const),
      description: 'The kind of chart, such as line for a line chart.',
    },
    props: {
      type: 'object',
      description:
        'The props of that chart, as swiftplot/schema.json gives them under $defs/<chart>: data (an array of rows) and the fields to plot, such as x and y.',
    },
  },
  required: ['chart', 'props'],
  additionalProperties: false,
};
const isSpec = ajv.compile<Spec>(envelope);

const explain = (errors: ErrorObject[] | null | undefined) =>
  (errors ?? [])
    .map(
      e =>
        `${e.instancePath || 'spec'} ${e.message}${e.params.unevaluatedProperty ? `: ${e.params.unevaluatedProperty}` : ''}`,
    )
    .join('; ');

export const showChart = tool({
  description: 'Draws a chart from rows of data.',
  inputSchema: jsonSchema<Spec>(envelope, {
    validate(value) {
      if (!isSpec(value)) return { success: false, error: new Error(explain(isSpec.errors)) };
      const props = ajv.getSchema(`swiftplot#/$defs/${value.chart}`)!;
      return props(value.props)
        ? { success: true, value }
        : {
            success: false,
            error: new Error(`Not a swiftplot ${value.chart} chart: ${explain(props.errors)}`),
          };
    },
  }),
  execute: async spec => spec,
});
