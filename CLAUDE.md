# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ccstatusline is a customizable status line formatter for Claude Code CLI that displays model info, git branch, token usage, and other metrics. It functions as both:
1. A piped command processor for Claude Code status lines
2. An interactive TUI configuration tool when run without input

## Development Commands

```bash
# Install dependencies
bun install

# Run in interactive TUI mode
bun run start

# Test with piped input (use [1m] suffix for 1M context models)
echo '{"model":{"id":"claude-sonnet-4-5-20250929[1m]"},"transcript_path":"test.jsonl"}' | bun run src/ccstatusline.ts

# Or use example payload
bun run example

# Build for npm distribution
bun run build   # Creates dist/ccstatusline.js with Node.js 14+ compatibility

# Run tests
bun test

# Run tests in watch mode
bun test --watch

# Lint and type check
bun run lint      # Runs TypeScript type checking and ESLint without modifying files

# Apply ESLint auto-fixes intentionally
bun run lint:fix
```

## Architecture

The project has dual runtime compatibility - works with both Bun and Node.js:

### Core Structure
- **src/ccstatusline.ts**: Main entry point that detects piped vs interactive mode
  - Piped mode: Parses JSON from stdin and renders formatted status line
  - Interactive mode: Launches React/Ink TUI for configuration

### TUI Components (src/tui/)
- **index.tsx**: Main TUI entry point that handles React/Ink initialization
- **App.tsx**: Root component managing navigation and state
- **components/**: Modular UI components for different configuration screens
  - MainMenu, LineSelector, ItemsEditor, ColorMenu, GlobalOverridesMenu
  - PowerlineSetup, TerminalOptionsMenu, StatusLinePreview

### Utilities (src/utils/)
- **config.ts**: Settings management
  - Loads from `~/.config/ccstatusline/settings.json`
  - Handles migration from old settings format
  - Default configuration if no settings exist
- **renderer.ts**: Core rendering logic for status lines
  - Handles terminal width detection and truncation
  - Applies colors, padding, and separators
  - Manages flex separator expansion
- **powerline.ts**: Powerline font detection and installation
- **claude-settings.ts**: Integration with Claude Code settings.json
  - Respects `CLAUDE_CONFIG_DIR` environment variable with fallback to `~/.claude`
  - Provides installation command constants (NPM, BUNX, self-managed)
  - Detects installation status and manages settings.json updates
  - Validates config directory paths with proper error handling
- **colors.ts**: Color definitions and ANSI code mapping
- **model-context.ts**: Model-to-context-window mapping
  - Maps model IDs to their context window sizes based on [1m] suffix
  - Sonnet 4.5 WITH [1m] suffix: 1M tokens (800k usable at 80%) - requires long context beta access
  - Sonnet 4.5 WITHOUT [1m] suffix: 200k tokens (160k usable at 80%)
  - Legacy models: 200k tokens (160k usable at 80%)

### Fork-specific modules (this repository)
Additions over upstream powering the DeepSeek / opencode adaptations:
- **deepseek-pricing.ts**: DeepSeek peak/off-peak rates plus Beijing-time window check (`isDeepSeekPeakHour`); rates overridable via `deepseek-pricing.json` next to settings.json without rebuilding
- **jsonl-metrics.ts**: transcript token aggregation — dedupes rows by `message.id` (proxies split one call into multiple usage rows), buckets tokens into peak/off-peak by row timestamp, sums subagent transcripts, computes TTFT-aware speed metrics; also collects agent ids during the main scan so subagent totals skip a second full pass
- **transcript-cache.ts / subagent-paths.ts**: on-disk transcript analysis cache keyed by the absolute transcript path (20-hex SHA-256) and validated by size/mtime, the referenced subagent files' size/mtime, and the option flags that produced it; failed scans are never cached (last good analysis is served as fallback) and entries are stamped with the pre-scan snapshot so an append during the scan cannot be cached incorrectly; subagent path resolution shared with jsonl-metrics
- **git.ts prefetch**: `prefetchGitCommands` warms the `rev-parse` / `status` / `remote get-url` caches in parallel before rendering, keeping Windows git spawns (~65ms each) off the serial path
- **opencode-usage.ts**: opencode go usage endpoint (`/inference/go/v1/usage`) — credential resolution and rolling/weekly/monthly window mapping
- **usage-fetch.ts / usage-prefetch.ts**: usage source dispatch (Claude OAuth vs opencode) with per-source cache isolation; an expired cache is served immediately and refreshed by a detached process re-entering with `--internal-refresh-usage` (stale-while-revalidate), disabled in tests via `CCSTATUSLINE_DISABLE_USAGE_BACKGROUND_REFRESH=1`; cache files are replaced atomically (temp + rename)
- **speed-metrics.ts / speed-window.ts**: output-speed statistics (session average and rolling windows)
- **Zod Mini**: runtime schemas import `zod/mini` (functional `z.optional`/`z.nullable`/`z._default`/`z.catch`/`z.pipe` API) to keep validation out of the classic 683 KB Zod bundle
- Trimmed widget set: only 18 widgets used by the local profile are kept (`model`, `thinking-effort`, tokens-input/output/cached/total, `cache-hit-rate`, `context-bar`, `session-cost`, `compaction-counter`, `git-origin-owner-repo`, `git-status`, `output-speed`, `skills`, `session-usage`, `weekly-usage`, `monthly-usage`, `reset-timer`) plus layout `separator`/`flex-separator`. The other 85 upstream widgets and their data paths/tests are removed; all removed type ids (including InputSpeed/TTFT and legacy `git-pr`) are listed in `REMOVED_WIDGET_TYPES` and dropped on load with adjacent separators merged. Fork-added widgets kept: OutputSpeed, MonthlyUsage.
- SessionCost behaviour: time-of-use pricing (and the peak-hour red default color) activates only when the model id contains `deepseek` + `flash`; other models fall back to `cost.total_cost_usd` and stay green

### Widgets (src/widgets/)
Custom widgets implementing the Widget interface defined in src/types/Widget.ts:

**Widget Interface:**
All widgets must implement:
- `getDefaultColor(context?)`: Default color for the widget; the renderer passes the RenderContext (widgets may vary it by model), TUI/config callers omit it
- `getDescription()`: Description shown in TUI
- `getDisplayName()`: Display name shown in TUI
- `getEditorDisplay()`: How the widget appears in the editor
- `render()`: Core rendering logic that produces the widget output
- `supportsRawValue()`: Whether widget supports raw value mode
- `supportsColors()`: Whether widget supports color customization
- Optional: `getCustomKeybinds()`, `handleEditorAction()`. Editors live in `src/tui/editors/` and are mapped by widget type in `src/tui/widget-editors.tsx`, so Ink/React are only loaded by TUI mode, never by the status-line render path.

**Widget Registry Pattern:**
- Located in src/utils/widgets.ts
- Uses a Map-based registry (`widgetRegistry`) that maps widget type strings to widget instances
- `getWidget(type)`: Retrieves widget instance by type
- `getAllWidgetTypes()`: Returns all available widget types
- `isKnownWidgetType()`: Validates if a type is registered

**Available Widgets (18):**
- Model, ThinkingEffort - core metadata
- TokensInput, TokensOutput, TokensCached, TokensTotal, CacheHitRate - token and cache metrics
- OutputSpeed - decoding speed
- ContextBar - context usage bar
- SessionCost, CompactionCounter, Skills - session metrics
- GitStatus, GitOriginOwnerRepo - git status and origin remote
- SessionUsage, WeeklyUsage, MonthlyUsage, BlockResetTimer (reset-timer) - usage windows and reset timer

## Key Implementation Details

- **Cross-platform stdin reading**: Detects Bun vs Node.js environment and uses appropriate stdin API
- **Token metrics**: Parses Claude Code transcript files (JSONL format) to calculate token usage
- **Git integration**: Uses child_process.execSync for repo detection, porcelain status, and remote URLs (origin only)
- **Terminal width management**: Three modes for handling width (full, full-minus-40, full-until-compact)
- **Flex separators**: Special separator type that expands to fill available space
- **Powerline mode**: Optional Powerline-style rendering with arrow separators
- **Mergeable items**: Items can be merged together with or without padding

## Bun Usage Preferences

Default to using Bun instead of Node.js:
- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun install` instead of `npm install`
- Use `bun run <script>` instead of `npm run <script>`
- Use `bun build` with appropriate options for building
- Bun automatically loads .env, so don't use dotenv

## Important Notes

- **ink@6.2.0 patch**: The project uses a patch for ink@6.2.0 to fix backspace key handling on macOS
  - Issue: ink treats `\x7f` (backspace on macOS) as delete key instead of backspace
  - Fix: Patches `build/parse-keypress.js` to correctly map `\x7f` to backspace
  - Applied automatically during `bun install` via `patchedDependencies` in package.json
  - Patch file: `patches/ink@6.2.0.patch`
- **Build process**: Build pipeline via `bun run build`
  1. `scripts/clean-dist.ts`: removes the old `dist/` so stale hashed chunks cannot accumulate
  2. `bun build`: Bundles src/ccstatusline.ts into dist/ccstatusline.js targeting Node.js 14+ with the TUI in a lazy chunk
  3. `postbuild`: Runs scripts/replace-version.ts to replace `__PACKAGE_VERSION__` placeholder with actual version from package.json
- **ESLint configuration**: Uses flat config format (eslint.config.js) with TypeScript and React plugins
- **Dependencies**: All runtime dependencies are bundled using `--packages=external` for npm package
- **Type checking and linting**: Run checks via `bun run lint` and use `bun run lint:fix` only when you intentionally want ESLint auto-fixes. Never use `npx eslint`, `eslint`, `tsx`, `bun tsc`, or any other variation directly
- **Lint rules**: Never disable a lint rule via a comment, no matter how benign the lint warning or error may seem
- **Testing**: Uses Vitest (via Bun) with ~131 test files and ~2,400 test cases covering:
  - Model context detection and token calculation (src/utils/__tests__/model-context.test.ts)
  - JSONL transcript parsing (src/utils/__tests__/jsonl.test.ts)
  - Transcript analysis caching (src/utils/__tests__/transcript-cache.test.ts)
  - Widget rendering (src/widgets/__tests__/*.test.ts)
  - Run tests with `bun test` or `bun test --watch` for watch mode
  - Test configuration: vitest.config.ts
  - Manual testing also available via piped input and TUI interaction
