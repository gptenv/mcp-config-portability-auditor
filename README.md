# MCP Config Portability Auditor

Statically compare a normalized list of MCP servers across Claude Code, Cursor, VS Code and Codex config formats. The report generates candidate JSON or TOML and highlights transport mismatches. Literal environment and header values, plus recognized credential-like command arguments, are redacted from its output.

## Try the free preview

The public [MCP endpoint](https://mcp-config-portability-auditor.defcronyke.workers.dev/mcp) includes `preview_mcp_config_portability` for up to two servers and three target clients. The [worked example](https://mcp-config-portability-auditor.defcronyke.workers.dev/example) shows the request and response. No local command is run and no MCP server is contacted.

For a full report, POST JSON from the example to `/v1/audit` using an x402 V2 client funded with USDC on Base. An unsigned request returns the payment quote. The price is 0.05 USDC per report. Optional Stripe Checkout code is included at CAD $0.50 per report, but requires the `STRIPE_SECRET_KEY` Worker secret. The `/payments` page lists manual EVM, Bitcoin, Interac e-Transfer, and PayPal routes; contact support and confirm details before sending a manual payment.

The free preview runs on the same Cloudflare Worker deployment and has a fixed input limit. It does not use paid inference, a database, or object storage.

## Input shape

Provide canonical server entries with a unique name, transport (`stdio`, `http`, or legacy `sse`), and applicable fields. Select target clients from `claude-code`, `cursor`, `vscode-copilot`, `vscode-editor`, and `codex-cli`.

```json
{
  "servers": [
    { "name": "docs", "transport": "http", "url": "https://example.com/mcp", "headers": { "Authorization": "Bearer ${DOCS_TOKEN}" } },
    { "name": "local", "transport": "stdio", "command": "npx", "args": ["-y", "@example/mcp"], "env": { "API_TOKEN": "${API_TOKEN}" } }
  ],
  "targets": ["claude-code", "vscode-editor", "codex-cli"]
}
```

Never include actual tokens, passwords, or private URLs. The analyzer omits literal environment and header values and recognized credential-like command arguments from generated output and replaces them with setup placeholders. Heuristics cannot recognize every secret, so remove credentials before sending input. It processes input in memory and does not intentionally store request bodies. Do not rely on the report as a security guarantee: it cannot validate actual client versions, credentials, server reachability, or local executable behavior.

## Compatibility scope

Targets follow documented formats: Claude Code and Cursor `mcpServers` JSON, VS Code portable Copilot `mcpServers`, VS Code editor-managed `servers`, and Codex CLI TOML. The rules are a point-in-time mapping. VS Code distinguishes portable Copilot files from editor-managed files and is deprecating its legacy local harness; review its current documentation before migration. Codex CLI here gets Streamable HTTP and stdio output; legacy SSE is flagged. Client versions can add or remove support.

## Development

```sh
npm ci
npm test
npm run build
npm run dev
npm run deploy
```

`npm run build` performs a Wrangler dry-run. `npm run deploy` deploys the `mcp-config-portability-auditor` Worker. Add `STRIPE_SECRET_KEY` with `wrangler secret put STRIPE_SECRET_KEY` only after the SaladFinder account connection and key are available. Stripe secret values belong in the Worker secret store, never in Git.

## License

MIT. See [LICENSE](./LICENSE).
