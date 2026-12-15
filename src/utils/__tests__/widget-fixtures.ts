import { vi } from 'vitest';

import type {
    Widget,
    WidgetItem
} from '../../types/Widget';
import { ModelWidget } from '../../widgets/Model';
import { ThinkingEffortWidget } from '../../widgets/ThinkingEffort';
import type * as widgetsModule from '../widgets';

// Minimal stand-ins for removed widgets used as arbitrary-text fixtures by
// renderer tests. Tests only; the production registry contains no such types.
function textWidget(render: (item: WidgetItem) => string, preserveColors = false): Widget {
    return {
        getDefaultColor: () => 'white',
        getDescription: () => 'test fixture',
        getDisplayName: () => 'test fixture',
        getCategory: () => 'test',
        getEditorDisplay: () => ({ displayText: 'test fixture' }),
        render: item => render(item),
        supportsRawValue: () => true,
        supportsColors: () => true,
        ...(preserveColors ? { preservesRenderedColors: (item: WidgetItem) => item.preserveColors === true } : {})
    };
}

const FIXTURE_WIDGETS: Record<string, Widget> = {
    'custom-text': textWidget(item => item.customText ?? ''),
    'custom-command': textWidget(() => '', true),
    'model': new ModelWidget(),
    'thinking-effort': new ThinkingEffortWidget()
};

export function installWidgetFixtures(actual: typeof widgetsModule): void {
    vi.spyOn(actual, 'getWidget').mockImplementation(type => FIXTURE_WIDGETS[type] ?? null);
    vi.spyOn(actual, 'widgetPreservesColors').mockImplementation((item) => {
        const fixture = FIXTURE_WIDGETS[item.type];
        return fixture ? fixture.preservesRenderedColors?.(item) ?? false : false;
    });
    vi.spyOn(actual, 'widgetColorsOnlyItsRuns').mockImplementation((item) => {
        const fixture = FIXTURE_WIDGETS[item.type];
        return fixture ? fixture.colorsOnlyItsRuns?.(item) ?? false : false;
    });
}
