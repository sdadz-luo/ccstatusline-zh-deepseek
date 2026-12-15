# Development

Development setup, project structure, and API documentation for `ccstatusline`.

If you want the main project overview, return to [README.md](../README.md).

## Prerequisites

- [Bun](https://bun.sh) (v1.0+)
- Git
- Node.js 14+ (optional, for running the built `dist/ccstatusline.js` binary or npm publishing)

## Setup

```bash
# Clone the repository
git clone https://github.com/sirmalloc/ccstatusline.git
cd ccstatusline

# Install dependencies
bun install
```

## Development Commands

```bash
# Run in TUI mode
bun run start

# Run in TUI mode with in-place reload: ctrl+r restarts on the latest code,
# keeping unsaved settings, the current screen and cursor. --config is
# optional and keeps a scratch setup separate from your real config.
CCSTATUSLINE_DEV_RELOAD=1 bun run start --config /tmp/ccstatusline-dev.json

# Test piped mode with example payload
bun run example

# Run tests
bun test

# Run typecheck + eslint checks without modifying files
bun run lint

# Apply ESLint auto-fixes intentionally
bun run lint:fix

# Build for distribution
bun run build

# Generate TypeDoc documentation
bun run docs
```

With `CCSTATUSLINE_DEV_RELOAD=1`, Ctrl+R restarts the interactive process with its original arguments, restoring unsaved settings, supported screens, and the selected line/widget. Confirmations, import/export, and install/update screens return to the main menu; transient editor drafts are not part of the snapshot. Reload is ignored while an action is in flight. After a crash, fix the code and press Enter to retry, or `q` to quit. The supervisor uses a private temporary snapshot directory and removes it when it exits; piped rendering is unaffected.

## Configuration Files

- `~/.config/ccstatusline/settings.json` - ccstatusline UI/render settings
- `~/.claude/settings.json` - Claude Code settings (`statusLine` command object)
- `~/.cache/ccstatusline/block-cache-*.json` - block timer cache, including one-minute no-active-block results (keyed by Claude config directory hash)
- `~/.cache/ccstatusline/git-cache/git-*.json` - persistent git widget command cache
- `~/.cache/ccstatusline/transcript-cache/<hash>.json` - transcript analysis results, keyed by the absolute transcript path (20-hex SHA-256 prefix) and validated by the transcript's size/mtime, the referenced subagent files' size/mtime, and a key of the analysis option flags; entries are stamped with the pre-scan snapshot, and failed scans are never cached (the last good analysis is used as a fallback)
- `~/.cache/ccstatusline/terminal-width.json` - per-session no-width probe results; detected numeric widths are not persisted by the renderer
- `~/.cache/ccstatusline/usage-<profileHash>.json` and `~/.cache/ccstatusline/usage-<profileHash>.lock` - per-profile usage API data cache (written atomically via temp + rename) and fetch backoff lock
- `~/.cache/ccstatusline/usage-<profileHash>.credentials.lock` - per-profile 30-second backoff after a usage credential lookup finds no OAuth login, also tagged with its credential source

If you use a custom Claude config location, set `CLAUDE_CONFIG_DIR` and ccstatusline will read/write that path instead of `~/.claude`.

On macOS, usage credentials for a custom profile come from `Claude Code-credentials-<sha256(configDir)[:8]>`, then that profile's `.credentials.json`; the lookup does not fall back to another profile's Keychain entry. The hash uses the raw `CLAUDE_CONFIG_DIR` value normalized to NFC, without path resolution. `CLAUDE_SECURESTORAGE_CONFIG_DIR` overrides that hash input, including an empty value to force the default service lookup. Default lookup tries the plain service, then the same service scoped to `os.userInfo().username` if no OAuth token was found, then discovered suffixed services and the credentials file. If the OS username cannot be resolved, the account-scoped retry is skipped. Both access and refresh tokens are preserved for cache identity checks. Other platforms use the credentials file directly. Each Keychain subprocess has a five-second timeout; a timeout stops further Keychain probes for that lookup (including the username retry) and continues with the current profile’s credentials file, while an ordinary miss continues to the next source. A missing OAuth login triggers a profile-specific 30-second lookup backoff.

Usage file names use the first 16 hex characters of SHA-256 of `path.resolve(getClaudeConfigDir())`, including for the default profile. This file identity is separate from the raw environment value used for Keychain service selection. All usage cache freshness checks, stale reads, request locks, lock cleanup, and no-credentials backoff files use that profile's names. Profiles sharing one home keep independent data and backoff deadlines, even if they use the same login.

The old shared `usage.json`, `usage.lock`, and `usage-credentials.lock` files are ignored and left untouched. They are not migrated because the originating profile cannot be established reliably. Each profile starts with a cold cache and obtains its own data on the next eligible API lookup; legacy shared backoff deadlines are not carried over. The legacy empty-lock format is still supported within a profile's new lock file.

Usage-cache identity prefers a truncated SHA-256 fingerprint of the refresh token and falls back to the access token when no refresh token is available. Access-token rotation preserves the cache when the refresh token is unchanged. Legacy caches carrying the current access-token hash remain readable; the next successful fetch stores the preferred fingerprint. Mismatched account fingerprints are rejected even for stale-cache fallback during API backoff.

Settings saves are atomic and preserve symlinked `settings.json` files by writing through the resolved target. Top-level keys the schema no longer defines, such as the removed `flexMode` and `compactThreshold`, are dropped when settings are parsed, so they load without an error and disappear on the next save. Invalid or unreadable settings are never overwritten during load; `loadSettings()` returns in-memory defaults, records `getConfigLoadError()`, and renderer paths surface that state with an invalid-config warning badge. The TUI captures that load error, keeps a visible warning active, and guards both save paths with an overwrite confirmation until a valid configuration is saved.

A load that migrates an older config writes the result back only after it validates and after the original is copied to `<settings path>.v<N>.bak` beside the configured path (not the symlink target), recreated with the original's mode. A failed backup is not a load error: `loadSettings()` returns the migrated settings without writing them, minus any update message (counting one down rewrites the file), and `getConfigLoadNotice()` reports it for the TUI banner, with no status line badge or stderr output. Every load tries the backup again, and `saveInstallationMetadata()` skips its write. `saveSettings()` reads the file again before replacing it: if it still needs migrating, it backs up the bytes it holds now, under their own version, and throws without writing if that fails; if another run has migrated it in the meantime, that run's backup is left as it is. `needsMigration()` reads a version-less config as v1 only when it has none of the keys `SettingsSchema` gained over `SettingsSchema_v1`; otherwise known legacy widget hide flags are normalized in memory before validation as the current version, without changing widget IDs or rewriting the file on load. Import validation shares that check and takes merge keys from the file's own keys, before migration.

The atomic temporary file uses the replaced target's permission bits, or `0666` for a new file, subject to umask. Claude settings backups are recreated with the source mode so an older, more permissive backup does not retain its permissions. Installation reads and parses existing Claude settings before backing them up or modifying them; a read or parse failure stops installation.

Configuration exports snapshot the live TUI settings and add an `exportedBy` package version. Imports reject newer schema versions before current-schema parsing, migrate supported older formats, and retain the source payload's present-key set so merge mode changes only explicitly supplied settings. `applyImport()` filters machine-local installation, schema-version, and update-message metadata; replace mode restores the current installation metadata, while merge mode preserves every omitted value.

`ImportPreviewDialog` requires confirmation with Cancel selected by default before applying an import, and escapes preview paths, values, and commands as visible `\uXXXX` text. Legacy `custom-command` entries in imported configs are dropped by the removed-widget cleanup.

Usage-fetch tests spawn subprocess probes. Keep those probes sandboxed by setting `HOME`, `USERPROFILE`, `CLAUDE_CONFIG_DIR`, and proxy variables explicitly so tests cannot read or write a developer's live ccstatusline usage cache.

Usage-lock deadlines more than 24 hours ahead are treated as poisoned and ignored, so mocked clocks, system clock jumps, or old test artifacts cannot suppress usage fetching indefinitely. Valid deadlines up to 24 hours ahead, including API `Retry-After` backoffs, remain active. Likewise, a usage cache file modified more than its 180-second lifetime in the future counts as stale rather than fresh.

After a complete successful usage fetch, the process clears the lock only if its contents still match the in-flight record it wrote, preserving a concurrent render's newer rate-limit backoff.

Stale-cache fallback removes each expired window's usage and reset fields while retaining other usable fields. Partial fallback data can carry an error for missing required fields without suppressing widgets whose data remains valid. `getUsageFetchedAtMs()` preserves the original fetch time (disk-cache mtime for cached answers), rather than treating a stale read as a new observation.

An expired usage cache is served immediately and refreshed by a detached process that re-enters this executable with `--internal-refresh-usage`; the render never blocks on the API call, and the next repaint reads the refreshed cache. The detached spawn is skipped when the in-flight lock is held, and at most once per 30 seconds from one process. Probes and embedders that must stay synchronous set `CCSTATUSLINE_DISABLE_USAGE_BACKGROUND_REFRESH=1`; the usage-fetch test harness sets it for every probe. A cache whose mtime is further in the future than the 180-second freshness window is treated as untrusted and never served through this fast path.

## Widget Data Sources

- **Transcript-backed widgets** stream the active JSONL transcript once per render through `getTranscriptAnalysis()`, collecting token, speed, compaction, and thinking-effort data in one pass without materializing the whole file. Referenced subagent transcripts are streamed separately only when speed metrics include subagents. Cumulative token totals deduplicate nonempty `message.id` values across the transcript, retaining the first counted input/cache snapshot and the maximum output count; records without IDs count independently. Speed collectors also deduplicate response IDs per transcript, use the latest input count and maximum output count, and keep separate active intervals for interleaved records so idle gaps do not become processing time. The main scan and subagent token collection run in order, so the subagent pass reuses the cached agent ids instead of rescanning the main transcript.
- **Block cache / reset timer fallback** caches a detected five-hour block until it expires. When a full scan finds no active block, that empty result is cached for one minute so subsequent repaints do not repeatedly walk and read the entire transcript history. Reset Timer falls back to this block cache when the usage API has no `sessionResetAt`. The transcript scan preserves literal path characters, excludes sidechain and API-error rows, and extends its lookback when a gap may be filled by older transcripts.
- **Git widgets** (status and origin owner/repo) cache command results in memory and under `~/.cache/ccstatusline/git-cache`, with one persistent file per repository/working-directory pair. Prefetch warms `rev-parse --is-inside-work-tree`, `status --porcelain -z`, and `remote get-url -- origin` in parallel before rendering. A conservative filesystem check skips Git when the directory is definitely outside a repository, while explicit Git environment overrides still allow invocation. Cache misses invoke Git with a five-second timeout; failures, including timeouts, are cached as `null`. Cache TTL starts at command completion so slow calls still receive the full reuse interval. Persistent writes use one stable `.tmp` path per cache file and attempt best-effort cleanup on failure, bounding orphaned files when Windows virus scanners or sync clients temporarily hold a handle.
- **Usage widgets** (session/weekly/monthly usage, reset timer) merge Claude Code's stdin `rate_limits` with the shared usage cache. Claude OAuth and opencode sources are both supported; session and weekly fields prefer flat API buckets and fall back to `limits[]`, while monthly comes from the opencode source. The usage cache is replaced atomically and an expired cache is served immediately while a detached `--internal-refresh-usage` process refreshes it.
- **Core Types**: Configuration interfaces, widget definitions, and render contexts
- **Widget System**: All available widgets and their customization options
- **Utility Functions**: Helper functions for rendering, configuration, and terminal handling
- **Status Line Rendering**: Core rendering engine and formatting options

### Generating Documentation

To generate the API documentation locally:

```bash
# Generate documentation
bun run docs

# Clean generated documentation
bun run docs:clean
```

The documentation will be generated in the `typedoc/` directory and can be viewed by opening `typedoc/index.html` in your web browser.

### Documentation Structure

- **Types**: Core TypeScript interfaces and type definitions
- **Widgets**: Individual widget implementations and their APIs
- **Utils**: Utility functions for configuration, rendering, and terminal operations
- **Main Module**: Primary entry point and orchestration functions

## Project Structure

```text
ccstatusline/
├── src/
│   ├── ccstatusline.ts         # Main entry point
│   ├── tui/                    # React/Ink configuration UI (lazy loaded)
│   │   ├── App.tsx             # Root TUI component
│   │   ├── index.tsx           # TUI entry point
│   │   ├── editors/            # Widget editor components (Ink/React)
│   │   ├── widget-editors.tsx  # Widget type -> editor registry
│   │   └── components/         # UI components
│   │       ├── MainMenu.tsx
│   │       ├── LineSelector.tsx
│   │       ├── ItemsEditor.tsx
│   │       ├── ColorMenu.tsx
│   │       ├── PowerlineSetup.tsx
│   │       └── ...
│   ├── widgets/                # 18 retained status line widgets
│   │   ├── Model.ts
│   │   ├── GitStatus.ts
│   │   ├── TokensTotal.ts
│   │   ├── OutputSpeed.ts
│   │   ├── shared/             # Render-only shared helpers
│   │   └── ...
│   ├── utils/                  # Utility functions
│   │   ├── config.ts           # Settings management
│   │   ├── renderer.ts         # Core rendering logic
│   │   ├── transcript-cache.ts # Transcript analysis cache
│   │   ├── usage-fetch.ts      # Claude/opencode usage cache
│   │   └── ... 
│   └── types/                  # TypeScript type definitions (zod/mini schemas)
│       ├── Settings.ts
│       ├── StatusJSON.ts
│       ├── Widget.ts
│       └── ...
├── dist/                       # Built files (generated)
├── docs/                       # Hand-written repository docs
├── typedoc/                    # Generated API docs
├── package.json
├── tsconfig.json
└── README.md
```
