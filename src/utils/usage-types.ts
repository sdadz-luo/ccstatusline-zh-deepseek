import * as z from 'zod/mini';

export const FIVE_HOUR_BLOCK_MS = 5 * 60 * 60 * 1000;
export const SEVEN_DAY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// opencode 的用量接口只给重置时刻、不给窗口起点，月度窗口按 30 天近似。该常量只
// 用于进度条上的时间游标（elapsedPercent），实际重置时刻以接口返回值为准。
export const MONTHLY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export const UsageErrorSchema = z.enum(['no-credentials', 'timeout', 'rate-limited', 'api-error', 'parse-error']);
export type UsageError = z.infer<typeof UsageErrorSchema>;

export interface UsageData {
    sessionUsage?: number;  // five_hour.utilization (percentage)
    sessionUsageObservedAtMs?: number; // accepted idle refresh's fetch time; per render, never cached
    sessionResetAt?: string; // five_hour.resets_at
    weeklyUsage?: number;   // seven_day.utilization (percentage)
    weeklyResetAt?: string; // seven_day.resets_at
    monthlyUsage?: number;   // opencode go: usage.monthly.percent (已用百分比)
    monthlyResetAt?: string; // opencode go: usage.monthly.resetsAt
    apiSessionUsage?: number;      // the usage API's own sessionUsage, never rate_limits'; see usage-prefetch.ts
    error?: UsageError;
}

export interface UsageWindowMetrics {
    sessionDurationMs: number;
    elapsedMs: number;
    remainingMs: number;
    elapsedPercent: number;
    remainingPercent: number;
}

// Fields a usage fetch can supply and the cache stores.
export type UsageDataField = Exclude<keyof UsageData, 'error' | 'apiSessionUsage' | 'sessionUsageObservedAtMs'>;

// TypeScript can't narrow `target[field] = value` when `field` is a plain
// UsageDataField union at the call site (it can't prove `value`'s type
// matches whichever union member `field` happens to be), but it can when both
// are tied to the same generic `K` here. Shared because both usage-fetch.ts
// and usage-prefetch.ts need to assign UsageData fields by a dynamic key.
export function setUsageField<K extends UsageDataField>(target: Partial<UsageData>, field: K, value: UsageData[K]): void {
    target[field] = value;
}
