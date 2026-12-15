import type { StatusJSON } from '../types/StatusJSON';
import type { WidgetItem } from '../types/Widget';
import { isHidden } from '../widgets/shared/hideable';
import {
    SESSION_AT_LIMIT_HIDEABLE_STATE,
    SESSION_UNDER_LIMIT_HIDEABLE_STATE
} from '../widgets/shared/usage-display';

import {
    iterateJsonlLinesReverseSync,
    parseJsonlLine
} from './jsonl-lines';
import type { UsageData } from './usage';
import {
    fetchUsageData,
    getUsageFetchedAtMs,
    isStaleUsageFallback
} from './usage';
import type { UsageDataField } from './usage-types';
import { setUsageField } from './usage-types';

const USAGE_WIDGET_TYPES = new Set<string>([
    'session-usage',
    'weekly-usage',
    'monthly-usage',
    'reset-timer'
]);

const USAGE_DATA_FIELDS: UsageDataField[] = [
    'sessionUsage',
    'sessionResetAt',
    'weeklyUsage',
    'weeklyResetAt',
    'monthlyUsage',
    'monthlyResetAt'
];

interface UsageFieldRequirement {
    alternatives?: UsageDataField[];
    field: UsageDataField;
    // Fetch the field from the usage API even when the payload has it
    fromApi?: boolean;
    suppressFetchError?: boolean;
}

const EMPTY_USAGE_REQUIREMENTS: UsageFieldRequirement[] = [];

const USAGE_WIDGET_REQUIREMENTS: Record<string, UsageFieldRequirement[]> = {
    'session-usage': [{ field: 'sessionUsage' }],
    'weekly-usage': [{ field: 'weeklyUsage' }],
    'monthly-usage': [{ field: 'monthlyUsage' }],
    'reset-timer': [{ field: 'sessionResetAt', suppressFetchError: true }]
};

const USAGE_CURSOR_REQUIREMENTS: Record<string, UsageFieldRequirement> = {
    'session-usage': { field: 'sessionResetAt' },
    'weekly-usage': { field: 'weeklyResetAt' },
    'monthly-usage': { field: 'monthlyResetAt' }
};

// Block Reset Timer's under-limit hide state and Session Usage's at-limit hide
// state read the 5-hour block's percent from the usage API, kept as
// apiSessionUsage. The payload's percent comes from this session's last
// response, so in a session left idle while others use up the limit it never
// reaches 100%. Like the timer's own reset requirement, a failed fetch made
// only for it isn't an error, and the payload's percent stands in.
const SESSION_LIMIT_HIDE_REQUIREMENT: UsageFieldRequirement = { field: 'sessionUsage', fromApi: true, suppressFetchError: true };

function readsSessionLimit(item: WidgetItem): boolean {
    return (item.type === 'reset-timer' && isHidden(item, SESSION_UNDER_LIMIT_HIDEABLE_STATE.key))
        || (item.type === 'session-usage' && isHidden(item, SESSION_AT_LIMIT_HIDEABLE_STATE.key));
}

// Claude Code sends the usage percents with each of this session's API
// responses, so in a session left idle they stay where its last response left
// them while other sessions and devices use up the limits. Once that response
// is older than the usage API cache's lifetime, the API may know more, so the
// prefetch asks it too (a failure leaves the payload's percents), and a newer
// answer replaces them (see refreshIdlePayloadUsage).
const PAYLOAD_USAGE_TRUSTED_MS = 3 * 60 * 1000;
// One window's reset time differs by under a second between the payload (whole
// seconds) and the usage API (fractional ones)
const SAME_WINDOW_MS = 60 * 1000;

const PAYLOAD_USAGE_WINDOWS: { usageField: UsageDataField; resetField: UsageDataField }[] = [
    { usageField: 'sessionUsage', resetField: 'sessionResetAt' },
    { usageField: 'weeklyUsage', resetField: 'weeklyResetAt' }
];

// The model Claude Code names on the assistant messages it writes itself
const SYNTHETIC_MODEL = '<synthetic>';

interface TranscriptEntry {
    type?: unknown;
    timestamp?: unknown;
    isApiErrorMessage?: unknown;
    message?: { model?: unknown } | null;
}

// When the transcript's last API response was written. Prompts, tool results
// and local commands are written too, with no new percent behind them, and so
// are the assistant messages Claude Code makes up itself (an API error's, say).
function getLastResponseAtMs(transcriptPath: string | undefined): number | undefined {
    if (transcriptPath === undefined) {
        return undefined;
    }

    try {
        for (const line of iterateJsonlLinesReverseSync(transcriptPath)) {
            const entry = parseJsonlLine(line) as TranscriptEntry | null;
            if (entry?.type !== 'assistant' || entry.isApiErrorMessage === true || entry.message?.model === SYNTHETIC_MODEL) {
                continue;
            }

            const timestampMs = typeof entry.timestamp === 'string' ? Date.parse(entry.timestamp) : Number.NaN;
            if (Number.isFinite(timestampMs)) {
                return timestampMs;
            }
        }
    } catch {
        return undefined;
    }

    return undefined;
}

// The windows a widget on the line reads whose percent the payload supplies
function getPayloadUsageFields(rateLimitsData: UsageData | null, requirements: UsageFieldRequirement[]): UsageDataField[] {
    return PAYLOAD_USAGE_WINDOWS
        .map(({ usageField }) => usageField)
        .filter(field => rateLimitsData?.[field] !== undefined && requirements.some(requirement => requirement.field === field));
}

// When the payload's percents were reported, if that's long enough ago that the
// usage API may know more. Null when they're recent, or when the transcript has
// no response to date them by (a new one after /clear): then they stand.
function getIdlePayloadUsageTime(data: StatusJSON | undefined, nowMs: number): number | null {
    const seenAtMs = getLastResponseAtMs(data?.transcript_path);
    return seenAtMs !== undefined && nowMs - seenAtMs > PAYLOAD_USAGE_TRUSTED_MS ? seenAtMs : null;
}

function parseResetAtMs(value: unknown): number {
    return typeof value === 'string' ? Date.parse(value) : Number.NaN;
}

// Takes the usage API's percent for each window of an idle session's payload
// when the API sent it after the session's last response. It must be the same
// window, and no lower: usage never falls within a window, so a lower one is
// another login's (the credentials changed since the session's last
// response). Once the payload's window has reset, the API's current one wins.
function refreshIdlePayloadUsage(usageData: UsageData, rateLimitsData: UsageData, apiData: UsageData, payloadSeenAtMs: number, nowMs: number): void {
    const fetchedAtMs = getUsageFetchedAtMs();
    if (fetchedAtMs === undefined || fetchedAtMs <= payloadSeenAtMs) {
        return;
    }

    for (const { usageField, resetField } of PAYLOAD_USAGE_WINDOWS) {
        const payloadPercent = rateLimitsData[usageField];
        const apiPercent = apiData[usageField];
        if (typeof payloadPercent !== 'number' || typeof apiPercent !== 'number') {
            continue;
        }

        const payloadResetAtMs = parseResetAtMs(rateLimitsData[resetField]);
        const apiResetAtMs = parseResetAtMs(apiData[resetField]);
        const isSameWindow = Math.abs(payloadResetAtMs - apiResetAtMs) <= SAME_WINDOW_MS;
        // The API sends no reset time for a window nothing has used yet
        const isApiWindowCurrent = Number.isNaN(apiResetAtMs) || apiResetAtMs > nowMs;
        const isPayloadWindowOver = payloadResetAtMs <= nowMs && isApiWindowCurrent;
        if (isSameWindow ? apiPercent >= payloadPercent : isPayloadWindowOver) {
            setUsageField(usageData, usageField, apiPercent);
            setUsageField(usageData, resetField, apiData[resetField]);
            if (usageField === 'sessionUsage') {
                usageData.sessionUsageObservedAtMs = fetchedAtMs;
            }
        }
    }
}

// A cached answer can outlive its block: the cache is reused for minutes, and
// for as long as the API keeps failing. Once its block has reset, its percent
// says nothing about the current one.
function isFromCurrentBlock(apiData: UsageData): boolean {
    const resetAtMs = apiData.sessionResetAt === undefined ? Number.NaN : Date.parse(apiData.sessionResetAt);
    return Number.isNaN(resetAtMs) || resetAtMs > Date.now();
}

export function hasUsageDependentWidgets(lines: WidgetItem[][]): boolean {
    return lines.some(line => line.some(item => USAGE_WIDGET_TYPES.has(item.type)));
}

function isUsageCursorEnabled(item: WidgetItem): boolean {
    return item.metadata?.cursor === 'true';
}

function getUsageFieldRequirements(lines: WidgetItem[][]): UsageFieldRequirement[] {
    const requirements: UsageFieldRequirement[] = [];

    for (const line of lines) {
        for (const item of line) {
            requirements.push(...(USAGE_WIDGET_REQUIREMENTS[item.type] ?? EMPTY_USAGE_REQUIREMENTS));

            const cursorRequirement = USAGE_CURSOR_REQUIREMENTS[item.type];
            if (cursorRequirement && isUsageCursorEnabled(item)) {
                requirements.push(cursorRequirement);
            }

            if (readsSessionLimit(item)) {
                requirements.push(SESSION_LIMIT_HIDE_REQUIREMENT);
            }
        }
    }

    return requirements;
}

function hasUsageDataField(data: UsageData | null | undefined, field: UsageDataField): boolean {
    return data?.[field] !== undefined;
}

function isUsageRequirementSatisfied(data: UsageData | null, requirement: UsageFieldRequirement): boolean {
    if (hasUsageDataField(data, requirement.field)) {
        return true;
    }

    return requirement.alternatives?.some(field => hasUsageDataField(data, field)) ?? false;
}

function getMissingFetchRequirements(
    data: UsageData | null,
    requirements: UsageFieldRequirement[]
): { fields: UsageDataField[]; suppressFetchError: boolean } {
    const missing = new Set<UsageDataField>();
    let hasUnsuppressedMissingRequirement = false;

    for (const requirement of requirements) {
        if (requirement.fromApi || !isUsageRequirementSatisfied(data, requirement)) {
            missing.add(requirement.field);
            if (!requirement.suppressFetchError) {
                hasUnsuppressedMissingRequirement = true;
            }
        }
    }

    return {
        fields: Array.from(missing),
        suppressFetchError: missing.size > 0 && !hasUnsuppressedMissingRequirement
    };
}

function hasAnyUsageDataField(data: UsageData | null | undefined): boolean {
    return USAGE_DATA_FIELDS.some(field => data?.[field] !== undefined);
}

function pickDefinedUsageFields(data: UsageData | null | undefined): Partial<UsageData> {
    const picked: Partial<UsageData> = {};

    for (const field of USAGE_DATA_FIELDS) {
        const value = data?.[field];
        if (value !== undefined) {
            setUsageField(picked, field, value);
        }
    }

    return picked;
}

function mergeUsageData(rateLimitsData: UsageData | null, apiData: UsageData): UsageData {
    return {
        ...pickDefinedUsageFields(apiData),
        ...pickDefinedUsageFields(rateLimitsData),
        ...(apiData.error ? { error: apiData.error } : {})
    };
}

function epochSecondsToIsoString(epochSeconds: number | null | undefined): string | undefined {
    if (epochSeconds === null || epochSeconds === undefined || !Number.isFinite(epochSeconds)) {
        return undefined;
    }
    return new Date(epochSeconds * 1000).toISOString();
}

export function extractUsageDataFromRateLimits(rateLimits: StatusJSON['rate_limits']): UsageData | null {
    if (!rateLimits) {
        return null;
    }

    const usageData: UsageData = {
        sessionUsage: rateLimits.five_hour?.used_percentage ?? undefined,
        sessionResetAt: epochSecondsToIsoString(rateLimits.five_hour?.resets_at),
        weeklyUsage: rateLimits.seven_day?.used_percentage ?? undefined,
        weeklyResetAt: epochSecondsToIsoString(rateLimits.seven_day?.resets_at)
    };

    return hasAnyUsageDataField(usageData) ? usageData : null;
}

export async function prefetchUsageDataIfNeeded(lines: WidgetItem[][], data?: StatusJSON): Promise<UsageData | null> {
    if (!hasUsageDependentWidgets(lines)) {
        return null;
    }

    const rateLimitsData = extractUsageDataFromRateLimits(data?.rate_limits);
    const requirements = getUsageFieldRequirements(lines);
    const nowMs = Date.now();
    const payloadUsageFields = getPayloadUsageFields(rateLimitsData, requirements);
    const payloadSeenAtMs = payloadUsageFields.length > 0 ? getIdlePayloadUsageTime(data, nowMs) : null;
    if (payloadSeenAtMs !== null) {
        requirements.push(...payloadUsageFields.map(field => ({ field, fromApi: true, suppressFetchError: true })));
    }

    const missingRequirements = getMissingFetchRequirements(rateLimitsData, requirements);
    const missingFields = missingRequirements.fields;

    if (missingFields.length === 0) {
        return rateLimitsData;
    }

    const apiData = await fetchUsageData({ requiredFields: missingFields });
    if (apiData.error && missingRequirements.suppressFetchError) {
        return hasAnyUsageDataField(apiData)
            ? mergeUsageData(rateLimitsData, { ...apiData, error: undefined })
            : rateLimitsData;
    }

    const usageData = mergeUsageData(rateLimitsData, apiData);
    if (payloadSeenAtMs !== null && rateLimitsData && !apiData.error) {
        refreshIdlePayloadUsage(usageData, rateLimitsData, apiData, payloadSeenAtMs, nowMs);
    }

    // A stale fallback is the last good cache, served while the API can't be reached
    // once it has outlived a refresh, so like a failed fetch it leaves the payload's percent to decide
    if (requirements.includes(SESSION_LIMIT_HIDE_REQUIREMENT) && apiData.sessionUsage !== undefined && isFromCurrentBlock(apiData) && !isStaleUsageFallback(apiData)) {
        usageData.apiSessionUsage = apiData.sessionUsage;
    }
    return usageData;
}
