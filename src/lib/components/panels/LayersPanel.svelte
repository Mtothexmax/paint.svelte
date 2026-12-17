<script lang="ts">
	import { m as msg } from '../../i18n';
	import './LayersPanel.css';
	// Layer: components/panels. Layers panel — list, selection, visibility,
	// opacity, add/duplicate/delete/reorder. All ops go through the service
	// (which records undoable history).
	import { onMount } from 'svelte';
	import { documentRegistry, RegistryEvents } from '../../core/document/registry';
	import FilterSlider from '../common/FilterSlider.svelte';
	import {
		addLayer,
		deleteLayer,
		duplicateLayer,
		mergeDown,
		moveLayer,
		reorderLayer,
		selectLayer,
		setLayerOpacityLive,
		commitLayerOpacity,
		setLayerVisibility,
		setLayerBlendMode,
		setLayerName,
		layerRows,
		BLEND_MODE_OPTIONS,
		type LayerRow
	} from '../../services/layersService';
	import { layerThumbnails } from '../../state/layerThumbnails';
	import { openMenu } from '../../state/contextMenu';
	import { layerEffectsPanelOpen, toggleLayerEffectsPanel } from '../../state/ui';
	import { convertTextToRaster } from '../../services/textService';
	import TextLayerIcon from '@material-symbols/svg-400/rounded/text_fields.svg?raw';
	import AddIcon from '@material-symbols/svg-400/rounded/add.svg?raw';
	import DeleteIcon from '@material-symbols/svg-400/rounded/close.svg?raw';
	import DuplicateIcon from '@material-symbols/svg-400/rounded/content_copy.svg?raw';
	import MergeIcon from '@material-symbols/svg-400/rounded/merge.svg?raw';
	import UpIcon from '@material-symbols/svg-400/rounded/arrow_upward.svg?raw';
	import DownIcon from '@material-symbols/svg-400/rounded/arrow_downward.svg?raw';
	// Touch has no hover: on phones the blend dropdown shows for the active row.
	import { isMobile } from '../../state/mobile';
	import {
		removeLayerEffect,
		toggleLayerEffect,
		bakeLayerEffects,
		copyLayerEffects,
		pasteLayerEffects,
		hasCopiedEffects
	} from '../../services/layerEffectsService';
	import { openDialog } from '../../services/dialogService';
	import { getEffectCatalog } from '../../effects';

	let rows = $state<LayerRow[]>([]);
	let opacityVal = $state(100);
	let prevActiveId: string | null = null;
	let lastCommittedOpacity = 100;
	let unsubHist: (() => void) | null = null;
	/** Row currently hovered — reveals the blend-mode dropdown when its mode is Normal. */
	let hoveredId: string | null = $state(null);
	/** Row whose blend-mode dropdown has keyboard focus — the dropdown stays
	 * mounted while focused so arrow-key stepping isn't cut off when the
	 * pointer leaves the row mid-toggle. */
	let focusedBlendId: string | null = $state(null);
	/** Inline layer-name editor state. */
	let editingId: string | null = $state(null);
	let editingName = $state('');
	let editInput: HTMLInputElement | null = $state(null);

	// --- multi-selection (Windows Explorer style) ------------------------
	// The ACTIVE layer is still the single one tools paint on; `selectedIds`
	// is the set of highlighted rows that panel actions (delete, duplicate,
	// paste effects) apply to. It always contains the active layer.
	let selectedIds = $state<string[]>([]);
	/** Row a Shift range starts from (last plain / Ctrl click). */
	let anchorId: string | null = null;

	function refresh() {
		const doc = documentRegistry.active;
		rows = doc ? layerRows(doc) : [];
		const active = doc?.activeLayer;
		opacityVal = active ? Math.round(active.opacity * 100) : 100;
		// Drop deleted layers; an active layer changed from elsewhere (undo,
		// new layer, …) that is not part of the selection resets it.
		const ids = new Set(rows.map((r) => r.id));
		let sel = selectedIds.filter((id) => ids.has(id));
		if (active && !sel.includes(active.id)) sel = [active.id];
		if (sel.length !== selectedIds.length || sel.some((id, i) => id !== selectedIds[i])) selectedIds = sel;
		if (anchorId && !ids.has(anchorId)) anchorId = null;
	}

	/** Visual-order ids between two rows (inclusive). */
	function rangeIds(fromId: string, toId: string): string[] {
		const a = rows.findIndex((r) => r.id === fromId);
		const b = rows.findIndex((r) => r.id === toId);
		if (a < 0 || b < 0) return [toId];
		const [lo, hi] = a < b ? [a, b] : [b, a];
		return rows.slice(lo, hi + 1).map((r) => r.id);
	}

	/**
	 * Row click like Windows Explorer:
	 *  - click: select only this row
	 *  - Ctrl+click: add / remove this row
	 *  - Shift+click: select the range from the anchor row to this one
	 *  - Ctrl+Shift+click: add that range to the current selection
	 */
	function onRowClick(row: LayerRow, e: MouseEvent | KeyboardEvent): void {
		const ctrl = e.ctrlKey || e.metaKey;
		const shift = e.shiftKey;
		if (shift && anchorId) {
			const range = rangeIds(anchorId, row.id);
			selectedIds = ctrl ? [...new Set([...selectedIds, ...range])] : range;
			selectLayer(row.id);
			return;
		}
		if (ctrl) {
			anchorId = row.id;
			if (selectedIds.includes(row.id)) {
				if (selectedIds.length === 1) return; // keep at least one
				selectedIds = selectedIds.filter((id) => id !== row.id);
				if (row.active) selectLayer(selectedIds[selectedIds.length - 1]);
			} else {
				selectedIds = [...selectedIds, row.id];
				selectLayer(row.id);
			}
			return;
		}
		anchorId = row.id;
		selectedIds = [row.id];
		selectLayer(row.id);
	}

	/** Selected layers in panel order (top-most first). */
	function selectedRows(): LayerRow[] {
		return rows.filter((r) => selectedIds.includes(r.id));
	}

	/** The rows an action on `row` applies to: the whole selection when the row
	 * is part of it, otherwise just that row. */
	function targetsFor(row: LayerRow): LayerRow[] {
		return selectedIds.includes(row.id) ? selectedRows() : [row];
	}

	function deleteSelected(): void {
		// Never delete every layer: keep the bottom-most one if all are selected.
		let ids = selectedRows().map((r) => r.id);
		if (ids.length >= rows.length) ids = ids.slice(0, rows.length - 1);
		for (const id of ids) deleteLayer(id);
	}

	function duplicateSelected(): void {
		// Bottom-most first so each copy lands right above its source.
		for (const r of [...selectedRows()].reverse()) duplicateLayer(r.id);
	}

	/** Right-click on the fx button: copy / paste the effect chain. */
	function onFxContextMenu(e: MouseEvent, row: LayerRow): void {
		e.preventDefault();
		e.stopPropagation();
		const targets = targetsFor(row);
		if (!selectedIds.includes(row.id)) {
			anchorId = row.id;
			selectedIds = [row.id];
		}
		selectLayer(row.id);
		const many = targets.length > 1;
		openMenu(e.clientX, e.clientY, [
			{
				type: 'action',
				label: msg.copy_effects(),
				disabled: row.effectCount === 0,
				action: () => copyLayerEffects(row.id)
			},
			{
				type: 'action',
				label: many ? msg.paste_effects_to_layers({ targets: targets.length }) : msg.paste_effects(),
				disabled: !hasCopiedEffects(),
				action: () => {
					for (const t of targets) pasteLayerEffects(t.id);
				}
			}
		]);
	}
	function attach() {
		unsubHist?.();
		const doc = documentRegistry.active;
		if (doc) unsubHist = doc.history.subscribe(() => refresh());
		else unsubHist = null;
		refresh();
	}

	onMount(() => {
		const unsubs = [
			() => stopDrag(),
			documentRegistry.events.on(RegistryEvents.opened, attach),
			documentRegistry.events.on(RegistryEvents.closed, attach),
			documentRegistry.events.on(RegistryEvents.active, attach),
			documentRegistry.events.on(RegistryEvents.changed, attach)
		];
		attach();
		return () => {
			unsubs.forEach((u) => u());
			unsubHist?.();
		};
	});

	function activeRow() {
		return rows.find((r) => r.active);
	}

	/** Merge-down needs an active layer that is not the bottom one (rows are
	 * top-most first, so the bottom row is last). */
	function canMergeDown(): boolean {
		if (rows.length <= 1) return false;
		const active = activeRow();
		return !!active && rows[rows.length - 1].id !== active.id;
	}

	function canMoveUp(): boolean {
		const active = activeRow();
		return !!active && rows.length > 1 && rows[0].id !== active.id;
	}

	function canMoveDown(): boolean {
		const active = activeRow();
		return !!active && rows.length > 1 && rows[rows.length - 1].id !== active.id;
	}

	function moveActive(delta: number): void {
		const active = activeRow();
		if (active) moveLayer(active.id, delta);
	}

	// --- inline rename ---------------------------------------------------

	/** Click on the layer name — selects the row and opens the editor.
	 * Text layers still get selected, they just refuse to be renamed (their
	 * name is derived from the text content by the text service). */
	/** Enter on a layer's name: selects the layer; on the active one, renames. */
	function onNameKey(row: LayerRow, e: KeyboardEvent): void {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		if (row.active) startRename(row, e);
		else onRowClick(row, e);
	}

	function startRename(row: LayerRow, e: MouseEvent | KeyboardEvent): void {
		e.stopPropagation();
		if (suppressClick) return;
		// With Ctrl/Shift the name click is a selection click, not a rename.
		if (e.ctrlKey || e.metaKey || e.shiftKey) {
			onRowClick(row, e);
			return;
		}
		anchorId = row.id;
		selectedIds = [row.id];
		selectLayer(row.id);
		if (row.isText) return;
		editingId = row.id;
		editingName = row.name;
		queueMicrotask(() => editInput?.focus());
	}

	function commitRename(row: LayerRow): void {
		if (editingId !== row.id) return;
		const name = editingName.trim();
		if (name && name !== row.name) setLayerName(row.id, name);
		editingId = null;
		editingName = '';
	}

	function cancelRename(): void {
		editingId = null;
		editingName = '';
	}

	function onRenameKey(row: LayerRow, e: KeyboardEvent): void {
		if (e.key === 'Enter') {
			e.preventDefault();
			(e.currentTarget as HTMLInputElement).blur();
		} else if (e.key === 'Escape') {
			e.preventDefault();
			cancelRename();
		}
	}

	// --- drag & drop reorder --------------------------------------------
	// Pointer based, not HTML5 drag & drop: the desktop app's native file
	// drop handler swallows HTML5 drags inside the WebView, and touch has no
	// HTML5 drag at all. Rows show top-most first; dropping visually
	// before / after a row maps to an absolute stack index (0 = bottom).
	let listEl: HTMLDivElement | null = $state(null);
	let draggedId: string | null = $state(null);
	let dropTarget: { id: string; before: boolean } | null = $state(null);
	/** True while hovering the empty list area below the rows (drop = bottom). */
	let dropBelow = $state(false);
	/** Pressed row waiting to become a drag (moves past the threshold, or on
	 * touch: held still for a moment). */
	let pending: { id: string; pointerId: number; x: number; y: number; touch: boolean; timer: number } | null = null;
	/** The click that ends a drag must not also select / rename. */
	let suppressClick = false;
	let lastY = 0;
	let scrollRaf = 0;

	function onRowPointerDown(e: PointerEvent, id: string): void {
		if (e.button !== 0 || editingId) return;
		// Controls inside the row keep their own behaviour.
		if ((e.target as HTMLElement).closest('input, select, button')) return;
		const touch = e.pointerType !== 'mouse';
		pending = { id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, touch, timer: 0 };
		if (touch) pending.timer = window.setTimeout(() => pending && beginDrag(pending.y), 350);
		window.addEventListener('pointermove', onDragPointerMove);
		window.addEventListener('pointerup', onDragPointerUp);
		window.addEventListener('pointercancel', onDragPointerCancel);
	}

	function beginDrag(y: number): void {
		if (!pending) return;
		draggedId = pending.id;
		lastY = y;
		window.getSelection()?.removeAllRanges();
		// Touch: the finger now drags the row instead of scrolling the list.
		window.addEventListener('touchmove', blockTouchScroll, { passive: false });
		updateDropTarget(y);
		scrollRaf = requestAnimationFrame(autoScroll);
	}

	function blockTouchScroll(e: TouchEvent): void {
		e.preventDefault();
	}

	function onDragPointerMove(e: PointerEvent): void {
		if (!pending || e.pointerId !== pending.pointerId) return;
		if (!draggedId) {
			const moved = Math.hypot(e.clientX - pending.x, e.clientY - pending.y);
			if (pending.touch) {
				// Moving before the hold timer fires means the user scrolls.
				if (moved > 8) stopDrag();
				return;
			}
			if (moved < 5) return;
			beginDrag(e.clientY);
			return;
		}
		e.preventDefault();
		lastY = e.clientY;
		updateDropTarget(e.clientY);
	}

	/** Drop spot under the pointer: before / after a row, or below them all. */
	function updateDropTarget(y: number): void {
		if (!listEl || !draggedId) return;
		const els = [...listEl.querySelectorAll<HTMLElement>('.layer-row')];
		dropTarget = null;
		dropBelow = false;
		if (!els.length) return;
		const last = els[els.length - 1].getBoundingClientRect();
		if (y > last.bottom) {
			dropBelow = rows[rows.length - 1]?.id !== draggedId;
			return;
		}
		for (const el of els) {
			const r = el.getBoundingClientRect();
			if (y <= r.bottom || el === els[els.length - 1]) {
				const id = el.dataset.layerId!;
				if (id !== draggedId) dropTarget = { id, before: y < r.top + r.height / 2 };
				return;
			}
		}
	}

	/** Scrolls the list while the pointer is held near its top / bottom edge. */
	function autoScroll(): void {
		if (!draggedId || !listEl) return;
		const r = listEl.getBoundingClientRect();
		const edge = 24;
		let dy = 0;
		if (lastY < r.top + edge) dy = -Math.ceil((r.top + edge - lastY) / 3);
		else if (lastY > r.bottom - edge) dy = Math.ceil((lastY - (r.bottom - edge)) / 3);
		if (dy) {
			listEl.scrollTop += dy;
			updateDropTarget(lastY);
		}
		scrollRaf = requestAnimationFrame(autoScroll);
	}

	function onDragPointerUp(e: PointerEvent): void {
		if (!pending || e.pointerId !== pending.pointerId) return;
		const dragged = draggedId;
		const target = dropTarget;
		const below = dropBelow;
		stopDrag();
		if (!dragged) return;
		suppressClick = true;
		setTimeout(() => (suppressClick = false), 0);
		if (below) {
			reorderLayer(dragged, 0);
			return;
		}
		if (!target) return;
		// Visual order without the dragged row, then re-insert at the drop spot.
		const order = rows.map((r) => r.id).filter((rid) => rid !== dragged);
		let at = order.indexOf(target.id);
		if (at < 0) return;
		if (!target.before) at += 1;
		order.splice(at, 0, dragged);
		// Top-most first → absolute index (0 = bottom).
		const to = order.length - 1 - order.indexOf(dragged);
		const from = rows.length - 1 - rows.findIndex((r) => r.id === dragged);
		if (to !== from) reorderLayer(dragged, to);
	}

	function onDragPointerCancel(e: PointerEvent): void {
		if (pending && e.pointerId === pending.pointerId) stopDrag();
	}

	function stopDrag(): void {
		if (pending?.timer) clearTimeout(pending.timer);
		pending = null;
		draggedId = null;
		dropTarget = null;
		dropBelow = false;
		cancelAnimationFrame(scrollRaf);
		window.removeEventListener('pointermove', onDragPointerMove);
		window.removeEventListener('pointerup', onDragPointerUp);
		window.removeEventListener('pointercancel', onDragPointerCancel);
		window.removeEventListener('touchmove', blockTouchScroll);
	}

	/** Right-click menu per row — text layers offer raster conversion;
	 * all layers offer live effects (add / toggle / remove / bake). */
	function onRowContextMenu(e: MouseEvent, row: LayerRow): void {
		e.preventDefault();
		e.stopPropagation();
		// Right-click outside the selection selects just that row (Explorer).
		if (!selectedIds.includes(row.id)) {
			anchorId = row.id;
			selectedIds = [row.id];
		}
		selectLayer(row.id);

		const items: import('../../state/contextMenu').ContextItem[] = [];

		// --- Add Effect list ---
		const objectMenu = getEffectCatalog()?.effectMenusWithEntries.find((m) => m.id === 'object');
		if (objectMenu && objectMenu.effects.length) {
			items.push({ type: 'separator' });
			items.push({ type: 'action', label: msg.add_layer_effect(), disabled: true, action: () => {} });
			for (const eff of objectMenu.effects) {
				items.push({
					type: 'action',
					label: `   ${eff.label}`,
					action: () =>
						openDialog('layerEffect', {
							layerId: row.id,
							effectId: eff.id
						})
				});
			}
		}

		// --- Existing effects ---
		const doc = documentRegistry.active;
		const layer = doc?.layers.find((l) => l.id === row.id);
		const effects = layer?.effects;
		if (effects?.length) {
			items.push({ type: 'separator' });
			for (let i = 0; i < effects.length; i++) {
				const eff = effects[i];
				items.push({
					type: 'action',
					label: `${eff.enabled ? '☑' : '☐'} ${eff.id}`,
					action: () => toggleLayerEffect(row.id, i)
				});
				items.push({
					type: 'action',
					label: msg.edit_more({ id: eff.id }),
					action: () =>
						openDialog('layerEffect', {
							layerId: row.id,
							effectId: eff.id,
							effectIndex: i
						})
				});
				items.push({
					type: 'action',
					label: msg.remove_2({ id: eff.id }),
					action: () => removeLayerEffect(row.id, i)
				});
			}
			items.push({ type: 'separator' });
			items.push({
				type: 'action',
				label: msg.render_effects_to_layer(),
				action: () => bakeLayerEffects(row.id)
			});
		}

		if (row.isText) {
			if (items.length) items.push({ type: 'separator' });
			items.push({
				type: 'action',
				label: msg.convert_to_raster_layer(),
				action: () => convertTextToRaster(row.id)
			});
		}

		if (items.length) openMenu(e.clientX, e.clientY, items);
	}

	// When the active layer changes, remember its opacity as the baseline for
	// the next commit.
	$effect(() => {
		const active = activeRow();
		if (active && prevActiveId !== active.id) {
			prevActiveId = active.id;
			lastCommittedOpacity = active.opacity;
		}
	});
	// Live preview while dragging (no history entry yet).
	$effect(() => {
		const active = activeRow();
		if (active && Math.abs(active.opacity * 100 - opacityVal) > 0.01) {
			setLayerOpacityLive(active.id, opacityVal / 100);
		}
	});
	// One history entry when the slider is released / +/- pressed.
	function onOpacityCommit() {
		const active = activeRow();
		if (!active) return;
		commitLayerOpacity(active.id, lastCommittedOpacity, opacityVal / 100);
		lastCommittedOpacity = opacityVal / 100;
	}
</script>

<div class="panel-card flex h-full flex-col">
	<div class="panel-head flex items-center justify-between">
		<div class="panel-title">{msg.layers_2()}</div>
		<div class="flex gap-0.5">
			<!-- Paint.NET order, colour-coded so each is found at a glance:
			     add green, delete red, copy / move blue, merge purple. -->
			<button class="mini-btn lp-act lp-add" title={msg.add_layer()} aria-label={msg.add_layer()} onclick={() => addLayer()}>{@html AddIcon}</button>
			<button
				class="mini-btn lp-act lp-del"
				title={selectedIds.length > 1 ? msg.delete_selected_layers() : msg.delete_layer()}
				aria-label={msg.delete_layer()}
				disabled={rows.length <= 1}
				onclick={deleteSelected}
			>{@html DeleteIcon}</button>
			<button
				class="mini-btn lp-act lp-blue"
				title={selectedIds.length > 1 ? msg.duplicate_selected_layers() : msg.duplicate_active_layer()}
				aria-label={msg.duplicate_layer()}
				disabled={!activeRow()}
				onclick={duplicateSelected}
			>{@html DuplicateIcon}</button>
			<button
				class="mini-btn lp-act lp-merge"
				title={msg.merge_layer_down()}
				aria-label={msg.merge_layer_down()}
				disabled={!canMergeDown()}
				onclick={() => mergeDown()}
			>{@html MergeIcon}</button>
			<button
				class="mini-btn lp-act lp-blue"
				title={msg.move_active_layer_up()}
				aria-label={msg.move_layer_up()}
				disabled={!canMoveUp()}
				onclick={() => moveActive(1)}
			>{@html UpIcon}</button>
			<button
				class="mini-btn lp-act lp-blue"
				title={msg.move_active_layer_down()}
				aria-label={msg.move_layer_down()}
				disabled={!canMoveDown()}
				onclick={() => moveActive(-1)}
			>{@html DownIcon}</button>
		</div>
	</div>

	{#if rows.length > 0}
		<div
			class="layer-list"
			class:drop-below={dropBelow}
			class:drag-active={draggedId !== null}
			bind:this={listEl}
		>
			{#each rows as row (row.id)}
				<div
					class="layer-row"
					class:on={row.active}
					class:multi={!row.active && selectedIds.includes(row.id)}
					class:dim={!row.visible}
					class:dragging={draggedId === row.id}
					class:drop-before={dropTarget?.id === row.id && dropTarget.before}
					class:drop-after={dropTarget?.id === row.id && !dropTarget.before}
					data-layer-id={row.id}
					role="presentation"
					onclick={(e) => {
						if (!suppressClick) onRowClick(row, e);
					}}
					onmousedown={(e) => {
						// Shift-click would otherwise highlight page text.
						if (e.shiftKey) e.preventDefault();
					}}
					oncontextmenu={(e) => onRowContextMenu(e, row)}
					onpointerdown={(e) => onRowPointerDown(e, row.id)}
					onpointerenter={() => (hoveredId = row.id)}
					onpointerleave={() => (hoveredId = null)}
				>
<input
						type="checkbox"
						class="layer-vis"
						checked={row.visible}
						title={row.visible ? msg.hide_layer() : msg.show_layer()}
						onclick={(e) => e.stopPropagation()}
						onchange={() => setLayerVisibility(row.id, !row.visible)}
					/>
{#if $layerThumbnails[row.id]}
					<img
						class="layer-thumb"
						src={$layerThumbnails[row.id]}
						alt=""
						 draggable="false"
					/>
					{:else}
						<div class="layer-thumb" aria-hidden="true"></div>
					{/if}
					<div class="layer-main">
						<div class="layer-line">
							{#if editingId === row.id}
								<input
									class="layer-rename"
									size={Math.max(editingName.length, 3)}
									bind:this={editInput}
									bind:value={editingName}
									onkeydown={(e) => onRenameKey(row, e)}
									onblur={() => commitRename(row)}
									onclick={(e) => e.stopPropagation()}
								/>
							{:else}
								<span
									class="layer-name"
									class:renameable={!row.isText}
									title={row.isText ? msg.text_layers_cannot_be_renamed() : msg.click_to_rename()}
									role="button"
									tabindex="0"
									aria-pressed={row.active}
									onclick={(e) => startRename(row, e)}
									onkeydown={(e) => onNameKey(row, e)}
								>{#if row.isText}<span class="layer-text-ic" aria-label={msg.text_layer_2()}>{@html TextLayerIcon}</span>{row.name.replace(/^Text Layer:\s*/, '')}{:else}{row.name}{/if}</span>
							{/if}
						</div>
						<div class="layer-line">
							{#if row.blendMode !== 'normal' || hoveredId === row.id || focusedBlendId === row.id || ($isMobile && row.active)}
								<span class="layer-blend-wrap">
								<select
									class="layer-blend"
									value={row.blendMode}
									title={msg.blend_mode()}
									onclick={(e) => e.stopPropagation()}
									onpointerdown={(e) => e.stopPropagation()}
									onfocus={() => (focusedBlendId = row.id)}
									onblur={() => {
										if (focusedBlendId === row.id) focusedBlendId = null;
									}}
									onchange={(e) => setLayerBlendMode(row.id, (e.currentTarget as HTMLSelectElement).value)}
								>
									{#each BLEND_MODE_OPTIONS as b (b.id)}
										<option value={b.id}>{b.label}</option>
									{/each}
								</select>
								</span>
							{/if}
						</div>
					</div>
					<!-- Pinned to the row's far right, independent of the name /
					blend lines above. Hidden while the row is not hovered UNLESS
					the layer actually has effects. -->
					<button
						class="layer-fx"
						class:on={$layerEffectsPanelOpen}
						class:hasFx={row.effectCount > 0}
						title={msg.toggle_the_layer_effects_panel_right_click()}
						onclick={(e) => {
							e.stopPropagation();
							anchorId = row.id;
							selectedIds = [row.id];
							// Panel already open on ANOTHER layer: switch it to this
							// layer instead of closing it. Only the active layer's fx
							// button toggles the panel.
							const switching = $layerEffectsPanelOpen && !row.active;
							selectLayer(row.id);
							if (!switching) toggleLayerEffectsPanel();
						}}
						oncontextmenu={(e) => onFxContextMenu(e, row)}
					>fx{#if row.effectCount > 0}<span class="layer-fx-n">{row.effectCount}</span>{/if}</button>
				</div>
			{/each}
		</div>
	{:else}
		<p class="panel-empty">{msg.no_layers()}</p>
	{/if}

	<div class="layer-opacity">
		<FilterSlider
			label={msg.opacity()}
			min={0}
			max={100}
			step={1}
			unit="%"
			grow
			bind:value={opacityVal}
			onCommit={onOpacityCommit}
		/>
	</div>
</div>
