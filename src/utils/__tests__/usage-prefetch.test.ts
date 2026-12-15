import {
    beforeEach,
    describe,
    expect,
    it,
    vi
} from 'vitest';

import type { WidgetItem } from '../../types/Widget';
import {
    extractUsageDataFromRateLimits,
    hasUsageDependentWidgets,
    prefetchUsageDataIfNeeded
} from '../usage-prefetch';
import type { UsageData } from '../usage-types';

const fetchUsageData = vi.fn<(options: { requiredFields?: string[] }) => Promise<UsageData>>();
const getUsageFetchedAtMs = vi.fn<() => number | undefined>();
const isStaleUsageFallback = vi.fn<(data: UsageData) => boolean>();

vi.mock('../usage', () => ({
    fetchUsageData: (options: { requiredFields?: string[] }): Promise<UsageData> => fetchUsageData(options),
    getUsageFetchedAtMs: (): number | undefined => getUsageFetchedAtMs(),
    isStaleUsageFallback: (data: UsageData): boolean => isStaleUsageFallback(data)
}));

const item = (type: string, metadata?: Record<string, string>): WidgetItem => ({ id: type, type, metadata });

beforeEach(() => {
    vi.clearAllMocks();
    getUsageFetchedAtMs.mockReturnValue(undefined);
    isStaleUsageFallback.mockReturnValue(false);
});

describe('extractUsageDataFromRateLimits', () => {
    it('maps five_hour and seven_day windows and ignores unrelated fields', () => {
        const data = extractUsageDataFromRateLimits({
            five_hour: { used_percentage: 12, resets_at: 1_700_000_000 },
            seven_day: { used_percentage: 34, resets_at: 1_800_000_000 }
        });

        expect(data).toEqual({
            sessionUsage: 12,
            sessionResetAt: new Date(1_700_000_000 * 1000).toISOString(),
            weeklyUsage: 34,
            weeklyResetAt: new Date(1_800_000_000 * 1000).toISOString()
        });
    });

    it('returns null without usable rate limits', () => {
        expect(extractUsageDataFromRateLimits(undefined)).toBeNull();
        expect(extractUsageDataFromRateLimits({})).toBeNull();
        expect(extractUsageDataFromRateLimits({ spend_limit: { used_percentage: 50, used_usd: 1, limit_usd: 2 } })).toBeNull();
    });
});

describe('hasUsageDependentWidgets', () => {
    it('recognizes retained usage widgets only', () => {
        expect(hasUsageDependentWidgets([[item('session-usage')]])).toBe(true);
        expect(hasUsageDependentWidgets([[item('weekly-usage')]])).toBe(true);
        expect(hasUsageDependentWidgets([[item('monthly-usage')]])).toBe(true);
        expect(hasUsageDependentWidgets([[item('reset-timer')]])).toBe(true);
        expect(hasUsageDependentWidgets([[item('model'), item('git-status')]])).toBe(false);
        expect(hasUsageDependentWidgets([[item('weekly-sonnet-usage')]])).toBe(false);
    });
});

describe('prefetchUsageDataIfNeeded', () => {
    it('returns null when no usage widget is configured', async () => {
        expect(await prefetchUsageDataIfNeeded([[item('model')]], {})).toBeNull();
        expect(fetchUsageData).not.toHaveBeenCalled();
    });

    it('returns payload data without fetching when every field is present', async () => {
        const data = await prefetchUsageDataIfNeeded([[item('session-usage'), item('weekly-usage'), item('reset-timer')]], {
            rate_limits: {
                five_hour: { used_percentage: 10, resets_at: 1_700_000_000 },
                seven_day: { used_percentage: 20, resets_at: 1_800_000_000 }
            }
        });

        expect(data).toMatchObject({ sessionUsage: 10, weeklyUsage: 20 });
        expect(fetchUsageData).not.toHaveBeenCalled();
    });

    it('fetches missing fields and merges payload values over API values', async () => {
        fetchUsageData.mockResolvedValue({
            sessionUsage: 5,
            weeklyUsage: 15,
            monthlyUsage: 25,
            monthlyResetAt: '2030-01-01T00:00:00.000Z'
        });

        const data = await prefetchUsageDataIfNeeded([[item('session-usage'), item('weekly-usage'), item('monthly-usage')]], {
            rate_limits: {
                five_hour: { used_percentage: 10, resets_at: 1_700_000_000 },
                seven_day: { used_percentage: 20, resets_at: 1_800_000_000 }
            }
        });

        expect(fetchUsageData).toHaveBeenCalledWith({ requiredFields: ['monthlyUsage'] });
        expect(data).toMatchObject({ sessionUsage: 10, weeklyUsage: 20, monthlyUsage: 25 });
    });

    it('suppresses fetch errors when only the reset timer requirement is missing', async () => {
        fetchUsageData.mockResolvedValue({ error: 'timeout' });

        const data = await prefetchUsageDataIfNeeded([[item('reset-timer')]], {});

        expect(data).toBeNull();
    });

    it('surfaces fetch errors for usage percent widgets', async () => {
        fetchUsageData.mockResolvedValue({ error: 'timeout' });

        const data = await prefetchUsageDataIfNeeded([[item('session-usage')]], {});

        expect(data).toEqual({ error: 'timeout' });
    });

    it('exposes the API session percent for reset-timer hide states', async () => {
        fetchUsageData.mockResolvedValue({
            sessionUsage: 80,
            sessionResetAt: '2030-01-01T00:00:00.000Z'
        });

        const data = await prefetchUsageDataIfNeeded([[item('reset-timer', { hide: 'under-limit' })]], {});

        expect(data).toMatchObject({
            sessionUsage: 80,
            sessionResetAt: '2030-01-01T00:00:00.000Z',
            apiSessionUsage: 80
        });
    });
});
