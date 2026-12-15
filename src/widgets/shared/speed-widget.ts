import type { RenderContext } from '../../types/RenderContext';
import type { Settings } from '../../types/Settings';
import type { SpeedMetrics } from '../../types/SpeedMetrics';
import type {
    CustomKeybind,
    HideableState,
    WidgetEditorDisplay,
    WidgetItem
} from '../../types/Widget';
import { resolveNumberFormat } from '../../utils/number-format';
import {
    calculateOutputSpeed,
    formatSpeed
} from '../../utils/speed-metrics';
import {
    getWidgetSpeedWindowSeconds,
    isWidgetSpeedWindowEnabled
} from '../../utils/speed-window';

import { makeModifierText } from './editor-display';
import { isHidden } from './hideable';
import { formatRawOrLabeledValue } from './raw-or-labeled';

export type SpeedWidgetKind = 'output';

export const WINDOW_EDITOR_ACTION = 'edit-window';

const NO_DATA_HIDEABLE_STATE: HideableState = { key: 'no-data', label: '无速度数据时（—）' };

interface SpeedWidgetKindConfig {
    label: string;
    displayName: string;
    description: string;
    sessionPreview: number;
    windowedPreview: number;
}

const SPEED_WIDGET_CONFIG: Record<SpeedWidgetKind, SpeedWidgetKindConfig> = {
    output: {
        label: '输出: ',
        displayName: '输出速度',
        description: '解码速度：输出 Token ÷ 生成时长（已剔除首字延迟与工具等待；无首字样本的请求按窗口内中位数估算）。可选窗口：0-3600 秒（0 = 全会话平均）。',
        sessionPreview: 42.5,
        windowedPreview: 26.8
    }
};

function getSpeedMetricsForWidget(item: WidgetItem, context: RenderContext): SpeedMetrics | null {
    if (!isWidgetSpeedWindowEnabled(item)) {
        return context.speedMetrics ?? null;
    }

    const windowSeconds = getWidgetSpeedWindowSeconds(item);
    return context.windowedSpeedMetrics?.[windowSeconds.toString()] ?? null;
}

export function getSpeedWidgetDisplayName(kind: SpeedWidgetKind): string {
    return SPEED_WIDGET_CONFIG[kind].displayName;
}

export function getSpeedWidgetLabel(kind: SpeedWidgetKind): string {
    return SPEED_WIDGET_CONFIG[kind].label;
}

export function getSpeedWidgetDescription(kind: SpeedWidgetKind): string {
    return SPEED_WIDGET_CONFIG[kind].description;
}

export function getSpeedWidgetEditorDisplay(kind: SpeedWidgetKind, item: WidgetItem): WidgetEditorDisplay {
    const windowSeconds = getWidgetSpeedWindowSeconds(item);
    const modifiers = windowSeconds > 0
        ? [`${windowSeconds}秒窗口`]
        : ['全会话平均'];

    return {
        displayText: getSpeedWidgetDisplayName(kind),
        modifierText: makeModifierText(modifiers)
    };
}

export function renderSpeedWidgetValue(
    kind: SpeedWidgetKind,
    item: WidgetItem,
    context: RenderContext,
    settings: Settings
): string | null {
    const config = SPEED_WIDGET_CONFIG[kind];
    const format = resolveNumberFormat('speed', item, settings);

    if (context.isPreview) {
        const previewValue = isWidgetSpeedWindowEnabled(item) ? config.windowedPreview : config.sessionPreview;
        return formatRawOrLabeledValue(item, config.label, formatSpeed(previewValue, format));
    }

    const metrics = getSpeedMetricsForWidget(item, context);
    if (!metrics) {
        return null;
    }

    const speed = calculateOutputSpeed(metrics);
    if (speed === null && isHidden(item, NO_DATA_HIDEABLE_STATE.key)) {
        return null;
    }

    return formatRawOrLabeledValue(item, config.label, formatSpeed(speed, format));
}

export function getSpeedWidgetHideableStates(): HideableState[] {
    return [NO_DATA_HIDEABLE_STATE];
}

export function getSpeedWidgetCustomKeybinds(): CustomKeybind[] {
    return [{
        key: 'w',
        label: '(w)时间窗口',
        action: WINDOW_EDITOR_ACTION
    }];
}
