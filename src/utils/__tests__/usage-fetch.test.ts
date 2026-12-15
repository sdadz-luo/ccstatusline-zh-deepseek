import type * as childProcess from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    describe,
    expect,
    it
} from 'vitest';

import { parseUsageApiResponse } from '../usage-fetch';

const require = createRequire(import.meta.url);
const { execFileSync: realExecFileSync } = require('node:child_process') as { execFileSync: typeof childProcess.execFileSync };

interface UsageProbeResult {
    first: Record<string, unknown>;
    second: Record<string, unknown>;
    staleFallback: [boolean, boolean];
    lockExists: boolean;
    cacheExists: boolean;
    cacheContents: string | null;
    cacheDirFiles: string[];
    requestCount: number;
    requestHost: string | null;
    requestPath: string | null;
    requestAuthorization: string | null;
    homedir: string;
    lockContents: string | null;
    fetchedAtMs: number | null;
}

interface ProbeOptions {
    claudeConfigDir?: string;
    home: string;
    mode?: 'error' | 'status' | 'success' | 'unexpected';
    nowMs: number;
    requiredFields?: string[];
    forceRefresh?: boolean;
    responseBody?: string;
    responseHeaders?: Record<string, string>;
    statusCode?: number;
    gateway?: 'opencode';
    lockWrittenDuringRequest?: string;
}

interface TokenHome {
    bin: string;
    claudeConfig: string;
    home: string;
}

function createProbeHarness() {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ccstatusline-usage-test-'));
    const probeScriptPath = path.join(tempRoot, 'probe-usage.mjs');
    const usageModulePath = fileURLToPath(new URL('../usage.ts', import.meta.url));

    const probeScript = `
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const https = require('node:https');
const mode = process.env.TEST_REQUEST_MODE || 'success';
const responseBody = process.env.TEST_RESPONSE_BODY || '';
const responseHeaders = JSON.parse(process.env.TEST_RESPONSE_HEADERS_JSON || '{}');
const statusCode = Number(process.env.TEST_STATUS_CODE || (mode === 'success' ? '200' : '500'));
let requestCount = 0;
let requestHost = null;
let requestPath = null;
let requestAuthorization = null;

https.request = (...args) => {
    requestCount += 1;
    const callback = args.find(value => typeof value === 'function');
    const options = args.find(value => value && typeof value === 'object' && !Buffer.isBuffer(value));
    requestHost = options?.hostname ?? null;
    requestPath = options?.path ?? null;
    requestAuthorization = options?.headers?.Authorization ?? null;
    const requestHandlers = new Map();
    const responseHandlers = new Map();
    const response = {
        headers: responseHeaders,
        statusCode,
        setEncoding() {},
        on(event, handler) {
            const existing = responseHandlers.get(event) || [];
            existing.push(handler);
            responseHandlers.set(event, existing);
            return response;
        }
    };
    const request = {
        on(event, handler) {
            const existing = requestHandlers.get(event) || [];
            existing.push(handler);
            requestHandlers.set(event, existing);
            return request;
        },
        destroy() {},
        end() {
            if (process.env.TEST_LOCK_DURING_REQUEST) {
                fs.writeFileSync(lockFile, process.env.TEST_LOCK_DURING_REQUEST);
            }
            if (mode === 'error' || mode === 'unexpected') {
                for (const handler of requestHandlers.get('error') || []) {
                    handler(new Error('mock request failure'));
                }
                return;
            }
            callback?.(response);
            if (responseBody !== '') {
                for (const handler of responseHandlers.get('data') || []) handler(responseBody);
            }
            for (const handler of responseHandlers.get('end') || []) handler();
        }
    };
    return request;
};

const { fetchUsageData, getUsageFetchedAtMs, isStaleUsageFallback } = await import(${JSON.stringify(usageModulePath)});

const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const configHash = createHash('sha256').update(path.resolve(configDir)).digest('hex').slice(0, 16);
const lockFile = path.join(os.homedir(), '.cache', 'ccstatusline', 'usage-' + configHash + '.lock');
const cacheFile = path.join(os.homedir(), '.cache', 'ccstatusline', 'usage-' + configHash + '.json');
const nowMs = Number(process.env.TEST_NOW_MS || Date.now());
const requiredFields = JSON.parse(process.env.TEST_REQUIRED_FIELDS_JSON || '[]');
Date.now = () => nowMs;

const first = await fetchUsageData({ requiredFields, forceRefresh: process.env.TEST_FORCE_REFRESH === '1' });
const second = await fetchUsageData({ requiredFields });
const cacheDir = path.dirname(cacheFile);
process.stdout.write(JSON.stringify({
    first,
    second,
    staleFallback: [isStaleUsageFallback(first), isStaleUsageFallback(second)],
    lockExists: fs.existsSync(lockFile),
    cacheExists: fs.existsSync(cacheFile),
    cacheContents: fs.existsSync(cacheFile) ? fs.readFileSync(cacheFile, 'utf8') : null,
    cacheDirFiles: fs.existsSync(cacheDir) ? fs.readdirSync(cacheDir) : [],
    requestCount,
    requestHost,
    requestPath,
    requestAuthorization,
    homedir: os.homedir(),
    lockContents: fs.existsSync(lockFile) ? fs.readFileSync(lockFile, 'utf8') : null,
    fetchedAtMs: getUsageFetchedAtMs() ?? null
}));
`;

    fs.writeFileSync(probeScriptPath, probeScript);

    function createTokenHome(name: string): TokenHome {
        const home = path.join(tempRoot, `home-${name}`);
        const bin = path.join(tempRoot, `bin-${name}`);
        const claudeConfig = path.join(tempRoot, `claude-${name}`);
        fs.mkdirSync(home, { recursive: true });
        fs.mkdirSync(bin, { recursive: true });
        fs.mkdirSync(claudeConfig, { recursive: true });
        fs.writeFileSync(path.join(claudeConfig, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: 'test-token' } }));
        return { bin, claudeConfig, home };
    }

    function runProbe(options: ProbeOptions): UsageProbeResult {
        const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => {
            const normalizedKey = key.toUpperCase();
            return normalizedKey !== 'CLAUDE_CONFIG_DIR'
                && normalizedKey !== 'CLAUDE_SECURESTORAGE_CONFIG_DIR'
                && normalizedKey !== 'HTTPS_PROXY'
                && normalizedKey !== 'NO_PROXY'
                && normalizedKey !== 'ANTHROPIC_BASE_URL'
                && normalizedKey !== 'ANTHROPIC_API_KEY'
                && normalizedKey !== 'OPENCODE_API_KEY';
        }));

        Object.assign(env, {
            CCSTATUSLINE_DISABLE_USAGE_BACKGROUND_REFRESH: '1',
            HOME: options.home,
            USERPROFILE: options.home,
            PATH: '/nonexistent',
            TEST_REQUIRED_FIELDS_JSON: JSON.stringify(options.requiredFields ?? []),
            TEST_FORCE_REFRESH: options.forceRefresh ? '1' : '',
            TEST_NOW_MS: String(options.nowMs),
            TEST_REQUEST_MODE: options.mode ?? 'success',
            TEST_RESPONSE_BODY: options.responseBody ?? '',
            TEST_RESPONSE_HEADERS_JSON: JSON.stringify(options.responseHeaders ?? {}),
            TEST_STATUS_CODE: String(options.statusCode ?? ((options.mode ?? 'success') === 'success' ? 200 : 500))
        });

        if (options.claudeConfigDir !== undefined)
            env.CLAUDE_CONFIG_DIR = options.claudeConfigDir;
        if (options.lockWrittenDuringRequest !== undefined)
            env.TEST_LOCK_DURING_REQUEST = options.lockWrittenDuringRequest;
        if (options.gateway === 'opencode') {
            env.ANTHROPIC_BASE_URL = 'https://opencode.ai/inference/go';
            env.ANTHROPIC_API_KEY = 'opencode-key';
        }

        const output = realExecFileSync(process.execPath, [probeScriptPath], { encoding: 'utf8', env });
        const result = JSON.parse(output) as UsageProbeResult;
        expect(result.homedir).toBe(options.home);
        return result;
    }

    function cleanup(): void {
        fs.rmSync(tempRoot, { recursive: true, force: true });
    }

    return { cleanup, createTokenHome, runProbe };
}

function usageFilePath(profile: TokenHome, suffix: 'json' | 'lock' | 'credentials.lock'): string {
    const hash = createHash('sha256').update(path.resolve(profile.claudeConfig)).digest('hex').slice(0, 16);
    return path.join(profile.home, '.cache', 'ccstatusline', `usage-${hash}.${suffix}`);
}

function seedUsageCache(profile: TokenHome, contents: Record<string, unknown>): { cacheFile: string; mtimeMs: number } {
    const cacheDir = path.join(profile.home, '.cache', 'ccstatusline');
    fs.mkdirSync(cacheDir, { recursive: true });
    const cacheFile = usageFilePath(profile, 'json');
    fs.writeFileSync(cacheFile, JSON.stringify(contents));
    return { cacheFile, mtimeMs: fs.statSync(cacheFile).mtimeMs };
}

const CLAUDE_RESPONSE = JSON.stringify({
    five_hour: { utilization: 12.5, resets_at: '2030-01-01T00:00:00.000Z' },
    seven_day: { utilization: 34, resets_at: '2030-01-07T00:00:00.000Z' }
});

const OPENCODE_RESPONSE = JSON.stringify({
    usage: {
        rolling: { percent: 3, resetsAt: '2030-01-01T00:00:00.000Z' },
        weekly: { percent: 4, resetsAt: '2030-01-07T00:00:00.000Z' },
        monthly: { percent: 16, resetsAt: '2030-01-30T00:00:00.000Z' }
    }
});

function parseLockContents(lockContents: string | null): { blockedUntil: number; error?: string } | null {
    return lockContents ? JSON.parse(lockContents) as { blockedUntil: number; error?: string } : null;
}

describe('fetchUsageData cache and sources', () => {
    it('fetches Claude usage, parses session/weekly windows, and writes the cache atomically', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('claude');
            const nowMs = 1_900_000_000_000;
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs,
                responseBody: CLAUDE_RESPONSE
            });

            expect(result.first).toEqual({
                sessionUsage: 12.5,
                sessionResetAt: '2030-01-01T00:00:00.000Z',
                weeklyUsage: 34,
                weeklyResetAt: '2030-01-07T00:00:00.000Z'
            });
            expect(result.requestCount).toBe(1);
            expect(result.requestHost).toBe('api.anthropic.com');
            expect(result.requestPath).toBe('/api/oauth/usage');
            expect(result.requestAuthorization).toBe('Bearer test-token');
            expect(result.cacheExists).toBe(true);
            expect(JSON.parse(result.cacheContents ?? '{}')).toMatchObject({
                sessionUsage: 12.5,
                weeklyUsage: 34,
                source: 'claude'
            });
            expect(result.cacheDirFiles.some(name => name.endsWith('.tmp'))).toBe(false);
            expect(result.lockExists).toBe(false);
            expect(result.fetchedAtMs).toBe(nowMs);
        } finally {
            harness.cleanup();
        }
    });

    it('reuses a fresh cache without calling the API', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('fresh');
            const { mtimeMs } = seedUsageCache(home, {
                sessionUsage: 5,
                weeklyUsage: 6,
                tokenHash: createHash('sha256').update('test-token').digest('hex').slice(0, 16)
            });
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs: mtimeMs + 10_000,
                mode: 'unexpected'
            });

            expect(result.first).toMatchObject({ sessionUsage: 5, weeklyUsage: 6 });
            expect(result.requestCount).toBe(0);
        } finally {
            harness.cleanup();
        }
    });

    it('serves an expired cache as a stale fallback instead of waiting for the API', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('stale');
            const { mtimeMs } = seedUsageCache(home, {
                sessionUsage: 5,
                weeklyUsage: 6,
                tokenHash: createHash('sha256').update('test-token').digest('hex').slice(0, 16)
            });
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs: mtimeMs + 240_000,
                mode: 'unexpected'
            });

            expect(result.first).toMatchObject({ sessionUsage: 5, weeklyUsage: 6 });
            expect(result.staleFallback).toEqual([true, true]);
            expect(result.requestCount).toBe(0);
        } finally {
            harness.cleanup();
        }
    });

    it('refetches when the cached login fingerprint changes', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('fingerprint');
            const { mtimeMs } = seedUsageCache(home, {
                sessionUsage: 5,
                weeklyUsage: 6,
                tokenHash: 'deadbeefdeadbeef'
            });
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs: mtimeMs + 10_000,
                responseBody: CLAUDE_RESPONSE
            });

            expect(result.first).toMatchObject({ sessionUsage: 12.5, weeklyUsage: 34 });
            expect(result.requestCount).toBe(1);
        } finally {
            harness.cleanup();
        }
    });

    it('fetches opencode usage with its own endpoint and cache source', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('opencode');
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs: 1_900_000_000_000,
                gateway: 'opencode',
                responseBody: OPENCODE_RESPONSE
            });

            expect(result.first).toEqual({
                sessionUsage: 3,
                sessionResetAt: '2030-01-01T00:00:00.000Z',
                weeklyUsage: 4,
                weeklyResetAt: '2030-01-07T00:00:00.000Z',
                monthlyUsage: 16,
                monthlyResetAt: '2030-01-30T00:00:00.000Z'
            });
            expect(result.requestHost).toBe('opencode.ai');
            expect(result.requestPath).toBe('/inference/go/v1/usage');
            expect(result.requestAuthorization).toBe('Bearer opencode-key');
            expect(JSON.parse(result.cacheContents ?? '{}')).toMatchObject({ source: 'opencode', monthlyUsage: 16 });
        } finally {
            harness.cleanup();
        }
    });

    it('ignores a Claude cache when the opencode source is active', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('opencode-isolation');
            const { mtimeMs } = seedUsageCache(home, {
                sessionUsage: 5,
                weeklyUsage: 6,
                tokenHash: 'deadbeefdeadbeef',
                source: 'claude'
            });
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs: mtimeMs + 10_000,
                gateway: 'opencode',
                responseBody: OPENCODE_RESPONSE
            });

            expect(result.first).toMatchObject({ sessionUsage: 3, monthlyUsage: 16 });
            expect(result.requestCount).toBe(1);
        } finally {
            harness.cleanup();
        }
    });

    it('forceRefresh bypasses a fresh cache', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('force');
            const { mtimeMs } = seedUsageCache(home, {
                sessionUsage: 5,
                weeklyUsage: 6,
                tokenHash: createHash('sha256').update('test-token').digest('hex').slice(0, 16)
            });
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs: mtimeMs + 10_000,
                forceRefresh: true,
                responseBody: CLAUDE_RESPONSE
            });

            expect(result.requestCount).toBe(1);
            expect(result.first).toMatchObject({ sessionUsage: 12.5, weeklyUsage: 34 });
        } finally {
            harness.cleanup();
        }
    });

    it('clears its in-flight lock after a successful fetch', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('lock-clear');
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs: 1_900_000_000_000,
                responseBody: CLAUDE_RESPONSE
            });

            expect(result.lockExists).toBe(false);
        } finally {
            harness.cleanup();
        }
    });

    it('records rate-limit backoff from Retry-After when the API returns 429', () => {
        const harness = createProbeHarness();
        try {
            const home = harness.createTokenHome('rate-limit');
            const nowMs = 1_900_000_000_000;
            const result = harness.runProbe({
                home: home.home,
                claudeConfigDir: home.claudeConfig,
                nowMs,
                mode: 'status',
                statusCode: 429,
                responseHeaders: { 'retry-after': '120' }
            });

            expect(result.first).toEqual({ error: 'rate-limited' });
            const lock = parseLockContents(result.lockContents);
            expect(lock).toMatchObject({ error: 'rate-limited', blockedUntil: nowMs / 1000 + 120 });
            expect(result.requestCount).toBe(1);
        } finally {
            harness.cleanup();
        }
    });
});

describe('parseUsageApiResponse', () => {
    it('parses flat five_hour and seven_day buckets', () => {
        expect(parseUsageApiResponse(CLAUDE_RESPONSE)).toEqual({
            sessionUsage: 12.5,
            sessionResetAt: '2030-01-01T00:00:00.000Z',
            weeklyUsage: 34,
            weeklyResetAt: '2030-01-07T00:00:00.000Z'
        });
    });

    it('falls back to session and weekly entries in limits[] when flat buckets are absent', () => {
        const body = JSON.stringify({
            limits: [
                { kind: 'session', percent: 15, resets_at: '2030-02-01T00:00:00.000Z' },
                { kind: 'weekly_all', percent: 36, resets_at: '2030-02-07T00:00:00.000Z' }
            ]
        });

        expect(parseUsageApiResponse(body)).toEqual({
            sessionUsage: 15,
            sessionResetAt: '2030-02-01T00:00:00.000Z',
            weeklyUsage: 36,
            weeklyResetAt: '2030-02-07T00:00:00.000Z'
        });
    });

    it('prefers flat bucket values over limits[] and ignores placeholder entries', () => {
        const body = JSON.stringify({
            five_hour: { utilization: 42, resets_at: null },
            limits: [
                { kind: 'session', percent: 0, resets_at: null },
                { kind: 'weekly_all', percent: 0, resets_at: null }
            ]
        });

        expect(parseUsageApiResponse(body)).toEqual({
            sessionUsage: 42,
            sessionResetAt: undefined,
            weeklyUsage: undefined,
            weeklyResetAt: undefined
        });
    });
});
