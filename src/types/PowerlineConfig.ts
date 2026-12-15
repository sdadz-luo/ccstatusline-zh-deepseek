import * as z from 'zod/mini';

// Schema for powerline configuration
export const PowerlineConfigSchema = z.object({
    enabled: z._default(z.boolean(), false),
    separators: z._default(z.array(z.string()), ['\uE0B0']),
    separatorInvertBackground: z._default(z.array(z.boolean()), [false]),
    startCaps: z._default(z.array(z.string()), []),
    endCaps: z._default(z.array(z.string()), []),
    theme: z.optional(z.string()),
    autoAlign: z._default(z.boolean(), false),
    continueThemeAcrossLines: z._default(z.boolean(), false)
});

// Inferred type from schema
export type PowerlineConfig = z.infer<typeof PowerlineConfigSchema>;
