import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi
} from 'vitest';

import type { RenderContext } from '../../types/RenderContext';
import { DEFAULT_SETTINGS } from '../../types/Settings';
import type { WidgetItem } from '../../types/Widget';
import { BlockResetTimerWidget } from '../BlockResetTimer';
import { ContextBarWidget } from '../ContextBar';
import { MonthlyUsageWidget } from '../MonthlyUsage';
import { SessionUsageWidget } from '../SessionUsage';
import { WeeklyUsageWidget } from '../WeeklyUsage';

const NOW = Date.parse('2026-04-01T12:00:00Z');
const context: RenderContext = {
    data: {
        context_window: {
            context_window_size: 200000,
            current_usage: {
                input_tokens: 40000,
                output_tokens: 0,
                cache_creation_input_tokens: 0,
                cache_read_input_tokens: 0
            }
        }
    },
    usageData: {
        sessionUsage: 25,
        weeklyUsage: 25,
        monthlyUsage: 25,
        sessionResetAt: new Date(NOW + 0.75 * 5 * 3600000).toISOString(),
        weeklyResetAt: new Date(NOW + 0.75 * 7 * 24 * 3600000).toISOString(),
        monthlyResetAt: new Date(NOW + 0.75 * 30 * 24 * 3600000).toISOString()
    }
};

const cases = [
    { widget: new SessionUsageWidget(), type: 'session-usage', label: '时段: ', preview: '━━━───────────── 20%', cursor: true },
    { widget: new WeeklyUsageWidget(), type: 'weekly-usage', label: '周用量: ', preview: '━━────────────── 12%', cursor: true },
    { widget: new MonthlyUsageWidget(), type: 'monthly-usage', label: '月用量: ', preview: '━─────────────── 8%', cursor: true },
    { widget: new BlockResetTimerWidget(), type: 'reset-timer', label: '重置 ', preview: '━━────────────── 10.0%', cursor: false, oneDecimal: true }
];

describe('细线进度条s across retained usage and timer widgets', () => {
    beforeEach(() => {
        vi.spyOn(Date, 'now').mockReturnValue(NOW);
    });
    afterEach(() => vi.restoreAllMocks());

    for (const { widget, type, label, preview, cursor, oneDecimal } of cases) {
        describe(type, () => {
            const item: WidgetItem = { id: type, type, metadata: { display: 'line' } };
            const p25 = oneDecimal ? '25.0%' : '25%';
            const p75 = oneDecimal ? '75.0%' : '75%';

            it('renders live usage and its preview as an unbracketed 16-cell line', () => {
                expect(widget.render(item, context, DEFAULT_SETTINGS)).toBe(`${label}━━━━──────────── ${p25}`);
                expect(widget.render(item, { isPreview: true }, DEFAULT_SETTINGS)).toBe(label + preview);
                expect(widget.getEditorDisplay(item).modifierText).toContain('细线进度条');
            });

            it('preserves fill inversion, label overrides, raw values, and number formatting', () => {
                const inverted: WidgetItem = { ...item, metadata: { display: 'line', invert: 'true', label: 'Custom ' }, numberFormat: { decimals: 2 } };
                expect(widget.render(inverted, context, DEFAULT_SETTINGS)).toBe('Custom ━━━━━━━━━━━━──── 75.00%');
                expect(widget.render({ ...inverted, rawValue: true }, context, DEFAULT_SETTINGS)).toBe('━━━━━━━━━━━━──── 75.00%');
            });

            it('offers the same controls as 中进度条s and retains cursor behavior', () => {
                const medium: WidgetItem = { ...item, metadata: { display: 'progress-short' } };
                expect(widget.getCustomKeybinds(item)).toEqual(widget.getCustomKeybinds(medium));
                const withCursor: WidgetItem = { ...item, metadata: { display: 'line', cursor: 'true' } };
                expect(widget.render(withCursor, context, DEFAULT_SETTINGS)).toBe(
                    label + (cursor ? `━━━━│─────────── ${p25}` : `━━━━──────────── ${p25}`)
                );
                const inverted: WidgetItem = { ...item, metadata: { display: 'line', cursor: 'true', invert: 'true' } };
                expect(widget.render(inverted, context, DEFAULT_SETTINGS)).toBe(
                    label + (cursor ? `━━━━━━━━━━━━│─── ${p75}` : `━━━━━━━━━━━━──── ${p75}`)
                );
            });

            it('appends line mode to the cycle and returns to text with the existing metadata cleanup', () => {
                const last: WidgetItem = { ...item, metadata: { display: 'slider-only', invert: 'true', cursor: 'true', label: 'Custom ' } };
                const line = widget.handleEditorAction('toggle-progress', last);
                expect(line).not.toBeNull();
                expect(line?.metadata).toEqual({ display: 'line', invert: 'true', cursor: 'true', label: 'Custom ' });
                const text = widget.handleEditorAction('toggle-progress', line ?? item);
                expect(text).not.toBeNull();
                expect(text?.metadata?.display).toBe('time');
                expect(text?.metadata?.cursor).toBeUndefined();
                expect(text?.metadata?.label).toBe('Custom ');
                expect(text?.metadata?.invert).toBe(type.includes('timer') ? undefined : 'true');
            });
        });
    }

    it('retains the original 上下文进度条 line appearance in live and preview output', () => {
        const widget = new ContextBarWidget();
        const item: WidgetItem = { id: 'context-bar', type: 'context-bar', metadata: { display: 'line' } };
        expect(widget.render(item, context, DEFAULT_SETTINGS)).toBe('上下文: ━━━───────────── 40k/200k (20%)');
        expect(widget.render(item, { isPreview: true }, DEFAULT_SETTINGS)).toBe('上下文: ━━━━──────────── 50k/200k (25%)');
    });
});
