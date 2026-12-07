# Market research and limits

## Pain signals

Developers describe manually editing multiple client-specific files when they use more than one coding assistant. The task is real, but config sync is already addressed by open-source tools and commercial MCP management offerings. A useful gap may be field-by-field portability loss reporting rather than config copying; this is a product hypothesis, not proof of a paying market.

Sources: [developer discussion of repeated config editing](https://www.reddit.com/r/mcp/comments/1ujoki8/how_do_you_manage_your_mcp_servers_across_multiple/), [Adobe engineering guidance on cross-tool config sync](https://github.com/adobe/mysticat-ai-native-guidelines/blob/main/docs/04-configuration/cross-tool-setup.md).

## Existing alternatives

[Universal MCP Sync](https://github.com/nawodyaishan/universal-mcp-sync), [mcpr](https://github.com/mathematic-inc/mcpr), [Loadout](https://github.com/AmElmo/loadout), and other tools sync server definitions across clients. Free browser config validators also exist. The product therefore does not claim the broad idea is novel. Its smaller proposed distinction is a stateless conversion report that marks what cannot be ported cleanly and emits candidate formats without echoing literal secrets. Adoption and willingness to pay are unvalidated.

## Rules and limits

Client schemas change frequently. The current implementation tracks selected documented shapes for Claude Code, Cursor, VS Code portable Copilot, VS Code editor-managed config, and Codex CLI. [VS Code's current reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) distinguishes two formats and describes an upcoming removal of its deprecated Local harness. [Codex's MCP docs](https://developers.openai.com/learn/docs-mcp) establish Codex connection setup, and its config reference includes distinct HTTP and stdio properties. [Claude Code's MCP docs](https://code.claude.com/docs/en/mcp) describe its JSON entries and remote transports.

The tool does not download documentation or check versions at request time. It does not parse arbitrary source files, connect to an MCP server, launch a local command, verify secrets, or guarantee runtime compatibility. Generated output is a review aid.

## Trial and price hypothesis

The MCP preview is free for two server entries and three targets. Full input permits up to 100 servers and five targets for 0.05 USDC on Base via x402. Optional CAD $0.50 Stripe Checkout is disabled until a secret is configured. Stateless processing uses the existing Workers deployment and no paid model inference, database, or object storage. Price and willingness to pay are unvalidated.

## Payment routes

The payment page shows EVM address `0x8CDcbCAC0453b1e94aFf0DDB552d409fea6b7F9F`, BTC address `bc1q7x4n86m5u8lkekzlqjwqnx2fdjdzm0elgwuud5`, and `jeremy@jeremycarter.ca` for Interac e-Transfer or PayPal. Manual payment requires contacting support first; it is not automatically verified or credited.
