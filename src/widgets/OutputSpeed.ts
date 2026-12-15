import type { RenderContext } from '../types/RenderContext';
import type { Settings } from '../types/Settings';
import type {
    CustomKeybind,
    HideableState,
    Widget,
    WidgetEditorDisplay,
    WidgetItem
} from '../types/Widget';

import {
    getSpeedWidgetCustomKeybinds,
    getSpeedWidgetDescription,
    getSpeedWidgetDisplayName,
    getSpeedWidgetEditorDisplay,
    getSpeedWidgetHideableStates,
    getSpeedWidgetLabel,
    renderSpeedWidgetValue
} from './shared/speed-widget';

export class OutputSpeedWidget implements Widget {
    getDefaultColor(): string { return 'cyan'; }
    getDescription(): string { return getSpeedWidgetDescription('output'); }
    getDisplayName(): string { return getSpeedWidgetDisplayName('output'); }
    getCategory(): string { return 'Token 速度'; }
    getLabelPrefix(): string { return getSpeedWidgetLabel('output'); }
    getEditorDisplay(item: WidgetItem): WidgetEditorDisplay {
        return getSpeedWidgetEditorDisplay('output', item);
    }

    render(item: WidgetItem, context: RenderContext, settings: Settings): string | null {
        return renderSpeedWidgetValue('output', item, context, settings);
    }

    getCustomKeybinds(): CustomKeybind[] {
        return getSpeedWidgetCustomKeybinds();
    }

    getHideableStates(): HideableState[] {
        return getSpeedWidgetHideableStates();
    }

    supportsRawValue(): boolean { return true; }
    supportsColors(item: WidgetItem): boolean { return true; }
    supportsNumberFormat(): boolean { return true; }
}
