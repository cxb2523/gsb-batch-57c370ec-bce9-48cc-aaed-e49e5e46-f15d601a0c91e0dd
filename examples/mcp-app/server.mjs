import { readFile } from 'node:fs/promises';
import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from '@modelcontextprotocol/ext-apps/server';
import { McpServer, fromJsonSchema } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { Ajv2020 } from 'ajv/dist/2020.js';
import schema from 'swiftplot/schema.json' with { type: 'json' };

export const VIEWER = 'ui://swiftplot/viewer.html';
const kinds = schema.oneOf.map(branch => branch.properties.chart.const);

const ajv = new Ajv2020({ strict: true }).addSchema(schema, 'swiftplot');
const envelope = fromJsonSchema(
  {
    type: 'object',
    properties: {
      chart: { enum: kinds, description: 'The kind of chart, such as line for a line chart.' },
      props: {
        type: 'object',
        description:
          'The props of that chart, as swiftplot/schema.json gives them under $defs/<chart>: data (an array of rows) and the fields to plot, such as x and y.',
      },
    },
    required: ['chart', 'props'],
    additionalProperties: false,
  },
  {
    getValidator(shape) {
      const check = ajv.compile(shape);
      return data =>
        check(data)
          ? { valid: true, data, errorMessage: undefined }
          : { valid: false, data: undefined, errorMessage: ajv.errorsText(check.errors) };
    },
  },
);

export function createServer() {
  const server = new McpServer({ name: 'swiftplot', version: '1.0.0' });
  registerAppTool(
    server,
    'show_chart',
    {
      title: 'Show a chart',
      description: `Draws a chart from rows of data. chart is one of ${kinds.join(', ')}.`,
      inputSchema: envelope,
      _meta: { ui: { resourceUri: VIEWER } },
    },
    async spec => {
      // The input schema leaves props open so the tool list stays small; here they meet the chart's own schema.
      const valid = ajv.getSchema(`swiftplot#/$defs/${spec.chart}`);
      if (!valid(spec.props)) {
        const why = valid.errors.map(
          e =>
            `props${e.instancePath} ${e.message}${e.params.unevaluatedProperty ? `: ${e.params.unevaluatedProperty}` : ''}`,
        );
        return {
          isError: true,
          content: [{ type: 'text', text: `Not a swiftplot ${spec.chart} chart: ${why.join('; ')}` }],
        };
      }
      const { data } = spec.props;
      const text = Array.isArray(data)
        ? `A ${spec.chart} chart of ${data.length} rows.`
        : `A ${spec.chart} chart.`;
      return {
        content: [{ type: 'text', text }],
        structuredContent: spec,
      };
    },
  );
  registerAppResource(
    server,
    'swiftplot chart',
    VIEWER,
    { description: 'Draws a swiftplot chart.' },
    async () => ({
      contents: [
        {
          uri: VIEWER,
          mimeType: RESOURCE_MIME_TYPE,
          text: await readFile(new URL('./dist/viewer.html', import.meta.url), 'utf8'),
        },
      ],
    }),
  );
  return server;
}

if (import.meta.main) await createServer().connect(new StdioServerTransport());
