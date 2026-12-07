import test from 'node:test';
import assert from 'node:assert/strict';
import { auditConfigPortability, example } from '../audit.mjs';

test('renders all five targets and preserves distinct VS Code layouts', () => {
  const input = { ...structuredClone(example), servers: [...structuredClone(example.servers), { name: 'legacy-events', transport: 'sse', url: 'https://events.example.com/sse' }], targets: ['claude-code', 'cursor', 'vscode-copilot', 'vscode-editor', 'codex-cli'] };
  const report = auditConfigPortability(input);
  assert.equal(report.server_count, 3);
  assert.deepEqual(report.targets.map(x => x.client), ['claude-code', 'cursor', 'vscode-copilot', 'vscode-editor', 'codex-cli']);
  assert.ok(report.targets[0].configuration.mcpServers);
  assert.ok(report.targets[3].configuration.servers);
  assert.match(report.targets[4].configuration, /\[mcp_servers\./);
  assert.ok(report.targets[0].configuration.mcpServers.docs);
  assert.ok(!JSON.stringify(report.targets).includes('undefined'));
  assert.equal(report.status, 'review_required');
});

test('redacts literal values from result but preserves variable references', () => {
  const input = { servers: [{ name: 'secret-server', transport: 'stdio', command: 'node', env: { TOKEN: 'super-secret-xyz', OTHER: '${REAL_TOKEN}' } }], targets: ['cursor'] };
  const report = auditConfigPortability(input);
  const output = JSON.stringify(report);
  assert.ok(!output.includes('super-secret-xyz'));
  assert.ok(output.includes('${REAL_TOKEN}'));
  assert.ok(output.includes('literal_environment_value_redacted'));
});

test('redacts literal header values and rejects embedded URL credentials', () => {
  const report = auditConfigPortability({ servers: [{ name: 'remote', transport: 'http', url: 'https://example.test/mcp', headers: { Authorization: 'Bearer secret-token' } }], targets: ['claude-code'] });
  assert.ok(!JSON.stringify(report).includes('secret-token'));
  assert.ok(JSON.stringify(report).includes('literal_header_value_redacted'));
  assert.throws(() => auditConfigPortability({ servers: [{ name: 'bad', transport: 'http', url: 'https://user:pass@example.test/mcp' }], targets: ['cursor'] }), /must not contain inline credentials/);
  assert.throws(() => auditConfigPortability({ servers: [{ name: 'bad', transport: 'http', url: 'https://example.test/mcp?api_key=secret' }], targets: ['cursor'] }), /credential-like query parameter/);
});

test('redacts credential-like command-line argument values', () => {
  const report = auditConfigPortability({ servers: [{ name: 'local', transport: 'stdio', command: 'node', args: ['server.js', '--api-key', 'super-secret-xyz', '--mode=prod'] }], targets: ['cursor'] });
  const output = JSON.stringify(report);
  assert.ok(!output.includes('super-secret-xyz'));
  assert.ok(output.includes('credential_like_argument_redacted'));
  assert.ok(output.includes('--mode=prod'));
});

test('flags legacy SSE when emitting Codex CLI and VS Code portable configurations', () => {
  const report = auditConfigPortability({ servers: [{ name: 'events', transport: 'sse', url: 'https://example.test/sse' }], targets: ['codex-cli', 'vscode-copilot'] });
  assert.deepEqual(report.targets.map(t => t.findings[0].code), ['codex_legacy_sse_unsupported', 'copilot_sse_not_supported_in_workspace_config']);
});

test('rejects duplicate names and targets and mismatched transport fields', () => {
  const duplicateName = structuredClone(example);
  duplicateName.servers.push(duplicateName.servers[0]);
  assert.throws(() => auditConfigPortability(duplicateName), /duplicate server name/);
  const duplicateTarget = { servers: structuredClone(example.servers), targets: ['cursor', 'cursor'] };
  assert.throws(() => auditConfigPortability(duplicateTarget), /target clients must be unique/);
  assert.throws(() => auditConfigPortability({ servers: [{ name: 'broken', transport: 'stdio', url: 'https://example.test' }], targets: ['cursor'] }), /requires command/);
});

test('flags public unencrypted remote HTTP URLs', () => {
  const report = auditConfigPortability({ servers: [{ name: 'insecure', transport: 'http', url: 'http://service.example.test/mcp' }], targets: ['cursor'] });
  assert.ok(report.findings.some(f => f.code === 'remote_http_url_not_encrypted' && f.severity === 'blocking'));
});
