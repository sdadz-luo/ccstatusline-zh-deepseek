import type { Settings } from '../types/Settings';
import type {
    Widget,
    WidgetItem,
    WidgetItemType
} from '../types/Widget';

import {
    filterFuzzySearchRecords,
    type FuzzySearchRecord
} from './fuzzy';
import {
    LAYOUT_WIDGET_MANIFEST,
    WIDGET_MANIFEST
} from './widget-manifest';

export { getMatchSegments } from './fuzzy';

// Create widget registry
const widgetRegistry = new Map<WidgetItemType, Widget>(
    WIDGET_MANIFEST.map((entry): [WidgetItemType, Widget] => [entry.type, entry.create()])
);
const layoutWidgetTypes = new Set<WidgetItemType>(LAYOUT_WIDGET_MANIFEST.map(entry => entry.type));

// 已下线组件：本 fork 只保留当前配置使用的组件；旧配置里的残留条目在加载时剔除，
// 避免 TUI 显示无法编辑的死项。
export const REMOVED_WIDGET_TYPES: ReadonlySet<WidgetItemType> = new Set([
    'output-style',
    'git-branch',
    'git-changes',
    'git-insertions',
    'git-deletions',
    'git-staged-files',
    'git-unstaged-files',
    'git-untracked-files',
    'git-clean-status',
    'git-root-dir',
    'git-review',
    'git-pr',
    'git-ci-status',
    'git-worktree',
    'git-staged',
    'git-unstaged',
    'git-untracked',
    'git-ahead-behind',
    'git-conflicts',
    'git-sha',
    'git-origin-owner',
    'git-origin-repo',
    'git-upstream-owner',
    'git-upstream-repo',
    'git-upstream-owner-repo',
    'git-is-fork',
    'jj-bookmarks',
    'jj-workspace',
    'jj-root-dir',
    'jj-changes',
    'jj-insertions',
    'jj-deletions',
    'jj-description',
    'jj-revision',
    'current-working-dir',
    'cache-read',
    'cache-write',
    'total-speed',
    'context-length',
    'context-window',
    'context-percentage',
    'context-percentage-usable',
    'session-clock',
    'session-cost-rate',
    'block-timer',
    'terminal-width',
    'version',
    'custom-text',
    'custom-symbol',
    'custom-command',
    'link',
    'claude-session-id',
    'claude-account-email',
    'claude-status',
    'sandbox-status',
    'session-name',
    'free-memory',
    'block-forecast',
    'block-limit-timer',
    'weekly-limit-timer',
    'extra-usage-utilization',
    'extra-usage-remaining',
    'extra-usage-used',
    'extra-usage-limit',
    'extra-usage-daily-budget',
    'extra-usage-today',
    'weekly-sonnet-usage',
    'weekly-opus-usage',
    'fable-weekly-usage',
    'fable-weekly-limit-timer',
    'spend-limit-usage',
    'spend-limit-amount',
    'weekly-reset-timer',
    'vim-mode',
    'voice-status',
    'fast-mode',
    'remote-control-status',
    'worktree-mode',
    'worktree-name',
    'worktree-branch',
    'worktree-original-branch',
    'cache-timer',
    'cache-misses',
    'last-cache-miss',
    'cache-miss-tokens',
    'cache-if-cold',
    'input-speed',
    'ttft'
]);

export function dropRemovedWidgetTypes(lines: WidgetItem[][]): WidgetItem[][] {
    return lines.map((line) => {
        const kept: WidgetItem[] = [];
        let removedBefore = false;

        for (const item of line) {
            if (REMOVED_WIDGET_TYPES.has(item.type)) {
                removedBefore = true;
                continue;
            }

            // 删除组件后它两侧的分隔符会贴在一起，渲染成一段没有内容的空档，
            // 因此合并成一个；原本就相邻的分隔符不经过删除路径，保持原样。
            if (removedBefore
                && item.type === 'separator'
                && (kept.length === 0 || kept[kept.length - 1]?.type === 'separator')) {
                continue;
            }

            removedBefore = false;
            kept.push(item);
        }

        return kept;
    });
}

export function getWidget(type: WidgetItemType): Widget | null {
    return widgetRegistry.get(type) ?? null;
}

/**
 * True when the item's rendered output carries its own ANSI foreground codes
 * (e.g. custom-command with preserve colors, Claude Status with history), so
 * the renderer must not layer theme/item foreground colors on top of it unless
 * a global foreground override is active.
 */
export function widgetPreservesColors(item: WidgetItem): boolean {
    return getWidget(item.type)?.preservesRenderedColors?.(item) ?? false;
}

/**
 * True when the item's rendered output colors some runs of its text itself
 * (e.g. Thinking Effort's level colors), so the renderer colors the rest around
 * them instead of over them.
 */
export function widgetColorsOnlyItsRuns(item: WidgetItem): boolean {
    return getWidget(item.type)?.colorsOnlyItsRuns?.(item) ?? false;
}

export function getAllWidgetTypes(settings: Settings): WidgetItemType[] {
    const allTypes = WIDGET_MANIFEST.map(entry => entry.type);

    // Add separator types based on settings
    if (!settings.powerline.enabled && !settings.defaultSeparator) {
        allTypes.push('separator');
    }
    allTypes.push('flex-separator');

    return allTypes;
}

export interface WidgetCatalogEntry {
    type: WidgetItemType;
    displayName: string;
    description: string;
    category: string;
    searchText: string;
}

const layoutCatalogEntries = new Map<WidgetItemType, WidgetCatalogEntry>(
    LAYOUT_WIDGET_MANIFEST.map((entry): [WidgetItemType, WidgetCatalogEntry] => [
        entry.type,
        {
            type: entry.type,
            displayName: entry.displayName,
            description: entry.description,
            category: entry.category,
            searchText: `${entry.displayName} ${entry.description} ${entry.type}`.toLowerCase()
        }
    ])
);

function getLayoutCatalogEntry(type: WidgetItemType): WidgetCatalogEntry | null {
    return layoutCatalogEntries.get(type) ?? null;
}

export function getWidgetCatalog(settings: Settings): WidgetCatalogEntry[] {
    return getAllWidgetTypes(settings).map((type) => {
        const layoutEntry = getLayoutCatalogEntry(type);
        if (layoutEntry) {
            return layoutEntry;
        }

        const widget = getWidget(type);
        const displayName = widget?.getDisplayName() ?? type;
        const description = widget?.getDescription() ?? `Unknown widget: ${type}`;
        const category = widget?.getCategory() ?? 'Other';

        return {
            type,
            displayName,
            description,
            category,
            searchText: `${displayName} ${description} ${type}`.toLowerCase()
        };
    });
}

export function getWidgetCatalogCategories(catalog: WidgetCatalogEntry[]): string[] {
    const categories = new Set<string>();

    for (const entry of catalog) {
        categories.add(entry.category);
    }

    return Array.from(categories);
}

export function filterWidgetCatalog(catalog: WidgetCatalogEntry[], category: string, query: string): WidgetCatalogEntry[] {
    const categoryFiltered = category === '全部'
        ? [...catalog]
        : catalog.filter(entry => entry.category === category);

    const records: FuzzySearchRecord<WidgetCatalogEntry>[] = categoryFiltered.map(entry => ({
        item: entry,
        name: entry.displayName,
        type: entry.type,
        description: entry.description,
        searchText: entry.searchText,
        sortText: entry.displayName,
        secondarySortText: entry.type
    }));

    return filterFuzzySearchRecords(records, query);
}

export function isKnownWidgetType(type: string): boolean {
    return widgetRegistry.has(type)
        || layoutWidgetTypes.has(type);
}
