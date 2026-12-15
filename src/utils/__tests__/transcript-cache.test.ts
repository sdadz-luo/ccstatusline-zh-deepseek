import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import * as path from 'node:path';
import {
    afterAll,
    beforeAll,
    describe,
    expect,
    it
} from 'vitest';

import type { TranscriptAnalysis } from '../jsonl-metrics';
import {
    buildTranscriptOptionsKey,
    readCachedAgentIds,
    readCachedTranscriptAnalysis,
    readFallbackTranscriptAnalysis,
    writeCachedTranscriptAnalysis
} from '../transcript-cache';

const OPTIONS_KEY = buildTranscriptOptionsKey({ includeSubagents: true });
const CACHE_DIR = path.join(os.homedir(), '.cache', 'ccstatusline', 'transcript-cache');

let workDir = '';
const createdTranscripts: string[] = [];

// The cache is keyed by absolute transcript path, so per-test transcripts in a
// temp directory never collide with a real session; both the transcripts and
// their entries are removed afterwards.
function writeTranscript(name: string, content: string): string {
    const file = path.join(workDir, name);
    fs.writeFileSync(file, content, 'utf8');
    createdTranscripts.push(file);
    return file;
}

function cacheFileFor(transcriptPath: string): string {
    const hash = createHash('sha256')
        .update(path.resolve(transcriptPath))
        .digest('hex')
        .slice(0, 20);
    return path.join(CACHE_DIR, `${hash}.json`);
}

function createAnalysis(overrides: Partial<TranscriptAnalysis> = {}): TranscriptAnalysis {
    return {
        tokenMetrics: {
            inputTokens: 100,
            outputTokens: 50,
            cachedTokens: 25,
            cacheReadTokens: 20,
            cacheCreationTokens: 5,
            totalTokens: 175,
            contextLength: 1000,
            peakBreakdown: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 },
            offPeakBreakdown: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 }
        },
        sessionDuration: '1h 0m',
        speedMetricsCollection: null,
        compactionData: null,
        thinkingEffort: undefined,
        sessionName: null,
        agentIds: [],
        ...overrides
    };
}

beforeAll(() => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccstatusline-transcript-cache-'));
});

afterAll(() => {
    for (const transcriptPath of createdTranscripts) {
        try {
            fs.rmSync(cacheFileFor(transcriptPath), { force: true });
        } catch {
            // Best-effort cleanup.
        }
    }
    fs.rmSync(workDir, { recursive: true, force: true });
});

describe('transcript cache', () => {
    it('serves a written analysis back for an unchanged transcript', () => {
        const transcript = writeTranscript('hit.jsonl', '{"a":1}\n');
        const analysis = createAnalysis();

        writeCachedTranscriptAnalysis(transcript, OPTIONS_KEY, analysis);

        expect(readCachedTranscriptAnalysis(transcript, OPTIONS_KEY)).toEqual(analysis);
    });

    it('misses when the option key differs', () => {
        const transcript = writeTranscript('options.jsonl', '{"a":1}\n');
        writeCachedTranscriptAnalysis(transcript, OPTIONS_KEY, createAnalysis());

        const otherKey = buildTranscriptOptionsKey({ includeSpeedMetrics: true });
        expect(readCachedTranscriptAnalysis(transcript, otherKey)).toBeNull();
    });

    it('misses after the transcript changes', () => {
        const transcript = writeTranscript('grow.jsonl', '{"a":1}\n');
        writeCachedTranscriptAnalysis(transcript, OPTIONS_KEY, createAnalysis());

        fs.writeFileSync(transcript, '{"a":1}\n{"b":2}\n', 'utf8');

        expect(readCachedTranscriptAnalysis(transcript, OPTIONS_KEY)).toBeNull();
    });

    it('stores the caller snapshot so an append during the scan is not stamped as cached', () => {
        const transcript = writeTranscript('snapshot.jsonl', '{"a":1}\n');
        const before = fs.statSync(transcript);
        const analysis = createAnalysis();

        fs.appendFileSync(transcript, '{"b":2}\n', 'utf8');
        writeCachedTranscriptAnalysis(transcript, OPTIONS_KEY, analysis, {
            size: before.size,
            mtimeMs: before.mtimeMs
        });

        expect(readCachedTranscriptAnalysis(transcript, OPTIONS_KEY)).toBeNull();
    });

    it('serves the last good analysis as a fallback after the transcript changes', () => {
        const transcript = writeTranscript('fallback.jsonl', '{"a":1}\n');
        const analysis = createAnalysis();
        writeCachedTranscriptAnalysis(transcript, OPTIONS_KEY, analysis);

        fs.appendFileSync(transcript, '{"b":2}\n', 'utf8');

        expect(readCachedTranscriptAnalysis(transcript, OPTIONS_KEY)).toBeNull();
        expect(readFallbackTranscriptAnalysis(transcript, OPTIONS_KEY)).toEqual(analysis);
        expect(readFallbackTranscriptAnalysis(transcript, buildTranscriptOptionsKey({ includeSpeedMetrics: true }))).toBeNull();
    });

    it('misses after a referenced subagent transcript changes', () => {
        const transcript = writeTranscript('agent.jsonl', '{"agentId":"abc"}\n');
        const subagentsDir = path.join(workDir, 'subagents');
        fs.mkdirSync(subagentsDir, { recursive: true });
        const subagentFile = path.join(subagentsDir, 'agent-abc.jsonl');
        fs.writeFileSync(subagentFile, '{"usage":1}\n', 'utf8');

        writeCachedTranscriptAnalysis(transcript, OPTIONS_KEY, createAnalysis({ agentIds: ['abc'] }));
        expect(readCachedTranscriptAnalysis(transcript, OPTIONS_KEY)).not.toBeNull();

        fs.writeFileSync(subagentFile, '{"usage":1}\n{"usage":2}\n', 'utf8');

        expect(readCachedTranscriptAnalysis(transcript, OPTIONS_KEY)).toBeNull();
    });

    it('treats a corrupted entry as a miss', () => {
        const transcript = writeTranscript('corrupt.jsonl', '{"a":1}\n');
        writeCachedTranscriptAnalysis(transcript, OPTIONS_KEY, createAnalysis());

        fs.writeFileSync(cacheFileFor(transcript), '{not json', 'utf8');

        expect(readCachedTranscriptAnalysis(transcript, OPTIONS_KEY)).toBeNull();
    });

    it('reports cached agent ids and distinguishes no-entry from no-agents', () => {
        const transcript = writeTranscript('ids.jsonl', '{"agentId":"xyz"}\n');

        expect(readCachedAgentIds(transcript)).toBeNull();

        writeCachedTranscriptAnalysis(transcript, OPTIONS_KEY, createAnalysis({ agentIds: ['xyz'] }));
        expect(readCachedAgentIds(transcript)).toEqual(['xyz']);
    });
});
