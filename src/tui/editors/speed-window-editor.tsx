import {
    Box,
    Text,
    useInput
} from 'ink';
import React, { useState } from 'react';

import type { WidgetEditorProps } from '../../types/Widget';
import { shouldInsertInput } from '../../utils/input-guards';
import {
    DEFAULT_SPEED_WINDOW_SECONDS,
    MAX_SPEED_WINDOW_SECONDS,
    MIN_SPEED_WINDOW_SECONDS,
    getWidgetSpeedWindowSeconds,
    withWidgetSpeedWindowSeconds
} from '../../utils/speed-window';
import { BlinkingCursor } from '../../widgets/shared/BlinkingCursor';
import { WINDOW_EDITOR_ACTION } from '../../widgets/shared/speed-widget';

export const SpeedWindowEditor: React.FC<WidgetEditorProps> = ({ widget, onComplete, onCancel, action }) => {
    const [windowInput, setWindowInput] = useState(getWidgetSpeedWindowSeconds(widget).toString());

    useInput((input, key) => {
        if (action !== WINDOW_EDITOR_ACTION) {
            return;
        }

        if (key.return) {
            const parsedWindow = Number.parseInt(windowInput, 10);
            const nextWindow = Number.isFinite(parsedWindow)
                ? parsedWindow
                : DEFAULT_SPEED_WINDOW_SECONDS;

            onComplete(withWidgetSpeedWindowSeconds(widget, nextWindow));
            return;
        }

        if (key.escape) {
            onCancel();
            return;
        }

        if (key.backspace) {
            setWindowInput(windowInput.slice(0, -1));
            return;
        }

        if (shouldInsertInput(input, key) && /\d/.test(input)) {
            setWindowInput(windowInput + input);
        }
    });

    if (action !== WINDOW_EDITOR_ACTION) {
        return <Text>未知编辑模式</Text>;
    }

    return (
        <Box flexDirection='column'>
            <Box>
                <Text>
                    输入时间窗口（秒，
                    {MIN_SPEED_WINDOW_SECONDS}
                    -
                    {MAX_SPEED_WINDOW_SECONDS}
                    ）：
                    {' '}
                </Text>
                <Text>{windowInput}</Text>
                <BlinkingCursor>{' '}</BlinkingCursor>
            </Box>
            <Text dimColor>0 表示禁用窗口模式并使用全会话平均值。按 Enter 保存，ESC 取消。</Text>
        </Box>
    );
};
