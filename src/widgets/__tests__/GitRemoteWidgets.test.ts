import { execFileSync } from 'node:child_process';
import {
    beforeEach,
    describe,
    expect,
    it,
    vi
} from 'vitest';

import type { RenderContext } from '../../types/RenderContext';
import { DEFAULT_SETTINGS } from '../../types/Settings';
import type { WidgetItem } from '../../types/Widget';
import { gitCommandOf } from '../../utils/__tests__/git-test-helpers';
import { clearGitCache } from '../../utils/git';
import { renderOsc8Link } from '../../utils/hyperlink';
import { GitOriginOwnerRepoWidget } from '../GitOriginOwnerRepo';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const widget = new GitOriginOwnerRepoWidget();
const mockExecFileSync = execFileSync as unknown as { mockImplementation: (impl: (command: string, args: string[], options?: { cwd?: string }) => string) => void };

// A fork (origin and upstream on different owners), a clone with only origin,
// and a repository with no remotes, keyed by working directory
const repos = { fork: '/repos/fork', clone: '/repos/clone', bare: '/repos/bare' };
const REMOTE_URLS: Record<string, Record<string, string>> = {
    [repos.fork]: { origin: 'https://github.com/me/proj.git', upstream: 'git@github.com:them/proj.git' },
    [repos.clone]: { origin: 'https://gitlab.com/me/tool.git' },
    [repos.bare]: {}
};

beforeEach(() => {
    clearGitCache();
    mockExecFileSync.mockImplementation((_command, args, options) => {
        const [subcommand, action, , remote] = gitCommandOf(args).split(' ');
        const url = subcommand === 'remote' && action === 'get-url' ? REMOTE_URLS[options?.cwd ?? '']?.[remote ?? ''] : undefined;
        if (url === undefined) {
            throw new Error('fatal: no such remote');
        }
        return `${url}\n`;
    });
});

const live = (cwd: string): RenderContext => ({ isPreview: false, gitCacheTtlSeconds: 0, data: { cwd } });

function render(context: RenderContext, metadata?: Record<string, string>): string | null {
    const item: WidgetItem = { id: 'w', type: 'git-origin-owner-repo', metadata };
    return widget.render(item, context, DEFAULT_SETTINGS);
}

describe('git-origin-owner-repo', () => {
    it('shows sample text in the preview, linked when asked', () => {
        expect(render({ isPreview: true })).toBe('owner/repo');
        expect(render({ isPreview: true }, { linkToRepo: 'true' })).toBe(renderOsc8Link('https://github.com/owner/repo', 'owner/repo'));
    });

    it('shows the remote\'s part, linked to the repository when asked', () => {
        expect(render(live(repos.fork))).toBe('me/proj');
        expect(render(live(repos.fork), { linkToRepo: 'true' })).toBe(renderOsc8Link('https://github.com/me/proj', 'me/proj'));
    });

    it('shows a placeholder without the remote, or nothing when that state is hidden', () => {
        expect(render(live(repos.bare))).toBe('无远程');
        expect(render(live(repos.bare), { hide: 'no-remote' })).toBeNull();
    });

    it('reads the clone too', () => {
        expect(render(live(repos.clone))).toBe('me/tool');
    });

    it('offers the link toggle and labels it, and hides on the missing remote', () => {
        expect(widget.getCustomKeybinds().map(keybind => keybind.key)).toContain('l');
        expect(widget.getEditorDisplay({ id: 'w', type: 'git-origin-owner-repo', metadata: { linkToRepo: 'true' } }).modifierText).toContain('链接');
        expect(widget.getHideableStates().map(state => state.key)).toEqual(['no-remote']);
        const toggled = widget.handleEditorAction('toggle-link', { id: 'w', type: 'git-origin-owner-repo' });
        expect(toggled?.metadata?.linkToRepo).toBe('true');
        expect(widget.supportsRawValue()).toBe(false);
        expect(widget.getCategory()).toBe('Git');
    });

    describe('owner only when fork', () => {
        const ownerOnly = { ownerOnlyWhenFork: 'true' };

        it('shows just the owner in a fork, and owner/repo otherwise', () => {
            expect(render(live(repos.fork), ownerOnly)).toBe('me');
            expect(render(live(repos.clone), ownerOnly)).toBe('me/tool');
            expect(render({ isPreview: true }, ownerOnly)).toBe('owner');
        });

        it('toggles with (o) and labels it', () => {
            expect(widget.getCustomKeybinds().map(keybind => keybind.key)).toEqual(['l', 'o']);
            expect(widget.handleEditorAction('toggle-owner-only', { id: 'w', type: 'git-origin-owner-repo' })?.metadata).toEqual(ownerOnly);
            expect(widget.getEditorDisplay({ id: 'w', type: 'git-origin-owner-repo', metadata: { linkToRepo: 'true', ...ownerOnly } }).modifierText)
                .toBe('(链接, Fork 时仅显示所有者)');
        });
    });
});
