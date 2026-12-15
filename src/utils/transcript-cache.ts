import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type {
    TranscriptAnalysis,
    TranscriptAnalysisOptions
} from './jsonl-metrics';
import { getSubagentTranscriptPaths } from './subagent-paths';

const CACHE_DIR = path.join(os.homedir(), '.cache', 'ccstatusline', 'transcript-cache');
// Bumped whenever the cached shape changes; older files then miss and are replaced.
const CACHE_VERSION = 1;
// One file per transcript path (the latest options key wins), so growth follows
// distinct sessions rather than repaints. Prune beyond this many files.
const MAX_CACHE_FILES = 200;

interface SubagentFingerprint {
    path: string;
    size: number;
    mtimeMs: number;
}

export interface TranscriptCacheSnapshot {
    size: number;
    mtimeMs: number;
}

interface CachedTranscriptAnalysis {
    version: number;
    path: string;
    size: number;
    mtimeMs: number;
    optionsKey: string;
    subagents: SubagentFingerprint[];
    analysis: TranscriptAnalysis;
}

/**
 * A stable key for the option flags that change what a scan collects. Callers
 * that ask for different slices of the transcript must not share an entry.
 */
export function buildTranscriptOptionsKey(options: TranscriptAnalysisOptions): string {
    const windows = [...(options.speedWindowSeconds ?? [])].sort((a, b) => a - b);
    return JSON.stringify({
        sessionDuration: options.includeSessionDuration === true,
        speedMetrics: options.includeSpeedMetrics === true,
        subagents: options.includeSubagents === true,
        speedWindows: windows,
        compaction: options.includeCompactionStats === true,
        thinkingEffort: options.includeThinkingEffort === true,
        sessionName: options.includeSessionName === true
    });
}

function getCacheFilePath(transcriptPath: string): string {
    const hash = createHash('sha256')
        .update(path.resolve(transcriptPath))
        .digest('hex')
        .slice(0, 20);
    return path.join(CACHE_DIR, `${hash}.json`);
}

function isCachedTranscriptAnalysis(value: unknown): value is CachedTranscriptAnalysis {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const entry = value as Record<string, unknown>;
    return entry.version === CACHE_VERSION
        && typeof entry.path === 'string'
        && typeof entry.size === 'number'
        && typeof entry.mtimeMs === 'number'
        && typeof entry.optionsKey === 'string'
        && Array.isArray(entry.subagents)
        && typeof entry.analysis === 'object'
        && entry.analysis !== null;
}

// Subagent files grow while a session runs, and a cache entry must not outlive
// them: the speed metrics bake in what those files contained at scan time.
function subagentFingerprintsMatch(cached: CachedTranscriptAnalysis): boolean {
    for (const fingerprint of cached.subagents) {
        try {
            const stat = fs.statSync(fingerprint.path);
            if (stat.size !== fingerprint.size || stat.mtimeMs !== fingerprint.mtimeMs) {
                return false;
            }
        } catch {
            return false;
        }
    }
    return true;
}

function collectSubagentFingerprints(transcriptPath: string, agentIds: readonly string[]): SubagentFingerprint[] {
    const fingerprints: SubagentFingerprint[] = [];
    for (const subagentPath of getSubagentTranscriptPaths(transcriptPath, new Set(agentIds))) {
        try {
            const stat = fs.statSync(subagentPath);
            fingerprints.push({ path: subagentPath, size: stat.size, mtimeMs: stat.mtimeMs });
        } catch {
            // Vanished between listing and stat: leave it out and let the next
            // write try again; the session transcript itself still matches.
        }
    }
    return fingerprints;
}

/** The cache entry for a transcript path, regardless of whether the transcript changed since. */
function readCacheEntry(transcriptPath: string): CachedTranscriptAnalysis | null {
    try {
        const raw: unknown = JSON.parse(fs.readFileSync(getCacheFilePath(transcriptPath), 'utf8'));
        if (!isCachedTranscriptAnalysis(raw)) {
            return null;
        }
        if (raw.path !== path.resolve(transcriptPath)) {
            return null;
        }
        return raw;
    } catch {
        return null;
    }
}

/** The cache entry for a transcript, when it exists and the transcript has not changed since. */
function readCacheFile(transcriptPath: string, stat: fs.Stats): CachedTranscriptAnalysis | null {
    const cache = readCacheEntry(transcriptPath);
    if (!cache) {
        return null;
    }
    if (cache.size !== stat.size || cache.mtimeMs !== stat.mtimeMs) {
        return null;
    }
    return cache;
}

/**
 * Returns a previously scanned analysis when the transcript and every subagent
 * file it references are unchanged, otherwise null.
 *
 * @param optionsKey - From buildTranscriptOptionsKey; entries written for other flags miss.
 */
export function readCachedTranscriptAnalysis(transcriptPath: string, optionsKey: string): TranscriptAnalysis | null {
    try {
        const stat = fs.statSync(transcriptPath);
        const cached = readCacheFile(transcriptPath, stat);
        if (cached?.optionsKey !== optionsKey) {
            return null;
        }
        if (!subagentFingerprintsMatch(cached)) {
            return null;
        }
        return cached.analysis;
    } catch {
        return null;
    }
}

/**
 * The last good analysis written for this transcript, even when the file has
 * changed since. Used only as a fallback when a fresh scan fails, so a
 * transient read error shows the previous values instead of zeroed defaults.
 * Subagent fingerprints are deliberately ignored for the same reason: a
 * slightly stale reading beats resetting every transcript-backed widget.
 */
export function readFallbackTranscriptAnalysis(transcriptPath: string, optionsKey: string): TranscriptAnalysis | null {
    const cache = readCacheEntry(transcriptPath);
    if (cache?.optionsKey !== optionsKey) {
        return null;
    }
    return cache.analysis;
}

/**
 * The agent ids a previous scan of this transcript referenced, when the
 * transcript and its subagent files are unchanged; null when no usable entry
 * exists (a scan is needed), [] when the entry recorded none.
 *
 * Agent ids do not depend on the option flags, so any entry for the transcript
 * can answer this — the caller uses it to skip a second full pass over the file.
 */
export function readCachedAgentIds(transcriptPath: string): string[] | null {
    try {
        const stat = fs.statSync(transcriptPath);
        const cached = readCacheFile(transcriptPath, stat);
        if (!cached) {
            return null;
        }
        if (!subagentFingerprintsMatch(cached)) {
            return null;
        }
        return Array.isArray(cached.analysis.agentIds) ? cached.analysis.agentIds : [];
    } catch {
        return null;
    }
}

function pruneCacheDir(): void {
    try {
        const entries = fs.readdirSync(CACHE_DIR, { withFileTypes: true })
            .filter(entry => entry.isFile() && entry.name.endsWith('.json'));
        if (entries.length <= MAX_CACHE_FILES) {
            return;
        }

        const withTimes = entries.map((entry) => {
            const filePath = path.join(CACHE_DIR, entry.name);
            try {
                return { filePath, mtimeMs: fs.statSync(filePath).mtimeMs };
            } catch {
                return { filePath, mtimeMs: 0 };
            }
        }).sort((a, b) => a.mtimeMs - b.mtimeMs);

        for (const entry of withTimes.slice(0, entries.length - MAX_CACHE_FILES)) {
            try {
                fs.rmSync(entry.filePath, { force: true });
            } catch {
                // Another process may already have removed it.
            }
        }
    } catch {
        // Pruning is housekeeping; failing it must not fail a render.
    }
}

/**
 * Records a completed scan so a repaint that finds the transcript unchanged
 * can skip it. A caller that scanned the file over time passes the snapshot it
 * took before scanning, so an append during the scan cannot be stamped onto an
 * analysis that did not read it.
 */
export function writeCachedTranscriptAnalysis(
    transcriptPath: string,
    optionsKey: string,
    analysis: TranscriptAnalysis,
    snapshot?: TranscriptCacheSnapshot
): void {
    try {
        const stat = snapshot ?? fs.statSync(transcriptPath);
        const agentIds = Array.isArray(analysis.agentIds) ? analysis.agentIds : [];
        const cache: CachedTranscriptAnalysis = {
            version: CACHE_VERSION,
            path: path.resolve(transcriptPath),
            size: stat.size,
            mtimeMs: stat.mtimeMs,
            optionsKey,
            subagents: collectSubagentFingerprints(transcriptPath, agentIds),
            analysis
        };

        fs.mkdirSync(CACHE_DIR, { recursive: true });
        const target = getCacheFilePath(transcriptPath);
        // A concurrent render may write the same entry; the rename keeps readers
        // on either the old or the new file, never a torn one.
        const temp = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
        fs.writeFileSync(temp, JSON.stringify(cache), 'utf8');
        fs.renameSync(temp, target);
        pruneCacheDir();
    } catch {
        // Best-effort: a failed write only means the next render scans again.
    }
}
