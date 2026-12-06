# swiftplot as an MCP App

An MCP server with one tool, `show_chart`, whose result a host that supports
[MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) draws as a swiftplot chart inside the conversation.

- `viewer.src.html` is the view: a `<swift-plot>` element from `swiftplot/element/all` and the `App` class of
  `@modelcontextprotocol/ext-apps`, which receives the tool result and sets its `structuredContent` as the element's
  spec.
- `build.mjs` bundles it with Vite into one file, `dist/viewer.html`, with the script inline.
- `server.mjs` serves that file as the resource `ui://swiftplot/viewer.html` and registers the tool. The tool takes a
  `{ chart, props }` spec, checks the props against `swiftplot/schema.json` with ajv, and answers with the spec as
  `structuredContent`, or with a tool error that names what is wrong.

## Build and run

From the repository root:

```sh
pnpm install
pnpm --filter swiftplot build
cd examples/mcp-app
node build.mjs
node server.mjs
```

The server speaks MCP over stdio. `pnpm test` here builds core and the viewer, then drives the server as a host does.

## Add it to a host

Any host that runs stdio servers takes the same command. In Claude Desktop, `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "swiftplot": { "command": "node", "args": ["/absolute/path/to/examples/mcp-app/server.mjs"] }
  }
}
```

In VS Code, `.vscode/mcp.json`:

```json
{
  "servers": {
    "swiftplot": {
      "type": "stdio",
      "command": "node",
      "args": ["${workspaceFolder}/examples/mcp-app/server.mjs"]
    }
  }
}
```

Then ask for a chart, such as "plot the visits of these five days as a line".

## Notes

- The view needs no network: the resource declares no `csp`, so the host applies the specification's restrictive
  default, and every script and style is inline.
- The view does not validate props. ajv compiles schemas with `new Function`, which that default policy blocks; the
  server checks them before it answers, and `<swift-plot>` reports a spec that is not `{ chart, props }` as a
  `swift-plot-error`, which the view prints.
- The tool's input schema leaves `props` open, so the tool list a model reads stays small. To hand the model every
  prop instead, pass the whole `swiftplot/schema.json` (about 160 KB) as `inputSchema` through `fromJsonSchema`.
