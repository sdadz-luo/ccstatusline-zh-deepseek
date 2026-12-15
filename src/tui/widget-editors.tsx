import type { ReactElement } from 'react';

import type { WidgetEditorProps } from '../types/Widget';
import { COMPACTION_SYMBOL_SLOTS } from '../widgets/CompactionCounter';
import { GIT_STATUS_SYMBOL_SLOTS } from '../widgets/GitStatus';
import {
    LOCALE_EDITOR_ACTION,
    TIMEZONE_EDITOR_ACTION
} from '../widgets/shared/usage-display';

import { EffortColorsEditor } from './editors/effort-colors-editor';
import { UsageLocaleEditor } from './editors/locale-editor';
import { SkillsEditor } from './editors/skills-editor';
import { SpeedWindowEditor } from './editors/speed-window-editor';
import { renderSymbolSlotsEditor } from './editors/symbol-override-editor';
import { UsageTimezoneEditor } from './editors/timezone-editor';

type WidgetEditorRenderer = (props: WidgetEditorProps) => ReactElement | null;

const WIDGET_EDITORS = new Map<string, WidgetEditorRenderer>([
    ['thinking-effort', props => <EffortColorsEditor {...props} />],
    ['compaction-counter', props => renderSymbolSlotsEditor(props, COMPACTION_SYMBOL_SLOTS)],
    ['git-status', props => renderSymbolSlotsEditor(props, GIT_STATUS_SYMBOL_SLOTS)],
    ['output-speed', props => <SpeedWindowEditor {...props} />],
    ['skills', props => <SkillsEditor {...props} />],
    ['reset-timer', (props) => {
        if (props.action === LOCALE_EDITOR_ACTION) {
            return <UsageLocaleEditor {...props} />;
        }
        if (props.action === TIMEZONE_EDITOR_ACTION) {
            return <UsageTimezoneEditor {...props} />;
        }
        return null;
    }]
]);

export function hasWidgetEditor(type: string): boolean {
    return WIDGET_EDITORS.has(type);
}

export function renderWidgetEditor(type: string, props: WidgetEditorProps): ReactElement | null {
    const render = WIDGET_EDITORS.get(type);
    return render ? render(props) : null;
}
