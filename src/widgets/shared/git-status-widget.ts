import type { RenderContext } from '../../types/RenderContext';
import type { Settings } from '../../types/Settings';
import type {
    HideableState,
    Widget,
    WidgetEditorDisplay,
    WidgetItem
} from '../../types/Widget';
import { isInsideGitWorkTree } from '../../utils/git';

import {
    NO_GIT_HIDEABLE_STATE,
    isHidden
} from './hideable';

// Git Status shows the work tree's state. Outside a git work tree it shows
// "(no git)", or nothing when that state is hidden. Each says what it shows in
// the TUI preview and inside a work tree.
export abstract class GitStatusWidgetBase implements Widget {
    abstract getDefaultColor(): string;
    abstract getDescription(): string;
    abstract getDisplayName(): string;
    abstract supportsRawValue(): boolean;

    protected abstract renderPreview(item: WidgetItem): string;
    protected abstract renderInWorkTree(item: WidgetItem, context: RenderContext): string | null;

    getCategory(): string { return 'Git'; }

    getEditorDisplay(item: WidgetItem): WidgetEditorDisplay {
        return { displayText: this.getDisplayName() };
    }

    getHideableStates(): HideableState[] {
        return [NO_GIT_HIDEABLE_STATE];
    }

    render(item: WidgetItem, context: RenderContext, _settings: Settings): string | null {
        if (context.isPreview) {
            return this.renderPreview(item);
        }

        if (!isInsideGitWorkTree(context)) {
            return isHidden(item, NO_GIT_HIDEABLE_STATE.key) ? null : '(无 Git)';
        }

        return this.renderInWorkTree(item, context);
    }

    supportsColors(_item: WidgetItem): boolean { return true; }
}
