import type {
    Widget,
    WidgetItemType
} from '../types/Widget';
import * as widgets from '../widgets';

export interface WidgetManifestEntry {
    type: WidgetItemType;
    create: () => Widget;
}

export interface LayoutWidgetManifestEntry {
    type: WidgetItemType;
    displayName: string;
    description: string;
    category: string;
}

export const WIDGET_MANIFEST: WidgetManifestEntry[] = [
    { type: 'model', create: () => new widgets.ModelWidget() },
    { type: 'git-status', create: () => new widgets.GitStatusWidget() },
    { type: 'git-origin-owner-repo', create: () => new widgets.GitOriginOwnerRepoWidget() },
    { type: 'tokens-input', create: () => new widgets.TokensInputWidget() },
    { type: 'tokens-output', create: () => new widgets.TokensOutputWidget() },
    { type: 'tokens-cached', create: () => new widgets.TokensCachedWidget() },
    { type: 'tokens-total', create: () => new widgets.TokensTotalWidget() },
    { type: 'cache-hit-rate', create: () => new widgets.CacheHitRateWidget() },
    { type: 'output-speed', create: () => new widgets.OutputSpeedWidget() },
    { type: 'session-cost', create: () => new widgets.SessionCostWidget() },
    { type: 'session-usage', create: () => new widgets.SessionUsageWidget() },
    { type: 'weekly-usage', create: () => new widgets.WeeklyUsageWidget() },
    { type: 'monthly-usage', create: () => new widgets.MonthlyUsageWidget() },
    { type: 'reset-timer', create: () => new widgets.BlockResetTimerWidget() },
    { type: 'context-bar', create: () => new widgets.ContextBarWidget() },
    { type: 'skills', create: () => new widgets.SkillsWidget() },
    { type: 'thinking-effort', create: () => new widgets.ThinkingEffortWidget() },
    { type: 'compaction-counter', create: () => new widgets.CompactionCounterWidget() }
];

export const LAYOUT_WIDGET_MANIFEST: LayoutWidgetManifestEntry[] = [
    {
        type: 'separator',
        displayName: '分隔符',
        description: '状态栏组件之间的分隔符',
        category: '布局'
    },
    {
        type: 'flex-separator',
        displayName: '弹性分隔符',
        description: '扩展以填充可用终端宽度',
        category: '布局'
    }
];
