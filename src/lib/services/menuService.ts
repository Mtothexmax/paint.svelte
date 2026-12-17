// Layer: services. Declarative menu tree. Command items reference command ids
// (labels/shortcuts/enabled come from the CommandRegistry); disabled groups are
// placeholders for future slices.
//
// The effect catalog loads lazily (effects/registry.ts), so the menus are a
// derived store: Adjustments and Effects fill in once it has arrived (a
// "Loading…" placeholder until then); everything else is static.

import { m } from '../i18n';
import { derived, type Readable } from 'svelte/store';
import { isDesktopApp } from '../platform/desktopFiles';
import { effectCatalog, type EffectCatalog } from '../effects';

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
	/** Desktop app: File ▸ Open Recent — a flyout with the recent-images gallery. */
	| { type: 'recent' }
	/** One row with several inline buttons, e.g. "Save as PNG / JPG". */
	| { type: 'split'; icon?: string; parts: { commandId: string; label: string }[] };

export interface MenuDef {
	id: 'file' | 'view' | 'edit' | 'image' | 'layers' | 'adjustments' | 'effects';
	label: string;
	enabled: boolean;
	entries: MenuEntry[];
}

interface AdjustmentItem {
	label: string;
	commandId: string;
	icon?: string;
}

/** AI tools (run fully in the browser). Listed under Adjustments → AI. */
const AI_ADJUSTMENTS: AdjustmentItem[] = [
	{ label: m.remove_background_more(), commandId: 'ai.removeBackground', icon: '🪄' },
	{ label: m.remove_document_shadows_more(), commandId: 'ai.removeDocShadows', icon: '📄' },
	{ label: m.ai_upscale_more(), commandId: 'ai.upscale', icon: '🔍' }
];

/** Adjustments as command ids, sorted by label. The four simple (no-param)
 * adjustments run instantly; everything else opens its effect dialog. */
function standardAdjustments(c: EffectCatalog | null): AdjustmentItem[] {
	return [
		...(c?.adjustmentEffects ?? []).map((e) => ({
			label: e.label,
			commandId: INSTANT_ADJUSTMENTS[e.id] ?? `effects.${e.id}`,
			icon: e.icon
		})),
		{ label: m.invert_colors(), commandId: 'adjustments.invertColors', icon: '🔁' }
	].sort((a, b) => a.label.localeCompare(b.label));
}

/** Threshold, Adaptive B&W and the clustering/graph segmenters. */
function segmentationAdjustments(c: EffectCatalog | null): AdjustmentItem[] {
	return (c?.segmentationEffects ?? []).map((e) => ({ label: e.label, commandId: `effects.${e.id}`, icon: e.icon }));
}

export interface MenuGroup {
	id: string;
	label: string;
	effects: { id: string; label: string; icon?: string }[];
}

const asGroupItems = (items: AdjustmentItem[]) => items.map((a) => ({ id: a.commandId, label: a.label, icon: a.icon }));

/**
 * Groups for the Adjustments browser menu (same multi-column + search UI as
 * Effects). Item ids are COMMAND ids — the menu runs them directly.
 */
export const adjustmentGroups: Readable<MenuGroup[]> = derived(effectCatalog, (c) =>
	[
		{ id: 'standard', label: m.standard(), effects: asGroupItems(standardAdjustments(c)) },
		{ id: 'segmentation', label: m.segmentation(), effects: asGroupItems(segmentationAdjustments(c)) },
		{ id: 'ai', label: m.ai(), effects: asGroupItems(AI_ADJUSTMENTS) }
	].filter((g) => g.effects.length > 0)
);

const LOADING: MenuEntry = { type: 'disabled', label: m.loading() };

const MORE_FORMATS: MenuEntry = {
	type: 'split',
	icon: '🗂️',
	parts: [
		{ commandId: 'file.savePdn', label: m.save_as_pdn_layers() },
		{ commandId: 'file.saveTiff', label: 'TIFF' },
		{ commandId: 'file.saveTga', label: 'TGA' }
	]
};

const FILE_MENU: MenuDef = {
	id: 'file',
	label: m.file(),
	enabled: true,
	entries: [
		{ type: 'command', commandId: 'file.new' },
		{ type: 'command', commandId: 'file.newFromClipboard' },
		{ type: 'command', commandId: 'file.open' },
		...(isDesktopApp() ? ([{ type: 'recent' }] satisfies MenuEntry[]) : []),
		{ type: 'command', commandId: 'file.importLayers' },
		{ type: 'separator' },
		// Desktop app: Save writes back to the opened file, Save As picks one.
		// Browser: downloads (PNG / JPG).
		...(isDesktopApp()
			? ([
					{ type: 'command', commandId: 'file.save' },
					{ type: 'command', commandId: 'file.saveAs' },
					{ type: 'command', commandId: 'file.savePsd' },
					MORE_FORMATS,
					{ type: 'command', commandId: 'file.revert' },
					{ type: 'command', commandId: 'file.copyPath' }
				] satisfies MenuEntry[])
			: ([
					{
						type: 'split',
						icon: '💾',
						parts: [
							{ commandId: 'file.save', label: m.save_as_png() },
							{ commandId: 'file.saveJpg', label: 'JPG' }
						]
					},
					{ type: 'command', commandId: 'file.savePsd' },
					MORE_FORMATS
				] satisfies MenuEntry[])),
		{ type: 'command', commandId: 'file.copyImage' },
		{ type: 'separator' },
		{ type: 'command', commandId: 'file.settings' },
		{ type: 'separator' },
		{ type: 'command', commandId: 'file.close' }
	]
};

const VIEW_MENU: MenuDef = {
	id: 'view',
	label: m.view(),
	enabled: true,
	entries: [
		{ type: 'command', commandId: 'view.zoomIn' },
		{ type: 'command', commandId: 'view.zoomOut' },
		{ type: 'separator' },
		{ type: 'command', commandId: 'view.actualSize' },
		{ type: 'command', commandId: 'view.fitWindow' },
		{ type: 'separator' },
		{ type: 'command', commandId: 'view.pixelGrid' },
		{ type: 'separator' },
		// Transparency checkerboard: also in File ▸ Settings ▸ General.
		{ type: 'command', commandId: 'view.checkerDark' },
		{ type: 'command', commandId: 'view.checkerBright' }
	]
};

function editMenu(c: EffectCatalog | null): MenuDef {
	return {
		id: 'edit',
		label: m.edit(),
		enabled: true,
		entries: [
			{ type: 'command', commandId: 'edit.undo' },
			{ type: 'command', commandId: 'edit.redo' },
			{ type: 'separator' },
			{ type: 'command', commandId: 'edit.cut' },
			{ type: 'command', commandId: 'edit.copy' },
			{ type: 'command', commandId: 'edit.paste' },
			{ type: 'command', commandId: 'edit.pasteNewLayer' },
			{ type: 'command', commandId: 'edit.pasteNewImage' },
			// an effect command: only exists once the catalog has loaded
			...(c?.byId.has('pasteAlpha') ? [{ type: 'command' as const, commandId: 'effects.pasteAlpha' }] : []),
			{ type: 'separator' },
			{ type: 'command', commandId: 'edit.selectAll' },
			{ type: 'command', commandId: 'edit.deselect' },
			{ type: 'command', commandId: 'edit.invertSelection' },
			{ type: 'command', commandId: 'edit.updateSelection' },
			{ type: 'command', commandId: 'edit.delete' },
			...(c?.byId.has('contentAwareFill') ? [{ type: 'command' as const, commandId: 'effects.contentAwareFill' }] : [])
		]
	};
}

const IMAGE_MENU: MenuDef = {
	id: 'image',
	label: m.image(),
	enabled: true,
	entries: [
		{ type: 'command', commandId: 'image.resize' },
		{ type: 'command', commandId: 'image.canvasSize' },
		{ type: 'command', commandId: 'ai.upscale' },
		{ type: 'command', commandId: 'image.cropToSelection' },
		{ type: 'separator' },
		{ type: 'command', commandId: 'image.flipHorizontal' },
		{ type: 'command', commandId: 'image.flipVertical' },
		{ type: 'command', commandId: 'image.rotateCw' },
		{ type: 'command', commandId: 'image.rotateCcw' },
		{ type: 'command', commandId: 'image.rotate180' },
		{ type: 'separator' },
		{ type: 'command', commandId: 'image.flatten' }
	]
};

const LAYERS_MENU: MenuDef = {
	id: 'layers',
	label: m.layers_2(),
	enabled: true,
	entries: [
		{ type: 'command', commandId: 'layers.add' },
		{ type: 'command', commandId: 'layers.duplicate' },
		{ type: 'command', commandId: 'layers.delete' },
		{ type: 'command', commandId: 'layers.opacity' },
		{ type: 'separator' },
		{ type: 'command', commandId: 'layers.flipHorizontal' },
		{ type: 'command', commandId: 'layers.flipVertical' },
		{ type: 'separator' },
		{ type: 'command', commandId: 'layers.mergeDown' }
	]
};

function adjustmentsMenu(c: EffectCatalog | null): MenuDef {
	const cmd = (items: AdjustmentItem[]) => items.map((e) => ({ type: 'command' as const, commandId: e.commandId }));
	return {
		id: 'adjustments',
		label: m.adjustments(),
		enabled: true,
		// Rendered by MenuBar as the browser menu (adjustmentGroups); these
		// flat entries remain the plain-list fallback / command reference.
		entries: [
			...cmd(standardAdjustments(c)),
			{ type: 'separator' },
			...(c ? cmd(segmentationAdjustments(c)) : [LOADING]),
			{ type: 'separator' },
			...cmd(AI_ADJUSTMENTS)
		]
	};
}

function effectsMenu(c: EffectCatalog | null): MenuDef {
	return {
		id: 'effects',
		label: m.effects(),
		enabled: true,
		entries: c
			? c.effectMenusWithEntries.map(({ label, effects }) => ({
					type: 'submenu' as const,
					label,
					entries: effects.map((e) => ({ type: 'command' as const, commandId: `effects.${e.id}` }))
				}))
			: [LOADING]
	};
}

/** The whole menubar. (The former "AI Models" menu lives under Adjustments → AI.) */
export const menus: Readable<MenuDef[]> = derived(effectCatalog, (c) => [
	FILE_MENU,
	VIEW_MENU,
	editMenu(c),
	IMAGE_MENU,
	LAYERS_MENU,
	adjustmentsMenu(c),
	effectsMenu(c)
]);
