// Layer: services. One icon (emoji) per command id — shared by the desktop
// MenuBar and the phone MobileMenu, which used to keep diverging copies.
// Effect commands get the icon declared in their effect definition once the
// (lazy) effect catalog has loaded.

import type { EffectCatalog } from '../effects';

const STATIC_ICONS: Record<string, string> = {
	'file.new': '🖼️',
	'file.newFromClipboard': '📋',
	'file.open': '📂',
	'file.importLayers': '📥',
	'file.save': '💾',
	'file.saveJpg': '💾',
	'file.savePsd': '🗂️',
	'file.savePdn': '🗂️',
	'file.saveTiff': '🗂️',
	'file.saveTga': '🗂️',
	'file.saveAs': '💾',
	'file.settings': '⚙️',
	'file.copyPath': '📋',
	'file.revert': '↺',
	'file.copyImage': '📋',
	'file.close': '✖️',
	'view.zoomIn': '🔍',
	'view.zoomOut': '🔎',
	'view.actualSize': '⛶',
	'view.fitWindow': '⤢',
	'view.pixelGrid': '▦',
	'view.checkerDark': '◑',
	'view.checkerBright': '◐',
	'view.layoutAuto': '🔄',
	'view.layoutDesktop': '🖥️',
	'view.layoutMobile': '📱',
	'edit.undo': '↩️',
	'edit.redo': '↪️',
	'edit.cut': '✂️',
	'edit.copy': '📄',
	'edit.paste': '📋',
	'edit.pasteNewImage': '🖼️',
	'edit.selectAll': '⌗',
	'edit.deselect': '✕',
	'edit.invertSelection': '⇄',
	'edit.updateSelection': '⬚',
	'edit.delete': '⌫',
	'layers.add': '➕',
	'layers.duplicate': '⧉',
	'layers.flipHorizontal': '⇆',
	'layers.flipVertical': '⇅',
	'layers.delete': '🗑️',
	'layers.mergeDown': '⤓',
	'layers.opacity': '◐',
	'image.resize': '📐',
	'image.canvasSize': '⬜',
	'image.cropToSelection': '✂️',
	'image.flatten': '▤',
	'image.flipHorizontal': '⇆',
	'image.flipVertical': '⇅',
	'image.rotateCw': '↻',
	'image.rotateCcw': '↺',
	'image.rotate180': '🔃',
	'ai.removeBackground': '🪄',
	'ai.removeDocShadows': '📄',
	'ai.upscale': '🔍',
	'adjustments.hueSat': '🌈',
	'adjustments.invertColors': '🔁'
};

/** Command id → icon, including one per effect of the catalog (if loaded).
 * The instant (no-param) adjustments run via `adjustments.*` commands rather
 * than `effects.*`, so they are mapped under both ids. */
export function commandIcons(catalog: EffectCatalog | null): Record<string, string> {
	const map: Record<string, string> = { ...STATIC_ICONS };
	for (const e of catalog?.effects ?? []) map[`effects.${e.id}`] = e.icon ?? '✨';
	for (const e of catalog?.adjustmentEffects ?? []) map[`adjustments.${e.id}`] = e.icon ?? '✨';
	return map;
}
