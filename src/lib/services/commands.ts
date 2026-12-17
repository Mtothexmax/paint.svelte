// Layer: services. Registers the built-in Slice 1 commands (File/View).

import { m } from '../i18n';
import { documentRegistry } from '../core/document/registry';
import { cycleBrushSize, foregroundColor, showNotice, statusBar } from '../state/ui';
import { pickTool, TOOLS } from '../state/tools';
import './keymap';
import { getEditorRenderer, hasEditorRenderer } from '../render/EditorRenderer';
import { fitView, zoomTo } from '../render/Viewport';
import { commands } from './commandRegistry';
import { closeDialog, openDialog } from './dialogService';
import {
	closeActiveDocument,
	createNewDocument,
	exportActiveDocument,
	saveActiveDocumentAsFormat,
	pasteIntoNewImage,
	openFromClipboard,
	openFromPicker,
	saveActiveDocument,
	saveActiveDocumentAs,
	revertActiveDocument
} from './fileService';
import type { ViewState } from '../core/document/ImageDocument';
import { get } from 'svelte/store';
import { checkerTheme, pixelGrid } from '../state/view';
import { addLayer, deleteLayer, duplicateLayer, flattenImage, flipLayer, mergeDown } from './layersService';
import { importLayersFromPicker } from './importService';
import { isDesktopApp } from '../platform/desktopFiles';
import { layoutMode, setLayoutMode } from '../state/mobile';
import { deleteSelection, deselect, fillSelection, invertSelection, selectAll } from './selectionService';
import { discardFloatingMove, finishFloatingMove, isFloatStep, moveTransformFloating } from '../state/moveTransform';
import { copySelection, cutSelection, copyImage, pasteFromClipboard } from './clipboardService';
import { invertColorsScoped, autoLevelScoped, blackAndWhiteScoped, sepiaScoped, invertAlphaScoped } from '../render/effects';
import { cropToSelection } from '../render/crop';
import { turnImage, type ImageTurn } from '../render/resize';
import { onEffectsLoaded, type EffectCatalog } from '../effects';

function setStatusZoom(view: ViewState): void {
	statusBar.update((s) => ({ ...s, zoomPct: Math.round(view.zoom * 100) }));
}

/** Runs `fn(doc.view, w, h)`, mutating the active view, then re-syncs. */
function applyViewCommand(fn: (view: ViewState, vw: number, vh: number) => ViewState): boolean {
	const doc = documentRegistry.active;
	if (!doc) return false;
	const renderer = getEditorRenderer();
	doc.view = fn(doc.view, renderer.viewWidth, renderer.viewHeight);
	renderer.refreshActiveView();
	setStatusZoom(doc.view);
	return true;
}

/** Applies the stored transparency-checkerboard theme to the renderer
 * (no-op before the renderer exists — EditorCanvas syncs on attach). */
export function applyCheckerTheme(): void {
	if (!hasEditorRenderer()) return;
	getEditorRenderer().setCheckerTheme(get(checkerTheme) === 'dark');
}

let registered = false;

/** Registers built-in commands once. Safe to call multiple times. */
export function registerBuiltinCommands(): void {
	if (registered) return;
	registered = true;

	const hasDoc = () => !!documentRegistry.active;
	// `effects.<id>` commands appear once the lazy effect catalog has loaded.
	onEffectsLoaded(registerEffectCommands);

	commands.registerMany([
		{
			id: 'file.new',
			label: m.new_action_more(),
			shortcut: 'Ctrl+Alt+N',
			run: () => openDialog('newImage')
		},
		{
			id: 'file.newFromClipboard',
			label: m.new_from_clipboard_2(),
			run: () => void openFromClipboard()
		},
		{ id: 'file.open', label: m.open_more(), shortcut: 'Ctrl+O', run: () => openFromPicker() },
		{
			id: 'file.importLayers',
			label: m.import_action_more(),
			shortcut: 'Ctrl+Shift+O',
			run: () => importLayersFromPicker(),
			isEnabled: hasDoc
		},
		{
			id: 'file.save',
			label: isDesktopApp() ? m.save() : m.save_as_png(),
			shortcut: 'Ctrl+S',
			run: () => void saveActiveDocument(),
			isEnabled: hasDoc
		},
		{
			id: 'file.saveAs',
			label: m.save_as(),
			shortcut: 'Ctrl+Shift+S',
			run: () => void saveActiveDocumentAs(),
			isEnabled: hasDoc
		},
		{
			id: 'file.savePsd',
			label: isDesktopApp() ? m.save_as_psd_layers_more() : m.save_as_psd_layers(),
			run: () => void saveActiveDocumentAsFormat('psd'),
			isEnabled: hasDoc
		},
		{
			id: 'file.savePdn',
			label: isDesktopApp() ? m.save_as_pdn_layers_more() : m.save_as_pdn_layers(),
			run: () => void saveActiveDocumentAsFormat('pdn'),
			isEnabled: hasDoc
		},
		{
			id: 'file.saveTiff',
			label: isDesktopApp() ? m.save_as_tiff_more() : m.save_as_tiff(),
			run: () => void saveActiveDocumentAsFormat('tiff'),
			isEnabled: hasDoc
		},
		{
			id: 'file.saveTga',
			label: isDesktopApp() ? m.save_as_tga_more() : m.save_as_tga(),
			run: () => void saveActiveDocumentAsFormat('tga'),
			isEnabled: hasDoc
		},
		{
			id: 'file.saveJpg',
			label: m.save_as_jpg(),
			run: () => void exportActiveDocument('jpg'),
			isEnabled: hasDoc
		},
		{
			id: 'file.revert',
			label: m.revert_more(),
			run: () => void revertActiveDocument(),
			// Only images that belong to a file on disk (desktop app).
			isEnabled: () => !!documentRegistry.active?.filePath
		},
		{
			id: 'file.copyPath',
			label: m.copy_path(),
			run: () => {
				const path = documentRegistry.active?.filePath;
				if (!path) return;
				void navigator.clipboard.writeText(path).then(
					() => showNotice(m.copied_path({ path })),
					() => showNotice(m.could_not_copy_the_path(), 'error')
				);
			},
			// Only images that belong to a file on disk (desktop app).
			isEnabled: () => !!documentRegistry.active?.filePath
		},
		{
			id: 'file.settings',
			label: m.settings_more(),
			run: () => openDialog('settings')
		},
		{
			id: 'file.copyImage',
			label: m.copy_image_2(),
			shortcut: 'Ctrl+Shift+C',
			run: () => void copyImage(),
			isEnabled: hasDoc
		},
		{
			id: 'file.close',
			label: m.close_tab(),
			shortcut: 'Ctrl+W',
			altShortcuts: ['Ctrl+F4'],
			run: () => closeActiveDocument(),
			isEnabled: hasDoc
		},

		{
			id: 'view.zoomIn',
			label: m.zoom_in(),
			shortcut: 'Ctrl+=',
			// Where "=" needs Shift (German keyboards), and the number pad.
			altShortcuts: ['Ctrl++'],
			run: () =>
				applyViewCommand((v, vw, vh) => zoomTo(v, { x: vw / 2, y: vh / 2 }, v.zoom * 1.2)),
			isEnabled: hasDoc
		},
		{
			id: 'view.zoomOut',
			label: m.zoom_out(),
			shortcut: 'Ctrl+-',
			run: () =>
				applyViewCommand((v, vw, vh) => zoomTo(v, { x: vw / 2, y: vh / 2 }, v.zoom / 1.2)),
			isEnabled: hasDoc
		},
		{
			id: 'view.actualSize',
			label: m.actual_size(),
			shortcut: 'Ctrl+1',
			run: () =>
				applyViewCommand((v, vw, vh) => zoomTo(v, { x: vw / 2, y: vh / 2 }, 1)),
			isEnabled: hasDoc
		},
		{
			id: 'view.fitWindow',
			label: m.fit_to_window(),
			shortcut: 'Ctrl+0',
			run: () =>
				applyViewCommand((_v, vw, vh) => {
					const doc = documentRegistry.active!;
					return fitView(doc.width, doc.height, vw, vh);
				}),
			isEnabled: hasDoc
		},
		{
			id: 'view.pixelGrid',
			label: m.pixel_grid(),
			shortcut: 'Ctrl+G',
			checked: () => get(pixelGrid),
			run: () => pixelGrid.update((on) => !on)
		},
		{
			id: 'view.layoutAuto',
			label: m.automatic_layout(),
			checked: () => get(layoutMode) === 'auto',
			run: () => setLayoutMode('auto')
		},
		{
			id: 'view.layoutDesktop',
			label: m.desktop_layout(),
			checked: () => get(layoutMode) === 'desktop',
			run: () => setLayoutMode('desktop')
		},
		{
			id: 'view.layoutMobile',
			label: m.mobile_layout(),
			checked: () => get(layoutMode) === 'mobile',
			run: () => setLayoutMode('mobile')
		},
		{
			id: 'view.checkerDark',
			label: m.dark_checkerboard(),
			checked: () => get(checkerTheme) === 'dark',
			run: () => {
				checkerTheme.set('dark');
				applyCheckerTheme();
			}
		},
		{
			id: 'view.checkerBright',
			label: m.bright_checkerboard(),
			checked: () => get(checkerTheme) === 'bright',
			run: () => {
				checkerTheme.set('bright');
				applyCheckerTheme();
			}
		}
	]);

	commands.registerMany([
		{
			id: 'edit.undo',
			label: m.undo(),
			shortcut: 'Ctrl+Z',
			run: () => {
				const doc = documentRegistry.active;
				if (!doc) return;
				// While pixels float, undo steps back through the transform;
				// past its first step it puts the pixels back.
				if (get(moveTransformFloating) && !isFloatStep(doc.history.peekUndo())) {
					discardFloatingMove();
					return;
				}
				doc.history.undo();
				documentRegistry.notifyChange(doc);
			},
			isEnabled: () => !!documentRegistry.active?.history.canUndo || get(moveTransformFloating)
		},
		{
			id: 'edit.redo',
			label: m.redo(),
			shortcut: 'Ctrl+Y',
			altShortcuts: ['Ctrl+Shift+Z'],
			run: () => {
				const doc = documentRegistry.active;
				if (!doc) return;
				// While pixels float only the transform's own steps redo.
				if (get(moveTransformFloating) && !isFloatStep(doc.history.peekRedo())) return;
				doc.history.redo();
				documentRegistry.notifyChange(doc);
			},
			isEnabled: () => !!documentRegistry.active?.history.canRedo
		}
	]);

	commands.registerMany([
		{
			id: 'edit.selectAll',
			label: m.select_all(),
			shortcut: 'Ctrl+A',
			run: () => {
				selectAll();
			},
			isEnabled: hasDoc
		},
		{
			id: 'edit.deselect',
			label: m.deselect(),
			shortcut: 'Ctrl+D',
			run: () => deselect(),
			isEnabled: () => !!documentRegistry.active?.selection.active
		},
		{
			id: 'edit.invertSelection',
			label: m.invert_selection(),
			shortcut: 'Ctrl+I',
			run: () => {
				invertSelection();
			},
			isEnabled: () => !!documentRegistry.active?.selection.active
		},
		{
			id: 'edit.delete',
			label: m.delete_action(),
			shortcut: 'Del',
			run: () => {
				deleteSelection();
			},
			isEnabled: () => !!documentRegistry.active?.selection.active
		},
		{
			id: 'edit.fillForeground',
			label: m.fill_with_primary_color(),
			shortcut: 'Backspace',
			run: () => {
				fillSelection(get(foregroundColor));
			},
			isEnabled: hasDoc
		},
		{
			id: 'edit.updateSelection',
			label: m.update_selection_more(),
			run: () => {
				finishFloatingMove();
				openDialog('updateSelection');
			},
			isEnabled: () => !!documentRegistry.active?.selection.active
		},
		{
			id: 'image.cropToSelection',
			label: m.crop_to_selection_2(),
			run: () => {
				finishFloatingMove();
				const renderer = getEditorRenderer();
				if (cropToSelection(renderer)) {
					showNotice(m.cropped_to_selection());
				}
			},
			isEnabled: () => !!documentRegistry.active?.selection.active
		},
		{
			id: 'image.resize',
			label: m.resize(),
			// Paint.NET's shortcut; also stops the app/browser from reloading.
			shortcut: 'Ctrl+R',
			run: () => openDialog('imageSize', { mode: 'resize' }),
			isEnabled: hasDoc
		},
		{
			id: 'image.canvasSize',
			label: m.canvas_size_more(),
			run: () => openDialog('imageSize', { mode: 'canvas' }),
			isEnabled: hasDoc
		},
		{
			id: 'image.flatten',
			label: m.flatten(),
			run: () => void flattenImage(),
			isEnabled: () => (documentRegistry.active?.layers.length ?? 0) > 1
		},
		{
			id: 'ai.removeBackground',
			label: m.remove_background_more(),
			run: () => {
				const doc = documentRegistry.active;
				const layer = doc?.activeLayer;
				if (!doc || !layer) return;
				openDialog('aiBackgroundRemoval', { layerId: layer.id });
			},
			isEnabled: () => !!documentRegistry.active?.activeLayer
		},
		{
			id: 'ai.removeDocShadows',
			label: m.remove_document_shadows_more(),
			run: () => {
				const doc = documentRegistry.active;
				const layer = doc?.activeLayer;
				if (!doc || !layer) return;
				openDialog('aiDocShadow', { layerId: layer.id });
			},
			isEnabled: () => !!documentRegistry.active?.activeLayer
		},
		{
			id: 'ai.upscale',
			label: m.ai_upscale_more(),
			run: () => openDialog('aiUpscale'),
			isEnabled: () => !!documentRegistry.active
		}
	]);

	commands.registerMany([
		{
			id: 'edit.copy',
			label: m.copy(),
			shortcut: 'Ctrl+C',
			run: () => {
				copySelection();
			},
			isEnabled: hasDoc
		},
		{
			id: 'edit.cut',
			label: m.cut(),
			shortcut: 'Ctrl+X',
			run: () => {
				cutSelection();
			},
			isEnabled: hasDoc
		},
		{
			id: 'edit.paste',
			label: m.paste(),
			// Ctrl+V itself is left to the browser (components/canvas/keyboard.ts).
			shortcut: 'Ctrl+V',
			run: () => void pasteFromClipboard('layer'),
			isEnabled: hasDoc
		},
		{
			id: 'edit.pasteNewLayer',
			label: m.paste_into_new_layer_2(),
			shortcut: 'Ctrl+Shift+V',
			run: () => void pasteFromClipboard('newLayer'),
			isEnabled: hasDoc
		},
		{
			id: 'edit.pasteNewImage',
			label: m.paste_into_new_image(),
			shortcut: 'Ctrl+Alt+V',
			run: () => void pasteIntoNewImage()
		}
	]);

	commands.registerMany([
		...TOOLS.map((tool) => ({
			id: `tools.${tool.id}`,
			label: tool.label,
			shortcut: tool.id === 'brush' ? 'B' : undefined,
			run: () => pickTool(tool.id)
		})),
		{ id: 'tools.brushSmaller', label: m.smaller_brush(), shortcut: '[', run: () => cycleBrushSize(-1) },
		{ id: 'tools.brushLarger', label: m.larger_brush(), shortcut: ']', run: () => cycleBrushSize(1) }
	]);

	const turns: [string, string, ImageTurn][] = [
		['image.flipHorizontal', m.flip_horizontal(), 'horizontal'],
		['image.flipVertical', m.flip_vertical(), 'vertical'],
		['image.rotateCw', m.rotate_90_clockwise(), 'cw'],
		['image.rotateCcw', m.rotate_90_counter_clockwise(), 'ccw'],
		['image.rotate180', m.rotate_180(), '180']
	];
	commands.registerMany(
		turns.map(([id, label, turn]) => ({
			id,
			label,
			run: () => void turnImage(getEditorRenderer(), turn),
			isEnabled: hasDoc
		}))
	);

	// Instant-apply adjustment that Paint.NET exposes without a dialog.
	commands.registerMany([
		{
			id: 'adjustments.invertColors',
			label: m.invert_colors(),
			shortcut: 'Ctrl+Shift+I',
			run: () => { invertColorsScoped(getEditorRenderer()); },
			isEnabled: hasDoc
		},
		{
			id: 'adjustments.autoLevel',
			label: m.auto_level(),
			run: () => { autoLevelScoped(getEditorRenderer()); },
			isEnabled: hasDoc
		},
		{
			id: 'adjustments.blackAndWhite',
			label: m.black_and_white(),
			run: () => { blackAndWhiteScoped(getEditorRenderer()); },
			isEnabled: hasDoc
		},
		{
			id: 'adjustments.sepia',
			label: m.sepia(),
			run: () => { sepiaScoped(getEditorRenderer()); },
			isEnabled: hasDoc
		},
		{
			id: 'adjustments.invertAlpha',
			label: m.invert_alpha(),
			run: () => { invertAlphaScoped(getEditorRenderer()); },
			isEnabled: hasDoc
		}
	]);

	commands.registerMany([
		{ id: 'layers.add', label: m.add_new_layer(), run: () => addLayer(), isEnabled: hasDoc },
		{
			id: 'layers.mergeDown',
			label: m.merge_down(),
			run: () => mergeDown(),
			isEnabled: () => {
				const d = documentRegistry.active;
				return !!d && d.indexOfLayer(d.activeLayerId) > 0;
			}
		},
		{
			id: 'layers.opacity',
			label: m.layer_opacity_more(),
			run: () => openDialog('layerOpacity'),
			isEnabled: () => !!documentRegistry.active?.activeLayer
		},
		{
			id: 'layers.flipHorizontal',
			label: m.flip_horizontal(),
			run: () => flipLayer('horizontal'),
			isEnabled: () => !!documentRegistry.active?.activeLayer
		},
		{
			id: 'layers.flipVertical',
			label: m.flip_vertical(),
			run: () => flipLayer('vertical'),
			isEnabled: () => !!documentRegistry.active?.activeLayer
		},
		{
			id: 'layers.duplicate',
			label: m.duplicate_layer_2(),
			run: () => {
				const d = documentRegistry.active;
				if (d?.activeLayer) duplicateLayer(d.activeLayer.id);
			},
			isEnabled: () => !!documentRegistry.active?.activeLayer
		},
		{
			id: 'layers.delete',
			label: m.delete_layer_2(),
			run: () => {
				const d = documentRegistry.active;
				if (d && d.layers.length > 1) deleteLayer(d.activeLayerId ?? undefined);
			},
			isEnabled: () => {
				const d = documentRegistry.active;
				return !!d && d.layers.length > 1;
			}
		}
	]);
}

export { closeDialog };
export type { NewCanvasRequest } from './fileService';
export { createNewDocument };

/**
 * Registers one `effects.<id>` command per effect of the (lazily loaded)
 * catalog — every file under src/lib/effects/<menu>/ becomes a command
 * automatically. Adjustments live in the catalog too but surface in their own
 * top-level menu (menuService.ts). Effects with a `dialog` override open their
 * custom dialog instead of the generic slider sheet. Runs again whenever
 * plugins are installed or removed.
 */
function registerEffectCommands(catalog: EffectCatalog): void {
	for (const { id } of commands.all()) if (id.startsWith('effects.plugin.')) commands.unregister(id);
	commands.registerMany(
		catalog.effects.map((effect) => ({
			id: `effects.${effect.id}`,
			label: effect.params.length ? `${effect.label}…` : effect.label,
			run: () =>
				openDialog(
					(effect.dialog ?? 'effect') as NonNullable<import('./dialogService').DialogKind>,
					effect.dialog ? undefined : { effectId: effect.id }
				),
			isEnabled: () => !!documentRegistry.active
		}))
	);
}
