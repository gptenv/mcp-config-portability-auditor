import { z } from 'zod';

const serverSchema = z.object({
  name: z.string().min(1).max(80).regex(/^[A-Za-z0-9_.-]+$/),
  transport: z.enum(['stdio', 'http', 'sse']),
  command: z.string().min(1).max(300).optional(),
  args: z.array(z.string().max(1000)).max(100).optional(),
  url: z.string().url().max(2000).optional(),
  env: z.record(z.string(), z.string().max(4000)).optional(),
  headers: z.record(z.string(), z.string().max(4000)).optional(),
}).strict();
export const configSchema = z.object({
  servers: z.array(serverSchema).min(1).max(100),
  targets: z.array(z.enum(['claude-code', 'cursor', 'vscode-copilot', 'vscode-editor', 'codex-cli'])).min(1).max(5),
}).strict();

export const example = {
  servers: [
    { name: 'docs', transport: 'http', url: 'https://example.com/mcp', headers: { Authorization: 'Bearer ${DOCS_TOKEN}' } },
    { name: 'local-tools', transport: 'stdio', command: 'npx', args: ['-y', '@example/tools'], env: { API_TOKEN: '${TOOLS_API_TOKEN}', LOG_LEVEL: 'info' } },
  ],
  targets: ['claude-code', 'vscode-editor', 'codex-cli'],
};

const targetNames = {
  'claude-code': 'Claude Code', cursor: 'Cursor', 'vscode-copilot': 'VS Code Copilot portable',
  'vscode-editor': 'VS Code editor-managed', 'codex-cli': 'Codex CLI',
};
const variableRef = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/;
const safeName = value => value.replace(/[^A-Za-z0-9_-]/g, '_');
const clone = value => JSON.parse(JSON.stringify(value));

function redactEnv(env, findings, serverName) {
  const out = {};
  for (const [key, value] of Object.entries(env ?? {})) {
    if (variableRef.test(value)) out[key] = value;
    else {
      out[key] = `\u003cset ${key} in the target environment\u003e`;
      findings.push({ code: 'literal_environment_value_redacted', severity: 'review', server: serverName, field: `env.${key}`, message: 'A literal environment value was not copied into generated config. Set it in the target environment or replace it with a variable reference.' });
    }
  }
  return out;
}

function redactHeaders(headers, findings, serverName) {
  const out = {};
  for (const [key, value] of Object.entries(headers ?? {})) {
    if (/^Bearer \$\{[A-Za-z_][A-Za-z0-9_]*\}$/.test(value) || variableRef.test(value)) out[key] = value;
    else {
      const envName = `${safeName(serverName).toUpperCase()}_${safeName(key).toUpperCase()}_VALUE`;
      out[key] = `\u003cset ${envName} securely\u003e`;
      findings.push({ code: 'literal_header_value_redacted', severity: 'review', server: serverName, field: `headers.${key}`, message: `A literal header value was not copied into generated config. Set ${envName} securely in the target client.` });
    }
  }
  return out;
}

function redactArgs(args, findings, serverName) {
  const output = [...(args ?? [])];
  const sensitive = /^(?:--?)(?:api[-_]?key|access[-_]?token|auth(?:orization)?|bearer|client[-_]?secret|credential|password|passwd|secret|token)(?:$|=)/i;
  for (let i = 0; i < output.length; i += 1) {
    const value = output[i];
    if (sensitive.test(value)) {
      const argumentIndex = i;
      const [flag, inline] = value.split(/=(.*)/s, 2);
      if (inline !== undefined) output[i] = `${flag}=<set securely in the target environment>`;
      else if (i + 1 < output.length) { output[i + 1] = '<set securely in the target environment>'; i += 1; }
      findings.push({ code: 'credential_like_argument_redacted', severity: 'review', server: serverName, field: `args[${argumentIndex}]`, message: 'An argument paired with a credential-like option was redacted. Use the target client environment for the real value.' });
    } else if (/^Bearer\s+(?!\$\{)[^\s]+$/i.test(value) || /(?:authorization|api[-_]?key|access[-_]?token|client[-_]?secret|password|secret|token)\s*[:=]\s*(?!\$\{)[^\s]+/i.test(value)) {
      output[i] = '<credential-like argument redacted>';
      findings.push({ code: 'credential_like_argument_redacted', severity: 'review', server: serverName, field: `args[${i}]`, message: 'An argument that resembles a credential was redacted. Review the original locally and use the target client environment for the real value.' });
    }
  }
  return output;
}

function normalize(server, findings) {
  if (server.transport === 'stdio') {
    if (!server.command) throw new Error(`stdio server ${server.name} requires command`);
    if (server.url) throw new Error(`stdio server ${server.name} cannot include url`);
    return { type: 'stdio', command: server.command, ...(server.args ? { args: redactArgs(server.args, findings, server.name) } : {}), ...(server.env ? { env: redactEnv(server.env, findings, server.name) } : {}) };
  }
  if (!server.url) throw new Error(`${server.transport} server ${server.name} requires url`);
  if (server.command) throw new Error(`${server.transport} server ${server.name} cannot include command`);
  let parsed;
  try { parsed = new URL(server.url); } catch { throw new Error(`server ${server.name} has an invalid URL`); }
  if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error(`server ${server.name} URL must use HTTP or HTTPS`);
  if (parsed.username || parsed.password) throw new Error(`server ${server.name} URL must not contain inline credentials`);
  if ([...parsed.searchParams.keys()].some(key => /token|secret|password|passwd|api[-_]?key|credential|auth/i.test(key))) throw new Error(`server ${server.name} URL has a credential-like query parameter; move credentials to a header variable`);
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    findings.push({ code: 'remote_http_url_not_encrypted', severity: 'blocking', server: server.name, field: 'url', message: 'A non-local HTTP endpoint does not encrypt traffic. Use HTTPS before sharing credentials or sensitive data.' });
  }
  return { type: server.transport, url: server.url, ...(server.headers ? { headers: redactHeaders(server.headers, findings, server.name) } : {}) };
}

function renderJson(target, servers) {
  const entries = {};
  for (const s of servers) {
    const { name, ...entry } = clone(s);
    if (target === 'vscode-editor') {
      entry.type = s.type;
      entries[name] = entry;
    } else entries[name] = entry;
  }
  return target === 'vscode-editor' ? { servers: entries } : { mcpServers: entries };
}

function tomlString(value) {
  return JSON.stringify(value).replaceAll('\\/', '/');
}

function renderCodex(servers, findings) {
  const lines = [];
  for (const s of servers) {
    lines.push(`[mcp_servers.${JSON.stringify(s.name)}]`);
    lines.push(`enabled = true`);
    if (s.type === 'stdio') {
      lines.push(`command = ${tomlString(s.command)}`);
      if (s.args?.length) lines.push(`args = [${s.args.map(tomlString).join(', ')}]`);
      if (Object.keys(s.env ?? {}).length) {
        lines.push(`env = { ${Object.entries(s.env).map(([k, v]) => `${tomlString(k)} = ${tomlString(v)}`).join(', ')} }`);
        findings.push({ code: 'codex_env_values_need_local_review', severity: 'review', server: s.name, field: 'env', message: 'Review the generated environment map and set secrets outside shared or committed config files.' });
      }
    } else if (s.type === 'http') {
      lines.push(`url = ${tomlString(s.url)}`);
      const auth = Object.entries(s.headers ?? {}).find(([k, v]) => k.toLowerCase() === 'authorization' && /^Bearer \$\{[A-Za-z_][A-Za-z0-9_]*\}$/.test(v));
      if (auth) lines.push(`bearer_token_env_var = ${tomlString(auth[1].match(/^Bearer \$\{([A-Za-z_][A-Za-z0-9_]*)\}$/)[1])}`);
      const other = Object.entries(s.headers ?? {}).filter(([k]) => k.toLowerCase() !== 'authorization');
      if (other.length) {
        for (const [header, value] of other) {
          const match = value.match(variableRef);
          if (match) {
            lines.push(`env_http_headers = { ${tomlString(header)} = ${tomlString(match[1])} }`);
          } else {
            findings.push({ code: 'codex_header_manual_mapping', severity: 'blocking', server: s.name, field: `headers.${header}`, message: 'Codex header values must be mapped to an environment variable. Replace this placeholder with a valid ${VARIABLE_NAME} reference and review the generated TOML.' });
          }
        }
      }
    } else {
      findings.push({ code: 'codex_legacy_sse_unsupported', severity: 'blocking', server: s.name, field: 'transport', message: 'Codex CLI config supports Streamable HTTP and stdio here; this legacy SSE entry cannot be emitted. Use the server’s Streamable HTTP endpoint if it provides one.' });
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}

export function auditConfigPortability(input) {
  const config = configSchema.parse(input);
  if (new Set(config.targets).size !== config.targets.length) throw new Error('target clients must be unique');
  const names = new Set();
  const findings = [];
  const normalized = config.servers.map(server => {
    if (names.has(server.name)) throw new Error(`duplicate server name: ${server.name}`);
    names.add(server.name);
    return { source: server, value: normalize(server, findings) };
  });
  const targets = [...new Set(config.targets)].map(target => {
    const outputFindings = [];
    const servers = normalized.map(x => ({ ...x.value, name: x.source.name }));
    let configuration;
    if (target === 'codex-cli') configuration = renderCodex(servers, outputFindings);
    else {
      const portable = [];
      for (let i = 0; i < servers.length; i += 1) {
        const s = clone(servers[i]);
        if (target === 'vscode-copilot' && s.type === 'sse') {
          outputFindings.push({ code: 'copilot_sse_not_supported_in_workspace_config', severity: 'blocking', server: s.name, field: 'transport', message: 'VS Code portable workspace config offers stdio and HTTP. Use the compatible editor-managed target for legacy SSE, or obtain the server’s Streamable HTTP URL.' });
        }
        if (target === 'cursor' && s.type === 'sse') {
          outputFindings.push({ code: 'cursor_sse_needs_manual_verification', severity: 'review', server: s.name, field: 'transport', message: 'Cursor transport support can vary by release. Confirm this legacy SSE configuration against your installed Cursor version before connecting.' });
        }
        if (target === 'vscode-copilot' && s.headers && Object.values(s.headers).some(v => v.includes('<set '))) {
          outputFindings.push({ code: 'vscode_portable_header_placeholder', severity: 'review', server: s.name, field: 'headers', message: 'VS Code portable config does not provide the editor-managed secret prompt. Set the referenced environment variable in the runtime environment.' });
        }
        portable.push(s);
      }
      configuration = renderJson(target, portable);
    }
    return { client: target, client_name: targetNames[target], format: target === 'codex-cli' ? 'TOML' : 'JSON', configuration, findings: outputFindings };
  });
  const all = [...findings, ...targets.flatMap(t => t.findings)];
  const blocking = all.filter(f => f.severity === 'blocking').length;
  return {
    server_count: normalized.length,
    target_count: targets.length,
    finding_count: all.length,
    blocking_finding_count: blocking,
    status: blocking ? 'review_required' : all.length ? 'warnings_found' : 'portable_with_supplied_options',
    targets,
    findings: all,
    limitations: [
      'Compatibility rules are a static snapshot and client support changes over time. Check the linked official documentation and installed client version.',
      'The service does not connect to an MCP server, validate credentials, launch local commands, or guarantee that a generated configuration will run.',
      'Literal environment and header values are never returned in output. Treat the input as sensitive nonetheless; requests are processed in memory and not intentionally stored.',
    ],
  };
}
