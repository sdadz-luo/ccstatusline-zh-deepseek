import * as z from 'zod/mini';

import { NumberFormatSchema } from './NumberFormat';
import type { RenderContext } from './RenderContext';
import type { Settings } from './Settings';

// Widget item schema - accepts any string type for forward compatibility
export const WidgetItemSchema = z.object({
    id: z.string(),
    type: z.string(),
    color: z.optional(z.string()),
    backgroundColor: z.optional(z.string()),
    bold: z.optional(z.boolean()),
    dim: z.optional(z.union([z.boolean(), z.literal('parens')])),
    numberFormat: z.optional(NumberFormatSchema),
    character: z.optional(z.string()),
    rawValue: z.optional(z.boolean()),
    customText: z.optional(z.string()),
    customSymbol: z.optional(z.string()),
    commandPath: z.optional(z.string()),
    maxWidth: z.optional(z.number()),
    preserveColors: z.optional(z.boolean()),
    timeout: z.optional(z.number()),
    merge: z.optional(z.union([z.boolean(), z.literal('no-padding')])),
    excludeFromAutoAlign: z.optional(z.boolean()),
    metadata: z.optional(z.record(z.string(), z.string()))
});

// Inferred types from Zod schemas
export type WidgetItem = z.infer<typeof WidgetItemSchema>;
export type WidgetItemType = string; // Allow any string for forward compatibility

export interface WidgetEditorDisplay {
    displayText: string;
    modifierText?: string;
}

// A condition under which a widget can hide instead of rendering placeholder
// output (e.g. 'no-git', 'zero'). Stored in metadata.hide as a comma-separated
// list of enabled state keys; defaultEnabled states apply when metadata.hide is absent.
export interface HideableState {
    key: string;
    label: string;
    defaultEnabled?: boolean;
}

export interface Widget {
    // context 可选：renderer 渲染时传入（widget 可依模型等上下文决定默认色），
    // TUI 配置界面与颜色降级等无模型信息的调用点不传，实现需自行回退到安全默认色。
    getDefaultColor(context?: RenderContext): string;
    getDescription(): string;
    getDisplayName(): string;
    getCategory(): string;
    getEditorDisplay(item: WidgetItem): WidgetEditorDisplay;
    render(item: WidgetItem, context: RenderContext, settings: Settings): string | null;
    getCustomKeybinds?(item?: WidgetItem): CustomKeybind[];
    getHideableStates?(): HideableState[];
    supportsRawValue(): boolean;
    supportsColors(item: WidgetItem): boolean;
    // Whether the widget renders a number whose precision can be overridden.
    // Gates the items editor's precision keybind; widgets that omit it are
    // treated as non-numeric.
    supportsNumberFormat?(): boolean;
    // The label prepended when raw value is off, for the item's current mode.
    // Declaring it opts the widget into the items editor's label override,
    // which stores the replacement in metadata.label. Return undefined when
    // the current mode has no editable label.
    getLabelPrefix?(item: WidgetItem): string | undefined;
    handleEditorAction?(action: string, item: WidgetItem): WidgetItem | null;
    getNumericValue?(context: RenderContext, item: WidgetItem): number | null;
    /**
     * When true for the given item, the widget's rendered output already
     * contains its own ANSI foreground codes and the renderer must not apply
     * theme/item foreground colors on top of it. Global foreground overrides
     * still take precedence on widgets that preserve colors.
     */
    preservesRenderedColors?(item: WidgetItem): boolean;
    /**
     * When true for the given item, the widget's rendered output colors some
     * runs of its text itself, each starting with a foreground code and ending
     * with `\x1b[39m`, and leaves the rest of its foreground to the renderer.
     * The renderer colors the text as it would any widget's (Powerline theme,
     * item color or gradient, default color) and returns to that color after
     * each run, so the runs keep theirs. A global foreground override still
     * wins and strips the runs' colors. Unlike preservesRenderedColors, which
     * leaves the widget's whole foreground alone.
     */
    colorsOnlyItsRuns?(item: WidgetItem): boolean;
}

export interface WidgetEditorProps {
    widget: WidgetItem;
    onComplete: (updatedWidget: WidgetItem) => void;
    onCancel: () => void;
    action?: string;
    /** The settings being edited, for editors that depend on them (e.g. the color level). */
    settings?: Settings;
}

export interface CustomKeybind {
    key: string;
    label: string;
    action: string;
}
