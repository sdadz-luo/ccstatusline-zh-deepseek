import * as z from 'zod/mini';

const CoercedNumberSchema = z.pipe(
    z.transform<unknown, number>((value) => {
        if (typeof value !== 'string') {
            return value as number;
        }

        const trimmed = value.trim();
        if (trimmed.length === 0) {
            return value as unknown as number;
        }

        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : value as unknown as number;
    }),
    z.number()
);

const RateLimitPeriodSchema = z.object({
    used_percentage: z.optional(z.nullable(CoercedNumberSchema)),
    resets_at: z.optional(z.nullable(CoercedNumberSchema)) // Unix epoch seconds
});

// Claude apps gateway spend limit (Claude Code 2.1.251+). The dollar fields and
// period arrive separately from the percentage, so they can be absent.
const SpendLimitSchema = z.extend(RateLimitPeriodSchema, {
    used_usd: z.optional(z.nullable(CoercedNumberSchema)),
    limit_usd: z.optional(z.nullable(CoercedNumberSchema)),
    period: z.optional(z.nullable(z.string()))
});

export type RateLimitPeriod = z.infer<typeof RateLimitPeriodSchema>;

// A field Claude Code sends in a shape this version doesn't know is dropped,
// so the rest of the payload (and the status line) still renders.
function tolerant<T extends z.ZodMiniType>(schema: T) {
    return z.catch(z.optional(z.nullable(schema)), undefined);
}

// The likely cause of the last prompt cache miss (Claude Code 2.1.260+): cause
// names such as tools_changed, plus counts for some of them.
const LastMissCauseSchema = z.looseObject({
    causes: z.catch(z.array(z.string()), []),
    tools_added: tolerant(CoercedNumberSchema),
    tools_removed: tolerant(CoercedNumberSchema),
    system_char_delta: tolerant(CoercedNumberSchema)
});

// Prompt cache statistics for the main conversation (Claude Code 2.1.251+).
// Absent until the session's first API response. Timestamps are epoch seconds.
const PromptCacheSchema = z.object({
    warm: tolerant(z.boolean()),
    caching_observed: tolerant(z.boolean()),
    ttl: tolerant(z.string()),
    expires_at: tolerant(CoercedNumberSchema),
    requests: tolerant(CoercedNumberSchema),
    misses: tolerant(CoercedNumberSchema),
    expected_rebuilds: tolerant(CoercedNumberSchema),
    hit_ratio: tolerant(CoercedNumberSchema),
    cache_write_tokens: tolerant(CoercedNumberSchema),
    miss_recache_tokens: tolerant(CoercedNumberSchema),
    last_miss_at: tolerant(CoercedNumberSchema),
    last_miss_cause: tolerant(LastMissCauseSchema),
    miss_causes: tolerant(z.record(z.string(), CoercedNumberSchema)),
    recache_tokens_if_cold: tolerant(CoercedNumberSchema)
});

export const StatusJSONSchema = z.looseObject({
    hook_event_name: z.optional(z.string()),
    session_id: z.optional(z.string()),
    transcript_path: z.optional(z.string()),
    cwd: z.optional(z.string()),
    model: z.optional(z.union([
        z.string(),
        z.object({
            id: z.optional(z.string()),
            display_name: z.optional(z.string())
        })
    ])),
    workspace: z.optional(z.nullable(z.object({
        current_dir: z.optional(z.string()),
        project_dir: z.optional(z.string())
    }))),
    version: z.optional(z.nullable(z.string())),
    output_style: z.optional(z.nullable(z.object({ name: z.optional(z.string()) }))),
    effort: z.optional(z.nullable(z.object({ level: z.optional(z.nullable(z.string())) }))),
    cost: z.optional(z.nullable(z.object({
        total_cost_usd: z.optional(CoercedNumberSchema),
        total_duration_ms: z.optional(CoercedNumberSchema),
        total_api_duration_ms: z.optional(CoercedNumberSchema),
        total_lines_added: z.optional(CoercedNumberSchema),
        total_lines_removed: z.optional(CoercedNumberSchema)
    }))),
    context_window: z.optional(z.nullable(z.object({
        context_window_size: z.optional(z.nullable(CoercedNumberSchema)),
        total_input_tokens: z.optional(z.nullable(CoercedNumberSchema)),
        total_output_tokens: z.optional(z.nullable(CoercedNumberSchema)),
        current_usage: z.optional(z.nullable(z.union([
            CoercedNumberSchema,
            z.object({
                input_tokens: z.optional(CoercedNumberSchema),
                output_tokens: z.optional(CoercedNumberSchema),
                cache_creation_input_tokens: z.optional(CoercedNumberSchema),
                cache_read_input_tokens: z.optional(CoercedNumberSchema)
            })
        ]))),
        used_percentage: z.optional(z.nullable(CoercedNumberSchema)),
        remaining_percentage: z.optional(z.nullable(CoercedNumberSchema))
    }))),
    vim: z.optional(z.nullable(z.object({ mode: z.optional(z.string()) }))),
    // Only the Fast Mode widget reads it, so a malformed value is dropped
    // rather than failing the whole payload
    fast_mode: tolerant(z.boolean()),
    worktree: z.optional(z.nullable(z.object({
        name: z.optional(z.string()),
        path: z.optional(z.string()),
        branch: z.optional(z.string()),
        original_cwd: z.optional(z.string()),
        original_branch: z.optional(z.string())
    }))),
    // Claude Code reports the live prompt-cache state, including the real
    // expiry timestamp, so consumers do not have to infer it from transcript
    // timings. Absent on older Claude Code versions.
    prompt_cache: tolerant(PromptCacheSchema),
    rate_limits: z.optional(z.nullable(z.object({
        five_hour: z.optional(RateLimitPeriodSchema),
        seven_day: z.optional(RateLimitPeriodSchema),
        seven_day_sonnet: z.optional(z.nullable(RateLimitPeriodSchema)),
        seven_day_opus: z.optional(z.nullable(RateLimitPeriodSchema)),
        spend_limit: z.optional(z.nullable(SpendLimitSchema))
    })))
});

export type StatusJSON = z.infer<typeof StatusJSONSchema>;
