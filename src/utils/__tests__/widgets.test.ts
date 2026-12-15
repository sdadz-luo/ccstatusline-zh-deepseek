import {
    describe,
    expect,
    it
} from 'vitest';

import {
    DEFAULT_SETTINGS,
    type Settings
} from '../../types/Settings';
import type { WidgetItem } from '../../types/Widget';
import { getHideKeybind } from '../../widgets/shared/hideable';
import { getLabelKeybind } from '../../widgets/shared/raw-or-labeled';
import {
    dropRemovedWidgetTypes,
    filterWidgetCatalog,
    getAllWidgetTypes,
    getMatchSegments,
    getWidget,
    getWidgetCatalog,
    getWidgetCatalogCategories,
    isKnownWidgetType,
    type WidgetCatalogEntry
} from '../widgets';

describe('widget catalog', () => {
    const baseSettings: Settings = {
        ...DEFAULT_SETTINGS,
        powerline: { ...DEFAULT_SETTINGS.powerline }
    };

    it('builds catalog entries with categories from the retained widget definitions', () => {
        const catalog = getWidgetCatalog(baseSettings);

        const expected = [
            ['model', '模型', '核心'],
            ['thinking-effort', '思考力度', '核心'],
            ['git-status', 'Git 状态', 'Git'],
            ['git-origin-owner-repo', 'Git Origin 所有者/仓库', 'Git'],
            ['tokens-input', '输入 Token', 'Token'],
            ['cache-hit-rate', '缓存命中率', '缓存'],
            ['output-speed', '输出速度', 'Token 速度'],
            ['session-cost', '会话费用', '会话'],
            ['skills', '技能', '会话'],
            ['compaction-counter', '压缩计数', '上下文'],
            ['context-bar', '上下文进度条', '上下文'],
            ['session-usage', '时段用量', '用量'],
            ['weekly-usage', '周用量', '用量'],
            ['monthly-usage', '月用量', '用量'],
            ['reset-timer', '时段重置计时', '用量'],
            ['separator', '分隔符', '布局']
        ] as const;
        for (const [type, displayName, category] of expected) {
            const entry = catalog.find(candidate => candidate.type === type);
            expect(entry?.displayName).toBe(displayName);
            expect(entry?.category).toBe(category);
        }

        const types = new Set(catalog.map(entry => entry.type));
        expect(types.has('git-branch')).toBe(false);
        expect(types.has('custom-command')).toBe(false);
        expect(types.has('total-speed')).toBe(false);
    });

    it('hides manual separator when default separator is configured', () => {
        const catalog = getWidgetCatalog({
            ...baseSettings,
            defaultSeparator: '|'
        });

        const types = new Set(catalog.map(entry => entry.type));
        expect(types.has('separator')).toBe(false);
        expect(types.has('flex-separator')).toBe(true);
    });

    it('hides manual separator but keeps flex separator in powerline mode', () => {
        const catalog = getWidgetCatalog({
            ...baseSettings,
            powerline: {
                ...baseSettings.powerline,
                enabled: true
            }
        });

        const types = new Set(catalog.map(entry => entry.type));
        expect(types.has('separator')).toBe(false);
        expect(types.has('flex-separator')).toBe(true);
    });

    it('returns unique categories in discovery order', () => {
        const categories = getWidgetCatalogCategories(getWidgetCatalog(baseSettings));

        expect(categories).toEqual(['核心', 'Git', 'Token', '缓存', 'Token 速度', '会话', '用量', '上下文', '布局']);
    });

    it('returns runtime widget instances for non-layout widget types', () => {
        const runtimeTypes = getAllWidgetTypes(baseSettings).filter(
            type => type !== 'separator' && type !== 'flex-separator'
        );

        for (const type of runtimeTypes) {
            const widget = getWidget(type);
            expect(widget).not.toBeNull();
            expect(widget?.getDisplayName().length).toBeGreaterThan(0);
        }
    });

    it('returns unique widget identifiers', () => {
        const types = getAllWidgetTypes(baseSettings);

        expect(new Set(types).size).toBe(types.length);
    });

    it('recognizes known widget and layout types', () => {
        expect(isKnownWidgetType('model')).toBe(true);
        expect(isKnownWidgetType('separator')).toBe(true);
        expect(isKnownWidgetType('flex-separator')).toBe(true);
        expect(isKnownWidgetType('unknown-widget-type')).toBe(false);
    });
});

describe('legacy widget type aliases', () => {
    it('does not resolve removed legacy widget types to a widget', () => {
        expect(getWidget('git-review')).toBeNull();
        expect(getWidget('git-pr')).toBeNull();
        expect(isKnownWidgetType('git-pr')).toBe(false);
    });

    it('does not list removed legacy types in the catalog', () => {
        const catalog = getWidgetCatalog({
            ...DEFAULT_SETTINGS,
            powerline: { ...DEFAULT_SETTINGS.powerline }
        });
        const types = new Set(catalog.map(entry => entry.type));
        expect(types.has('git-review')).toBe(false);
        expect(types.has('git-pr')).toBe(false);
    });
});

describe('shared keybind reservation', () => {
    // Widgets vary their keybinds by display mode, so an item-free call sees
    // only one branch. These cover the metadata the usage and timer widgets
    // branch on, so a bind offered in just one mode still gets caught.
    const KEYBIND_MODE_PROBES: (Record<string, string> | undefined)[] = [
        undefined,
        {},
        { absolute: 'true' },
        { display: 'progress' },
        { display: 'progress-short' },
        { display: 'slider' },
        { display: 'slider-only' },
        { hours: 'true' },
        { absolute: 'true', hours: 'true' }
    ];

    it('widgets declaring hideable states leave the shared hide key free in every mode', () => {
        const reservedKey = getHideKeybind().key;
        const settings: Settings = {
            ...DEFAULT_SETTINGS,
            powerline: { ...DEFAULT_SETTINGS.powerline }
        };
        const runtimeTypes = getAllWidgetTypes(settings).filter(
            type => type !== 'separator' && type !== 'flex-separator'
        );

        for (const type of runtimeTypes) {
            const widget = getWidget(type);
            if ((widget?.getHideableStates?.().length ?? 0) === 0) {
                continue;
            }

            for (const metadata of KEYBIND_MODE_PROBES) {
                // The items editor appends the shared hide keybind last and
                // keybind matching takes the first hit, so a widget-level
                // binding would shadow the hide editor
                const item = metadata === undefined ? undefined : { id: '1', type, metadata };
                const keys = (widget?.getCustomKeybinds?.(item) ?? []).map(keybind => keybind.key);
                expect(`${type}/${JSON.stringify(metadata)} binds ${keys.includes(reservedKey) ? reservedKey : 'nothing reserved'}`)
                    .toBe(`${type}/${JSON.stringify(metadata)} binds nothing reserved`);
            }
        }
    });

    it('widgets declaring a label prefix leave the shared label key free in every mode', () => {
        const reservedKey = getLabelKeybind().key;
        const settings: Settings = {
            ...DEFAULT_SETTINGS,
            powerline: { ...DEFAULT_SETTINGS.powerline }
        };
        const runtimeTypes = getAllWidgetTypes(settings).filter(
            type => type !== 'separator' && type !== 'flex-separator'
        );

        for (const type of runtimeTypes) {
            const widget = getWidget(type);
            if (!widget?.getLabelPrefix) {
                continue;
            }

            for (const metadata of KEYBIND_MODE_PROBES) {
                const item = metadata === undefined ? undefined : { id: '1', type, metadata };
                const keys = (widget.getCustomKeybinds?.(item) ?? []).map(keybind => keybind.key);
                expect(`${type}/${JSON.stringify(metadata)} binds ${keys.includes(reservedKey) ? reservedKey : 'nothing reserved'}`)
                    .toBe(`${type}/${JSON.stringify(metadata)} binds nothing reserved`);
            }
        }
    });
});

describe('widget catalog filtering', () => {
    const catalog = getWidgetCatalog({
        ...DEFAULT_SETTINGS,
        powerline: { ...DEFAULT_SETTINGS.powerline }
    });

    it('matches display name with case-insensitive partial search', () => {
        const results = filterWidgetCatalog(catalog, '全部', 'gIt 状');
        expect(results[0]?.type).toBe('git-status');
    });

    it('matches type string search such as git-origin-owner-repo', () => {
        const results = filterWidgetCatalog(catalog, '全部', 'git-origin-owner-repo');
        expect(results[0]?.type).toBe('git-origin-owner-repo');
    });

    it('matches description search', () => {
        const results = filterWidgetCatalog(catalog, '全部', '5 小时');
        expect(results.some(entry => entry.type === 'session-usage')).toBe(true);
    });

    it('applies category and query filters together', () => {
        const results = filterWidgetCatalog(catalog, 'Git', 'context');
        expect(results).toHaveLength(0);
    });

    it('prioritizes word-initial fuzzy matches over incidental subsequence matches', () => {
        const fuzzyCatalog: WidgetCatalogEntry[] = [
            { type: 'tokens-cached', displayName: 'Tokens Cached', description: '', category: 'Token', searchText: 'tokens cached tokens-cached' },
            { type: 'tokens-input', displayName: 'Tokens Input', description: '', category: 'Token', searchText: 'tokens input tokens-input' },
            { type: 'tokens-output', displayName: 'Tokens Output', description: '', category: 'Token', searchText: 'tokens output tokens-output' }
        ];
        expect(filterWidgetCatalog(fuzzyCatalog, '全部', 'tc')[0]?.type).toBe('tokens-cached');
        expect(filterWidgetCatalog(fuzzyCatalog, '全部', 'ti')[0]?.type).toBe('tokens-input');
        expect(filterWidgetCatalog(fuzzyCatalog, '全部', 'to')[0]?.type).toBe('tokens-output');
    });

    it('ranks exact substring matches above fuzzy matches', () => {
        const rankingCatalog: WidgetCatalogEntry[] = [
            {
                type: 'exact-match',
                displayName: 'Git Branch',
                description: 'Exact substring match',
                category: '核心',
                searchText: 'git branch exact substring match exact-match'
            },
            {
                type: 'fuzzy-match',
                displayName: 'Global Input Timer',
                description: 'Fuzzy-only match',
                category: '核心',
                searchText: 'global input timer fuzzy-only match fuzzy-match'
            }
        ];

        const results = filterWidgetCatalog(rankingCatalog, '全部', 'git');
        expect(results.map(entry => entry.type)).toEqual(['exact-match', 'fuzzy-match']);
    });

    it('returns no results when query chars cannot form a subsequence in any entry', () => {
        const results = filterWidgetCatalog(catalog, '全部', 'zzzz');
        expect(results).toHaveLength(0);
    });

    it('prioritizes name match before type and description matches', () => {
        const rankingCatalog: WidgetCatalogEntry[] = [
            {
                type: 'alpha',
                displayName: 'Git Branch',
                description: 'Primary match',
                category: '核心',
                searchText: 'git branch primary match alpha'
            },
            {
                type: 'git-type-only',
                displayName: 'Branch',
                description: 'Type fallback match',
                category: '核心',
                searchText: 'branch type fallback match git-type-only'
            },
            {
                type: 'desc-only',
                displayName: 'Branch',
                description: 'Description contains git',
                category: '核心',
                searchText: 'branch description contains git desc-only'
            }
        ];

        const results = filterWidgetCatalog(rankingCatalog, '全部', 'git');
        expect(results.map(entry => entry.type)).toEqual(['alpha', 'git-type-only', 'desc-only']);
    });
});

describe('getMatchSegments', () => {
    it('returns single unmatched segment when query is empty', () => {
        expect(getMatchSegments('Git Branch', '')).toEqual([{ text: 'Git Branch', matched: false }]);
    });

    it('highlights exact substring match', () => {
        const segments = getMatchSegments('Git Branch', 'git');
        expect(segments).toEqual([
            { text: 'Git', matched: true },
            { text: ' Branch', matched: false }
        ]);
    });

    it('highlights exact substring in the middle', () => {
        const segments = getMatchSegments('Git Branch', 'it B');
        expect(segments).toEqual([
            { text: 'G', matched: false },
            { text: 'it B', matched: true },
            { text: 'ranch', matched: false }
        ]);
    });

    it('highlights fuzzy match positions when no substring match exists', () => {
        const segments = getMatchSegments('Git Branch', 'gb');
        const matched = segments.filter(s => s.matched).map(s => s.text).join('');
        expect(matched.toLowerCase()).toBe('gb');
    });

    it('prefers word-initial fuzzy positions over incidental interior-letter matches', () => {
        expect(getMatchSegments('Tokens Output', 'to')).toEqual([
            { text: 'T', matched: true },
            { text: 'okens ', matched: false },
            { text: 'O', matched: true },
            { text: 'utput', matched: false }
        ]);
    });

    it('returns unmatched segment when query chars cannot form a subsequence', () => {
        expect(getMatchSegments('Git Branch', 'zzz')).toEqual([{ text: 'Git Branch', matched: false }]);
    });

    it('is case-insensitive but preserves original casing in output', () => {
        const segments = getMatchSegments('Git Branch', 'GIT');
        expect(segments[0]).toEqual({ text: 'Git', matched: true });
    });
});

describe('label prefix', () => {
    const LABEL_MODE_PROBES: Record<string, string>[] = [
        {},
        { absolute: 'true' },
        { display: 'progress' },
        { display: 'progress-short' },
        { display: 'slider' },
        { display: 'slider-only' },
        { format: 'label-check' },
        { format: 'label-mark' },
        { inverse: 'true' }
    ];

    it('widgets render the label their prefix declares in every mode', () => {
        const settings: Settings = {
            ...DEFAULT_SETTINGS,
            powerline: { ...DEFAULT_SETTINGS.powerline }
        };

        for (const type of getAllWidgetTypes(settings)) {
            const widget = getWidget(type);
            if (!widget?.getLabelPrefix) {
                continue;
            }

            for (const metadata of LABEL_MODE_PROBES) {
                const item = { id: '1', type, metadata };
                const label = widget.getLabelPrefix(item);
                if (label === undefined) {
                    continue;
                }
                const rendered = widget.render(item, { isPreview: true }, settings) ?? '';
                expect(`${type}/${JSON.stringify(metadata)}: ${rendered.includes(label) ? 'has' : 'lacks'} "${label}"`)
                    .toBe(`${type}/${JSON.stringify(metadata)}: has "${label}"`);
            }
        }
    });
});

describe('removed widget cleanup', () => {
    const makeItem = (id: string, type: string): WidgetItem => ({ id, type });

    it('collapses the separators left facing each other by a removed widget', () => {
        const line = [
            makeItem('output-speed', 'output-speed'),
            makeItem('sep-1', 'separator'),
            makeItem('input-speed', 'input-speed'),
            makeItem('sep-2', 'separator'),
            makeItem('ttft', 'ttft'),
            makeItem('sep-3', 'separator'),
            makeItem('skills', 'skills')
        ];

        expect(dropRemovedWidgetTypes([line])[0]?.map(item => item.id))
            .toEqual(['output-speed', 'sep-1', 'skills']);
    });

    it('keeps separators that were already adjacent before the removal', () => {
        const line = [
            makeItem('git-status', 'git-status'),
            makeItem('sep-1', 'separator'),
            makeItem('sep-2', 'separator'),
            makeItem('output-speed', 'output-speed')
        ];

        expect(dropRemovedWidgetTypes([line])[0]?.map(item => item.id))
            .toEqual(['git-status', 'sep-1', 'sep-2', 'output-speed']);
    });

    it('drops a separator exposed at the start of the line by a removal', () => {
        const line = [
            makeItem('ttft', 'ttft'),
            makeItem('sep-1', 'separator'),
            makeItem('model', 'model')
        ];

        expect(dropRemovedWidgetTypes([line])[0]?.map(item => item.id))
            .toEqual(['model']);
    });

    it.each([
        ['before', ['output-speed', 'separator', 'ttft', 'skills']],
        ['after', ['output-speed', 'input-speed', 'separator', 'skills']]
    ])('keeps one boundary when the removed widget has a separator only %s it', (_side, types) => {
        const line = types.map((type, index) => makeItem(String(index), type));

        expect(dropRemovedWidgetTypes([line])[0]?.map(item => item.type))
            .toEqual(['output-speed', 'separator', 'skills']);
    });
});
