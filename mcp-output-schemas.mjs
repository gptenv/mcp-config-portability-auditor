import { z } from 'zod';

const finding = z.object({ code: z.string(), severity: z.enum(['blocking', 'review']), server: z.string(), field: z.string(), message: z.string() });
const rendered = z.object({ client: z.string(), client_name: z.string(), format: z.enum(['JSON', 'TOML']), configuration: z.union([z.record(z.string(), z.json()), z.string()]), findings: z.array(finding) });
export const portabilityOutput = z.object({
  server_count: z.number().int().nonnegative(), target_count: z.number().int().nonnegative(),
  finding_count: z.number().int().nonnegative(), blocking_finding_count: z.number().int().nonnegative(),
  status: z.enum(['review_required', 'warnings_found', 'portable_with_supplied_options']),
  targets: z.array(rendered), findings: z.array(finding), limitations: z.array(z.string()),
});
