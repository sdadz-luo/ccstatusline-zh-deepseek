import {
    describe,
    expect,
    it
} from 'vitest';

import { hasWidgetEditor } from '../../tui/widget-editors';
import { DEFAULT_SETTINGS } from '../../types/Settings';
import type { WidgetItem } from '../../types/Widget';
import {
    GIT_STATUS_SYMBOL_SLOTS,
    GitStatusWidget
} from '../GitStatus';
import {
    formatSymbolPrefix,
    getSymbol,
    setSlotSymbol,
    type SymbolSlot
} from '../shared/symbol-override';

function makeItem(itemType: string, character?: string): WidgetItem {
    return {
        id: itemType,
        type: itemType,
        ...(character === undefined ? {} : { character })
    };
}

describe('multi-slot symbol overrides', () => {
    it('GitStatusWidget renders per-part symbol overrides', () => {
        const widget = new GitStatusWidget();

        expect(widget.render(makeItem('git-status'), { isPreview: true }, DEFAULT_SETTINGS)).toBe('+*');
        expect(widget.render({
            id: 'git-status',
            type: 'git-status',
            metadata: { symbolStaged: '●' }
        }, { isPreview: true }, DEFAULT_SETTINGS)).toBe('●*');
    });

    it('exposes the shared glyph keybind and TUI editor on GitStatusWidget', () => {
        const widget = new GitStatusWidget();
        const keys = widget.getCustomKeybinds().map(keybind => keybind.key);
        expect(keys).toContain('g');
        expect(hasWidgetEditor('git-status')).toBe(true);
        expect(GIT_STATUS_SYMBOL_SLOTS.map(slot => slot.id)).toEqual([
            'symbolConflicts',
            'symbolStaged',
            'symbolUnstaged',
            'symbolUntracked'
        ]);
    });

    it('stores slot overrides in metadata and clears them on default', () => {
        const slot: SymbolSlot = { id: 'symbolStaged', label: '已暂存', defaultSymbol: '+' };
        const overridden = setSlotSymbol(makeItem('git-status'), slot, '●');
        expect(overridden.metadata).toEqual({ symbolStaged: '●' });

        const cleared = setSlotSymbol(overridden, slot, '+');
        expect(cleared.metadata).toBeUndefined();
    });
});

describe('symbol override helpers', () => {
    it('prefers the item character over the default', () => {
        expect(getSymbol(makeItem('git-status'), '⎇')).toBe('⎇');
        expect(getSymbol(makeItem('git-status', '★'), '⎇')).toBe('★');
        expect(getSymbol(makeItem('git-status', ''), '⎇')).toBe('');
    });

    it('collapses the joining space for empty symbols', () => {
        expect(formatSymbolPrefix(makeItem('git-status'), '⎇')).toBe('⎇ ');
        expect(formatSymbolPrefix(makeItem('git-status', ''), '⎇')).toBe('');
    });

    it('stores character overrides and removes them when matching the default', () => {
        const characterSlot: SymbolSlot = { id: 'character', label: 'Glyph', defaultSymbol: '⎇' };
        const overridden = setSlotSymbol(makeItem('git-status'), characterSlot, '★');
        expect(overridden.character).toBe('★');

        const cleared = setSlotSymbol(overridden, characterSlot, '⎇');
        expect('character' in cleared).toBe(false);

        const suppressed = setSlotSymbol(makeItem('git-status'), characterSlot, '');
        expect(suppressed.character).toBe('');
    });
});
