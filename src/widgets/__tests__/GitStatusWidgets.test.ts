import { execFileSync } from 'node:child_process';
import {
    beforeEach,
    describe,
    expect,
    it,
    vi
} from 'vitest';

import { renderWidgetEditor } from '../../tui/widget-editors';
import type { RenderContext } from '../../types/RenderContext';
import { DEFAULT_SETTINGS } from '../../types/Settings';
import type { WidgetItem } from '../../types/Widget';
import { mockExecutableResolution } from '../../utils/__tests__/executable-path-test-helpers';
import {
    gitCommandOf,
    isolateGitWorkingDirectory
} from '../../utils/__tests__/git-test-helpers';
import { clearGitCache } from '../../utils/git';
import { GitStatusWidget } from '../GitStatus';
import type { SymbolSlot } from '../shared/symbol-override';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const mockExecFileSync = execFileSync as unknown as { mockImplementation: (impl: (command: string, args: string[], options?: { cwd?: string }) => string) => void };

// Repositories keyed by working directory: what `git status --porcelain -z`
// prints there. '/repos/none' is not a git work tree.
const REPOS: Record<string, string> = {
    '/repos/dirty': 'M  app.ts\0 M lib.ts\0?? notes.md\0',
    '/repos/clean': '',
    '/repos/staged': 'A  new.ts\0',
    '/repos/unstaged': ' M lib.ts\0',
    '/repos/untracked': '?? notes.md\0',
    '/repos/conflict': 'UU f.txt\0',
    '/repos/empty': '?? readme.md\0'
};

beforeEach(() => {
    clearGitCache();
    mockExecFileSync.mockImplementation((_command, args, options) => {
        const status = REPOS[options?.cwd ?? ''];
        const command = gitCommandOf(args);
        if (status !== undefined && command === 'rev-parse --is-inside-work-tree') {
            return 'true\n';
        }
        if (status !== undefined && command === 'status --porcelain -z') {
            return status;
        }
        throw new Error('fatal: not a git repository');
    });
});

const live = (repo: string): RenderContext => ({ isPreview: false, gitCacheTtlSeconds: 0, data: { cwd: `/repos/${repo}` } });
const preview: RenderContext = { isPreview: true };

function render(widget: GitStatusWidget, context: RenderContext, item: Partial<WidgetItem> = {}): string | null {
    return widget.render({ id: 'w', type: 'git-status', ...item }, context, DEFAULT_SETTINGS);
}

mockExecutableResolution();
isolateGitWorkingDirectory();

describe('GitStatusWidget', () => {
    const widget = new GitStatusWidget();

    it('shows its sample in the preview', () => {
        expect(render(widget, preview)).toBe('+*');
    });

    it.each([
        ['dirty', '+*?'],
        ['clean', null],
        ['staged', '+'],
        ['unstaged', '*'],
        ['untracked', '?'],
        ['conflict', '!+*'],
        ['empty', '?']
    ])('reads the %s repository', (repo, expected) => {
        expect(render(widget, live(repo))).toBe(expected);
    });

    it('shows (无 Git) outside a work tree, or nothing when that state is hidden', () => {
        expect(render(widget, live('none'))).toBe('(无 Git)');
        expect(render(widget, live('none'), { metadata: { hide: 'no-git' } })).toBeNull();
    });

    it('declares its name, color, editor label, hide state and keys', () => {
        expect(widget.getDefaultColor()).toBe('yellow');
        expect(widget.getDisplayName()).toBe('Git 状态');
        expect(widget.getEditorDisplay({ id: 'w', type: 'git-status', metadata: { hide: 'no-git' } })).toEqual({ displayText: 'Git 状态' });
        expect(widget.getHideableStates()).toEqual([{ key: 'no-git', label: '不在 Git 仓库时' }]);
        expect(widget.getCustomKeybinds()).toEqual([{ key: 'g', label: '(g)字符', action: 'edit-symbol-override' }]);
        expect(widget.supportsRawValue()).toBe(false);
        expect(widget.supportsColors({ id: 'w', type: 'git-status' })).toBe(true);
    });

    it('shows the overrides in order: conflicts, staged, unstaged, untracked', () => {
        const overrides = { symbolConflicts: 'C', symbolStaged: 'S', symbolUnstaged: 'U', symbolUntracked: 'T' };
        expect(render(widget, live('conflict'), { metadata: overrides })).toBe('CSU');
        expect(render(widget, live('dirty'), { metadata: overrides })).toBe('SUT');
        expect(render(widget, preview, { metadata: overrides })).toBe('SU');
        expect(render(widget, live('dirty'), { metadata: { symbolUnstaged: '' } })).toBe('+?');
    });

    it('edits one glyph per indicator through the TUI editor', () => {
        const element = renderWidgetEditor('git-status', {
            widget: { id: 'w', type: 'git-status' },
            onComplete: vi.fn(),
            onCancel: vi.fn()
        });
        const slots = (element?.props as { slots: SymbolSlot[] }).slots;
        expect(slots.map(slot => [slot.id, slot.defaultSymbol])).toEqual([
            ['symbolConflicts', '!'],
            ['symbolStaged', '+'],
            ['symbolUnstaged', '*'],
            ['symbolUntracked', '?']
        ]);
    });
});
