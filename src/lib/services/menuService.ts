// Layer: services. Declarative menu tree. Command items reference command ids
// (labels/shortcuts/enabled come from the CommandRegistry); disabled groups are
// placeholders for future slices.

import { adjustmentEffects, effectMenusWithEntries } from '../effects';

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
		entries: [
			// The four simple (no-param) adjustments run instantly; everything else
			// that still has a dialog stays as effects.*.
			...[
				...adjustmentEffects.map((e) => ({
					label: e.label,
					commandId: INSTANT_ADJUSTMENTS[e.id] ?? `effects.${e.id}`
				})),
				{ label: 'Invert Colors', commandId: 'adjustments.invertColors' }
			]
				.sort((a, b) => a.label.localeCompare(b.label))
				.map((e) => ({ type: 'command' as const, commandId: e.commandId }))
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
	},
	// Deliberately LAST in the array: `MenuBar` renders `{#each MENUS}`, so
	// array order is the on-screen order. AI Models is a self-contained
	// one-entry menu rather than an editing step, so it sits at the far right
	// instead of interrupting the File → Effects run.
	{
		label: 'AI Models',
		enabled: true,
		entries: [
			{ type: 'command', commandId: 'ai.removeBackground' },
			{ type: 'command', commandId: 'ai.removeDocShadows' }
		]
	}
];
