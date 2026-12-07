import { env } from 'cloudflare:workers';
import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import { z } from 'zod';
import { configSchema, auditConfigPortability } from './audit.mjs';
import { createStripeCheckoutSession, retrieveStripePaidReport } from './stripe-payment.mjs';

const previewSchema = configSchema.extend({ servers: configSchema.shape.servers.max(2), targets: configSchema.shape.targets.max(3) });
const json = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });

export function createPortabilityMcpHandler(origin) {
  return createMcpHandler(() => {
    const server = new McpServer({ name: 'mcp-config-portability-auditor', version: '0.1.0' });
    server.registerTool('preview_mcp_config_portability', {
      description: 'Free preview for up to two MCP servers and three target clients. Produces candidate config formats, flags unsupported transports, and redacts literal environment/header values plus recognized credential-like arguments. Static compatibility review only; remove secrets before submitting.',
      inputSchema: previewSchema,
    }, async input => {
      try { return json(auditConfigPortability(input)); }
      catch (error) { return { ...json({ error: error.message }), isError: true }; }
    });
    server.registerTool('create_mcp_config_portability_checkout', {
      description: 'Create a CAD $0.50 Stripe Checkout session for a full portability report. The customer is charged only after completing Checkout.',
      inputSchema: configSchema,
    }, async input => {
      if (!env.STRIPE_SECRET_KEY) return { ...json({ error: 'Stripe is not configured for this service.' }), isError: true };
      try { return json(await createStripeCheckoutSession({ input, origin, secretKey: env.STRIPE_SECRET_KEY, productName: 'MCP Config Portability Auditor' })); }
      catch (error) { return { ...json({ error: error.message }), isError: true }; }
    });
    server.registerTool('retrieve_paid_mcp_config_portability_report', {
      description: 'Retrieve the full report after Stripe confirms payment for the exact same input.',
      inputSchema: { input: configSchema, session_id: z.string().regex(/^cs_(test_|live_)?[A-Za-z0-9]+$/) },
    }, async ({ input, session_id: sessionId }) => {
      if (!env.STRIPE_SECRET_KEY) return { ...json({ error: 'Stripe is not configured for this service.' }), isError: true };
      try { return json(await retrieveStripePaidReport({ input, sessionId, secretKey: env.STRIPE_SECRET_KEY, productName: 'MCP Config Portability Auditor', run: auditConfigPortability })); }
      catch (error) { return { ...json({ error: error.message }), isError: true }; }
    });
    return server;
  }, { route: '/mcp', legacy: 'stateless' });
}
