// Layer: services. Declarative menu tree. Command items reference command ids
// (labels/shortcuts/enabled come from the CommandRegistry); disabled groups are
// placeholders for future slices.

import { adjustmentEffects, effectMenusWithEntries, segmentationEffects } from '../effects';

/** Adjustment IDs that should run instantly (no dialog) — mapped to their
 *  dedicated `adjustments.*` command instead of the dialog-opening `effects.*`. */
const INSTANT_ADJUSTMENTS: Record<string, string> = {
	autoLevel: 'adjustments.autoLevel',
	blackAndWhite: 'adjustments.blackAndWhite',
	sepia: 'adjustments.sepia',
	invertAlpha: 'adjustments.invertAlpha'
};

export type MenuEntry =
	| { type: 'command'; commandId: string }
	| { type: 'disabled'; label: string; shortcut?: string }
	| { type: 'separator' }
	| { type: 'submenu'; label: string; entries: MenuEntry[] }
	/** One row with several inline buttons, e.g. "Save as PNG / JPG". */
	| { type: 'split'; icon?: string; parts: { commandId: string; label: string }[] };

export interface MenuDef {
	label: string;
	enabled: boolean;
	entries: MenuEntry[];
}

/** Adjustments as command ids, sorted by label. The four simple (no-param)
 * adjustments run instantly; everything else opens its effect dialog. */
const STANDARD_ADJUSTMENTS: { label: string; commandId: string; icon?: string }[] = [
	...adjustmentEffects.map((e) => ({
		label: e.label,
		commandId: INSTANT_ADJUSTMENTS[e.id] ?? `effects.${e.id}`,
		icon: e.icon
	})),
	{ label: 'Invert Colors', commandId: 'adjustments.invertColors', icon: '🔁' }
].sort((a, b) => a.label.localeCompare(b.label));

/** Threshold, Adaptive B&W and the clustering/graph segmenters. */
const SEGMENTATION_ADJUSTMENTS: { label: string; commandId: string; icon?: string }[] = segmentationEffects.map(
	(e) => ({ label: e.label, commandId: `effects.${e.id}`, icon: e.icon })
);

/** AI tools (run fully in the browser). Listed under Adjustments → AI. */
const AI_ADJUSTMENTS: { label: string; commandId: string; icon?: string }[] = [
	{ label: 'Remove Background…', commandId: 'ai.removeBackground', icon: '🪄' },
	{ label: 'Remove Document Shadows…', commandId: 'ai.removeDocShadows', icon: '📄' }
];

/**
 * Groups for the Adjustments browser menu (same multi-column + search UI as
 * Effects). Item ids are COMMAND ids — the menu runs them directly.
 */
export const ADJUSTMENT_GROUPS: { label: string; effects: { id: string; label: string; icon?: string }[] }[] = [
	{
		label: 'Standard',
		effects: STANDARD_ADJUSTMENTS.map((a) => ({ id: a.commandId, label: a.label, icon: a.icon }))
	},
	{
		label: 'Segmentation',
		effects: SEGMENTATION_ADJUSTMENTS.map((a) => ({ id: a.commandId, label: a.label, icon: a.icon }))
	},
	{
		label: 'AI',
		effects: AI_ADJUSTMENTS.map((a) => ({ id: a.commandId, label: a.label, icon: a.icon }))
	}
];

export const MENUS: MenuDef[] = [
	{
		label: 'File',
		enabled: true,
		entries: [
			{ type: 'command', commandId: 'file.new' },
			{ type: 'command', commandId: 'file.newFromClipboard' },
			{ type: 'command', commandId: 'file.open' },
			{ type: 'separator' },
			{
				type: 'split',
				icon: '💾',
				parts: [
					{ commandId: 'file.save', label: 'Save as PNG' },
					{ commandId: 'file.saveJpg', label: 'JPG' }
				]
			},
			{ type: 'command', commandId: 'file.copyImage' },
			{ type: 'separator' },
			{ type: 'command', commandId: 'file.close' }
		]
	},
	{
		label: 'View',
		enabled: true,
		entries: [
			{ type: 'command', commandId: 'view.zoomIn' },
			{ type: 'command', commandId: 'view.zoomOut' },
			{ type: 'separator' },
			{ type: 'command', commandId: 'view.actualSize' },
			{ type: 'command', commandId: 'view.fitWindow' },
			{ type: 'separator' },
			{ type: 'command', commandId: 'view.checkerDark' }
		]
	},
	{
		label: 'Edit',
		enabled: true,
		entries: [
			{ type: 'command', commandId: 'edit.undo' },
			{ type: 'command', commandId: 'edit.redo' },
			{ type: 'separator' },
			{ type: 'command', commandId: 'edit.cut' },
			{ type: 'command', commandId: 'edit.copy' },
			{ type: 'command', commandId: 'edit.paste' },
			{ type: 'separator' },
			{ type: 'command', commandId: 'edit.selectAll' },
			{ type: 'command', commandId: 'edit.deselect' },
			{ type: 'command', commandId: 'edit.invertSelection' },
			{ type: 'command', commandId: 'edit.delete' }
		]
	},
	{
		label: 'Image',
		enabled: true,
		entries: [
			{ type: 'command', commandId: 'image.resize' },
			{ type: 'command', commandId: 'image.canvasSize' },
			{ type: 'disabled', label: 'Rotate 90°' },
			{ type: 'command', commandId: 'image.cropToSelection' },
			{ type: 'command', commandId: 'image.flatten' }
		]
	},
	{
		label: 'Layers',
		enabled: true,
		entries: [
			{ type: 'command', commandId: 'layers.add' },
			{ type: 'command', commandId: 'layers.duplicate' },
			{ type: 'command', commandId: 'layers.delete' },
			{ type: 'command', commandId: 'layers.opacity' },
			{ type: 'separator' },
			{ type: 'disabled', label: 'Merge Down' }
		]
	},
	{
		label: 'Adjustments',
		enabled: true,
		// Rendered by MenuBar as the browser menu (ADJUSTMENT_GROUPS); these
		// flat entries remain the plain-list fallback / command reference.
		entries: [
			...STANDARD_ADJUSTMENTS.map((e) => ({ type: 'command' as const, commandId: e.commandId })),
			{ type: 'separator' as const },
			...SEGMENTATION_ADJUSTMENTS.map((e) => ({ type: 'command' as const, commandId: e.commandId })),
			{ type: 'separator' as const },
			...AI_ADJUSTMENTS.map((e) => ({ type: 'command' as const, commandId: e.commandId }))
		]
	},
	{
		label: 'Effects',
		enabled: true,
		entries: [
			...effectMenusWithEntries.map(({ label, effects }) => ({
				type: 'submenu' as const,
				label,
				entries: effects.map(
					(e) => ({ type: 'command' as const, commandId: `effects.${e.id}` })
				)
			}))
		]
	}
	// (The former "AI Models" menu now lives under Adjustments → AI.)
];
