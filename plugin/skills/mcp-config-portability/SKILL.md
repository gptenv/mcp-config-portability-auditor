---
name: mcp-config-portability
description: Use when converting or reviewing a normalized MCP server list for Claude Code, Cursor, VS Code, or Codex CLI. Helps identify target format differences and unsafe credential handling.
---

# Review MCP config portability

Use `preview_mcp_config_portability` first for a free report on up to two servers and three target clients.

## Safe input

- Ask the user to provide normalized server entries with `name`, `transport`, and transport-specific fields.
- Never request API keys, bearer tokens, passwords, or private URLs. Tell the user to remove credentials before submitting.
- If secret-looking values appear in `env`, `headers`, or credential-like arguments, explain that the service redacts recognized fields but heuristics cannot recognize every secret.
- The analyzer processes supplied input only. It does not fetch configuration files, contact servers, execute commands, validate credentials, or guarantee compatibility with the installed client version.

## Review output

- Explain each blocking finding before presenting the candidate output.
- Preserve the distinctions between portable VS Code Copilot `mcpServers` JSON and VS Code editor-managed `servers` JSON.
- Treat Codex CLI output as TOML. Its output does not support legacy SSE in this service; report that the server needs a Streamable HTTP endpoint or a different client.
- Preserve environment-variable references and tell the user where to set them locally. Never replace them with an actual credential.
- Call generated files candidate configurations; have the user review the current vendor docs and exact client version before installing.

## Paid full report

The full report API costs 0.05 USDC on Base, or CAD $0.50 through Stripe Checkout when configured. Use `create_mcp_config_portability_checkout` only when the user asks for the full report and agrees to checkout. Payment happens on the provider checkout page; retrieving a report requires the exact same input and a completed Stripe session. Do not imply that manual e-Transfer, PayPal, Bitcoin, or EVM transfers are automatically verified.
