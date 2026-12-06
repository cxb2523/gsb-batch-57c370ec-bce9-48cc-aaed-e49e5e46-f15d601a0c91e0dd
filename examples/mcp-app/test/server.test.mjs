import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { fileURLToPath } from 'node:url';
import schema from 'swiftplot/schema.json' with { type: 'json' };
import { afterAll, beforeAll, expect, test } from 'vitest';
import fixtures from '../../../packages/core/test/schema-fixtures.json' with { type: 'json' };

const validate = new Ajv2020({ strict: true }).compile(schema);
const rows = [
  { day: 1, visits: 120 },
  { day: 2, visits: 180 },
  { day: 3, visits: 150 },
];
const client = new Client(
  { name: 'test host', version: '1.0.0' },
  {
    capabilities: {
      extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } },
    },
  },
);

beforeAll(() =>
  client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../server.mjs', import.meta.url))],
    }),
  ),
);
afterAll(() => client.close());

test('the tool leads through its resource URI to the built viewer, and its result is a chart of the schema', async () => {
  const { tools } = await client.listTools();
  const tool = tools.find(t => t.name === 'show_chart');
  const uri = tool?._meta?.ui?.resourceUri;
  expect(uri).toMatch(/^ui:\/\//);

  const { contents } = await client.readResource({ uri });
  expect(contents).toHaveLength(1);
  expect(contents[0].mimeType).toBe('text/html;profile=mcp-app');
  const page = contents[0].text;
  expect(page.startsWith('<!doctype html>')).toBe(true);
  expect(/['`]swift-plot['`]/.test(page), 'the viewer defines <swift-plot>').toBe(true);
  expect(/<script[^>]+src=/.test(page), 'the script is inline').toBe(false);

  const spec = { chart: 'line', props: { data: rows, x: 'day', y: 'visits' } };
  const result = await client.callTool({ name: 'show_chart', arguments: spec });
  expect(result.isError).toBeUndefined();
  expect(result.structuredContent).toEqual(spec);
  expect(validate(result.structuredContent), JSON.stringify(validate.errors)).toBe(true);
  expect(result.content).toEqual([{ type: 'text', text: 'A line chart of 3 rows.' }]);
});

test('a chart with a prop the schema does not have comes back as a tool error, not a result', async () => {
  const result = await client.callTool({
    name: 'show_chart',
    arguments: { chart: 'line', props: { data: rows, x: 'day', y: 'visits', colour: 'red' } },
  });
  expect(result.isError).toBe(true);
  expect(result.structuredContent).toBeUndefined();
  expect(result.content).toEqual([
    { type: 'text', text: 'Not a swiftplot line chart: props must NOT have unevaluated properties: colour' },
  ]);
});

test('the server takes what swiftplot/schema.json takes, kind by kind', async () => {
  for (const spec of fixtures.valid) {
    const result = await client.callTool({ name: 'show_chart', arguments: spec });
    expect(result.isError, `${spec.chart}: ${result.content[0].text}`).toBeUndefined();
    expect(result.structuredContent).toEqual(spec);
    const { data } = spec.props;
    expect(result.content[0].text).toBe(
      Array.isArray(data) ? `A ${spec.chart} chart of ${data.length} rows.` : `A ${spec.chart} chart.`,
    );
  }
  for (const [name, spec] of Object.entries(fixtures.invalid)) {
    expect(validate(spec), name).toBe(false);
    const result = await client.callTool({ name: 'show_chart', arguments: spec });
    expect(result.isError, name).toBe(true);
  }
});

test("the viewer checks only the envelope's shape: no ajv in its bundle", async () => {
  const { contents } = await client.readResource({ uri: 'ui://swiftplot/viewer.html' });
  expect(/ajv|unevaluatedProperties|new Function/.test(contents[0].text)).toBe(false);
});
