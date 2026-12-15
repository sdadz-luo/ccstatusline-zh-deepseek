import {
    Box,
    Text,
    useInput
} from 'ink';
import React, { useState } from 'react';

import type { WidgetEditorProps } from '../../types/Widget';
import { getVisibleWidth } from '../../utils/ansi';
import { shouldInsertInput } from '../../utils/input-guards';
import { BlinkingCursor } from '../../widgets/shared/BlinkingCursor';
import {
    getSlotSymbol,
    setSlotSymbol,
    type SymbolSlot
} from '../../widgets/shared/symbol-override';
import { getGraphemes } from '../../widgets/shared/text-cursor';

export function renderSymbolSlotsEditor(props: WidgetEditorProps, slots: SymbolSlot[]): React.ReactElement {
    return <SymbolSlotsEditor {...props} slots={slots} />;
}

const SymbolSlotsEditor: React.FC<WidgetEditorProps & { slots: SymbolSlot[] }> = ({ widget, slots, onComplete, onCancel }) => {
    const [values, setValues] = useState<string[]>(() => slots.map(slot => getSlotSymbol(widget, slot)));
    const [selectedIndex, setSelectedIndex] = useState(0);
    const labelWidth = Math.max(...slots.map(slot => getVisibleWidth(slot.label)), 0);

    useInput((input, key) => {
        if (key.return) {
            onComplete(slots.reduce((item, slot, index) => setSlotSymbol(item, slot, values[index] ?? ''), widget));
        } else if (key.escape) {
            onCancel();
        } else if (key.upArrow && slots.length > 1) {
            setSelectedIndex(selectedIndex - 1 < 0 ? slots.length - 1 : selectedIndex - 1);
        } else if (key.downArrow && slots.length > 1) {
            setSelectedIndex(selectedIndex + 1 > slots.length - 1 ? 0 : selectedIndex + 1);
        } else if (key.tab && key.shift) {
            // Widgets with several glyphs are mostly blanked whole to save
            // width on the status line, which is one Backspace per row
            // otherwise. Blanked rows toggle back so the key is reversible.
            const allBlank = values.every(value => value.length === 0);
            setValues(values.map((_, index) => (allBlank ? slots[index]?.defaultSymbol ?? '' : '')));
        } else if (key.tab) {
            setValues(values.map((value, index) => (
                index === selectedIndex ? slots[selectedIndex]?.defaultSymbol ?? '' : value
            )));
        } else if (key.backspace || key.delete) {
            setValues(values.map((value, index) => (index === selectedIndex ? '' : value)));
        } else if (shouldInsertInput(input, key)) {
            // Take only the first grapheme (handles multi-byte emojis correctly)
            const grapheme = getGraphemes(input)[0] ?? '';
            setValues(values.map((value, index) => (index === selectedIndex ? grapheme : value)));
        }
    });

    return (
        <Box flexDirection='column'>
            <Text bold>字符</Text>
            <Text dimColor>
                {slots.length > 1
                    ? '↑↓ 选行，输入字符，Tab 恢复默认，Backspace 清空，Shift+Tab 切换全部清空/默认，Enter 保存，ESC 取消'
                    : '输入任意字符或 emoji，Tab 恢复默认，Backspace 清空，Enter 保存，ESC 取消'}
            </Text>
            <Box marginTop={1} flexDirection='column'>
                {slots.map((slot, index) => {
                    const isSelected = index === selectedIndex;
                    const value = values[index] ?? '';
                    // Nerd Font glyphs can draw into a second cell even when their
                    // terminal width is one. Keep that cell inside the highlight.
                    const displayValue = value
                        ? value + ' '.repeat(Math.max(0, 2 - getVisibleWidth(value)))
                        : '（无）';
                    const labelPadding = ' '.repeat(Math.max(labelWidth - getVisibleWidth(slot.label), 0));
                    return (
                        <Box key={slot.id} flexDirection='row' flexWrap='nowrap'>
                            <Box width={4}>
                                <Text color={isSelected ? 'green' : undefined}>
                                    {isSelected ? '▶ ' : '  '}
                                </Text>
                            </Box>
                            <Text>
                                <Text color={isSelected ? 'green' : undefined}>
                                    {`${labelPadding}${slot.label}: `}
                                </Text>
                                {isSelected ? (
                                    <BlinkingCursor inverse dimColor={!value}>{displayValue}</BlinkingCursor>
                                ) : (
                                    <Text inverse dimColor={!value}>{displayValue}</Text>
                                )}
                                <Text dimColor>{`（默认: ${slot.defaultSymbol}）`}</Text>
                            </Text>
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
};
