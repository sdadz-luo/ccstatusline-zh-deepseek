import * as z from 'zod/mini';

import { ColorLevelSchema } from './ColorLevel';
import { GlobalNumberFormatSchema } from './NumberFormat';
import { PowerlineConfigSchema } from './PowerlineConfig';
import { WidgetItemSchema } from './Widget';

// Current version - bump this when making breaking changes to the schema
export const CURRENT_VERSION = 4;

// Which side(s) of a widget the default padding is applied to
export const DefaultPaddingSideSchema = z.enum(['both', 'left', 'right']);
export type DefaultPaddingSide = z.infer<typeof DefaultPaddingSideSchema>;

export const InstallationMetadataSchema = z.discriminatedUnion('method', [
    z.object({
        method: z.literal('auto-update'),
        packageManager: z.enum(['npm', 'bun'])
    }),
    z.object({
        method: z.literal('pinned'),
        installedVersion: z.optional(z.string())
    }),
    z.object({
        method: z.literal('self-managed'),
        packageManager: z._default(z.enum(['npm', 'bun', 'unknown']), 'unknown')
    }),
    z.object({
        method: z.literal('unknown'),
        packageManager: z._default(z.enum(['npm', 'bun', 'unknown']), 'unknown')
    })
]);

// Schema for v1 settings (before version field was added)
export const SettingsSchema_v1 = z.object({
    lines: z.optional(z.array(z.array(WidgetItemSchema))),
    colorLevel: z.optional(ColorLevelSchema),
    defaultSeparator: z.optional(z.string()),
    defaultPadding: z.optional(z.string()),
    inheritSeparatorColors: z.optional(z.boolean()),
    overrideBackgroundColor: z.optional(z.string()),
    overrideForegroundColor: z.optional(z.string()),
    globalBold: z.optional(z.boolean())
});

// Main settings schema with defaults
export const SettingsSchema = z.object({
    version: z._default(z.number(), CURRENT_VERSION),
    lines: z._default(
        z.array(z.array(WidgetItemSchema)).check(z.minLength(1)),
        [
            [
                { id: '1', type: 'model', color: 'cyan' },
                { id: '2', type: 'separator' },
                { id: '3', type: 'context-bar', color: 'blue' },
                { id: '4', type: 'separator' },
                { id: '5', type: 'git-status', color: 'yellow' },
                { id: '6', type: 'separator' },
                { id: '7', type: 'session-cost', color: 'green' }
            ],
            [],
            []
        ]
    ), // Ensure max 3 lines
    colorLevel: z._default(ColorLevelSchema, 2),
    defaultSeparator: z.optional(z.string()),
    defaultPadding: z.optional(z.string()),
    defaultPaddingSide: z._default(DefaultPaddingSideSchema, 'both'),
    inheritSeparatorColors: z._default(z.boolean(), false),
    overrideBackgroundColor: z.optional(z.string()),
    overrideForegroundColor: z.optional(z.string()),
    globalBold: z._default(z.boolean(), false),
    numberFormat: z.optional(GlobalNumberFormatSchema),
    gitCacheTtlSeconds: z._default(z.number().check(z.gte(0), z.lte(60)), 5),
    // How long a "no TTY" result is reused for the same session, in seconds.
    // Detected widths are re-probed each render so terminal resizes take effect.
    // NOTE: 0 disables the cache (always probe). This deliberately differs from
    // gitCacheTtlSeconds above, where 0 means "never expire".
    terminalWidthCacheTtlSeconds: z._default(z.number().check(z.gte(0), z.lte(300)), 5),
    customCommandCacheTtlSeconds: z._default(z.number().check(z.gte(0), z.lte(60)), 0),
    minimalistMode: z._default(z.boolean(), false),
    powerline: z._default(PowerlineConfigSchema, {
        enabled: false,
        separators: ['\uE0B0'],
        separatorInvertBackground: [false],
        startCaps: [],
        endCaps: [],
        theme: undefined,
        autoAlign: false,
        continueThemeAcrossLines: false
    }),
    updatemessage: z.optional(z.object({
        message: z.optional(z.nullable(z.string())),
        remaining: z.optional(z.nullable(z.number()))
    })),
    installation: z.optional(InstallationMetadataSchema)
});

// Inferred type from schema
export type Settings = z.infer<typeof SettingsSchema>;
export type InstallationMetadata = z.infer<typeof InstallationMetadataSchema>;
export type ResolvedInstallationMetadata
    = | Exclude<InstallationMetadata, { method: 'pinned' }>
        | (Extract<InstallationMetadata, { method: 'pinned' }> & { packageManager: 'npm' | 'bun' | 'unknown' });

// Export a default settings constant for reference
export const DEFAULT_SETTINGS: Settings = SettingsSchema.parse({});
