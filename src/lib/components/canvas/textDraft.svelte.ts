// Layer: components/canvas. Text tool: a click places an anchor, a text field
// over the canvas edits (TextDraftEditor.svelte). Clicking a text layer's box
// reopens it for editing (style controls sync); anywhere else starts a fresh
// draft. Commit renders into a text layer that stays editable.
import { get } from 'svelte/store';
import { m } from '../../i18n';
import { documentRegistry } from '../../core/document/registry';
import type { TextContent } from '../../core/layers/Layer';
import { ensureSystemFontLoaded, withTimeout } from '../../services/fonts';
import { commitTextDraft as persistTextDraft } from '../../services/textService';
import {
	textAlign,
	textBold,
	textFontFamily,
	textFontSize,
	textItalic,
	textStrike,
	textUnderline
} from '../../state/text';
import { isMobile } from '../../state/mobile';
import { foregroundColor, showNotice } from '../../state/ui';
import type { CanvasView } from './canvasView.svelte';

interface TextAnchor {
	imgX: number;
	imgY: number;
	layerId: string | null;
	/** Layer that was active when the draft opened. Selecting a different
	 * layer while the draft is open commits it (see layersChanged). */
	ownerLayerId: string | null;
}

export class TextDraft {
	draft = $state<TextAnchor | null>(null);
	value = $state('');
	/** The text field, while there is one. */
	area = $state<HTMLTextAreaElement>();
	/** Phone: the text is typed in a big field at the top of the screen (the
	 * small one on the canvas is too fiddly there); Insert or Discard closes
	 * it. The canvas field then only shows the text, a tap reopens the big one. */
	sheet = $state(false);
	/** The text when the big field opened, for Discard. */
	private sheetStart = '';
	/** Texts being committed right now. The commit awaits font loading (up to
	 * several seconds for a font that is not active yet); without this the
	 * typed text vanished the moment the editor closed and only reappeared
	 * once the layer was rendered — or looked lost when the user had already
	 * clicked on to start the next text. Shown read-only at the same spot. */
	pending = $state<{ id: number; text: string; style: string }[]>([]);
	private pendingSeq = 0;
	/** > 0 while a text commit is writing its layer (see persist). */
	private committing = 0;
	readonly view: CanvasView;

	constructor(view: CanvasView) {
		this.view = view;
	}

	/** Syncs the text style controls (and fg colour) from stored content. */
	private applyStyle(t: TextContent): void {
		textFontFamily.set(t.family || 'Arial');
		textFontSize.set(Math.max(8, Math.min(200, Math.round(t.size) || 24)));
		textBold.set(t.bold);
		textItalic.set(t.italic);
		textUnderline.set(t.underline);
		textStrike.set(t.strike);
		textAlign.set(t.align);
		foregroundColor.set({ ...t.color });
	}

	open(e: PointerEvent): void {
		const doc = documentRegistry.active;
		if (!doc) return;
		if (this.draft) void this.commit();
		const sp = this.view.screenPoint(e);
		const img = this.view.imageFromScreen(sp);
		// Edit the active text layer when the click lands inside its text
		// box, otherwise start a fresh draft (new text layer on commit).
		let layerId: string | null = null;
		let ax = Math.round(img.x);
		let ay = Math.round(img.y);
		const active = doc.activeLayer;
		const t = active?.kind === 'text' ? active.text : undefined;
		if (active && t) {
			const tol = 8 / Math.max(doc.view.zoom, 0.01);
			if (img.x >= t.x - tol && img.y >= t.y - tol && img.x <= t.x + t.width + tol && img.y <= t.y + t.height + tol) {
				layerId = active.id;
				this.applyStyle(t);
				this.value = t.text;
				ax = t.x;
				ay = t.y;
			}
		}
		if (!layerId) this.value = '';
		this.draft = {
			imgX: ax,
			imgY: ay,
			layerId,
			ownerLayerId: doc.activeLayerId ?? null
		};
		if (get(isMobile)) this.openSheet();
		// focus after the overlay mounts
		else requestAnimationFrame(() => this.area?.focus());
	}

	/** Phone: opens the big text field for the open draft. */
	openSheet(): void {
		if (!this.draft) return;
		this.sheetStart = this.value;
		this.sheet = true;
	}

	/** Phone: Insert — the text goes into the field on the canvas (an empty
	 * one is dropped). The draft stays open there and can still be moved. */
	sheetInsert(): void {
		this.sheet = false;
		if (!this.value.trim()) this.cancel();
	}

	/** Phone: Discard — back to the text the big field opened with. */
	sheetDiscard(): void {
		this.value = this.sheetStart;
		this.sheet = false;
		if (!this.value.trim()) this.cancel();
	}

	/** `activate` false keeps the active layer as it is (used when the user
	 * selected another layer while the draft was open). */
	async commit(activate = true): Promise<void> {
		const draft = this.draft;
		// Capture synchronously — the commit awaits font loading, during which
		// a new draft may already reset these.
		const text = this.value;
		const layerId = draft?.layerId ?? null;
		const ghostStyle = this.area?.getAttribute('style') ?? '';
		this.draft = null;
		this.sheet = false;
		this.value = '';
		if (!draft) return;
		if (!text.trim()) return;
		const pendingId = ++this.pendingSeq;
		this.pending = [...this.pending, { id: pendingId, text, style: ghostStyle }];
		try {
			await this.persist(draft, text, layerId, activate);
		} finally {
			this.pending = this.pending.filter((p) => p.id !== pendingId);
		}
	}

	private async persist(
		draft: { imgX: number; imgY: number },
		text: string,
		layerId: string | null,
		activate: boolean
	): Promise<void> {
		const family = get(textFontFamily);
		const size = get(textFontSize);
		const bold = get(textBold);
		const italic = get(textItalic);
		try {
			// Wait (bounded) for the real font — otherwise canvas falls back.
			await withTimeout(ensureSystemFontLoaded(family, { bold, italic }), 5000, false);
			try {
				await withTimeout(
					document.fonts.load(`${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px "${family}"`, text),
					3000,
					[]
				);
			} catch {
				/* fall back to whatever is available */
			}
			// The commit itself may activate its new layer; that is not the user
			// picking another layer, so the listener must not close a draft that
			// was opened meanwhile — it adopts the new active layer instead.
			this.committing++;
			let ok = false;
			try {
				ok = persistTextDraft(
					{
						x: draft.imgX,
						y: draft.imgY,
						text,
						family,
						size,
						bold,
						italic,
						underline: get(textUnderline),
						strike: get(textStrike),
						align: get(textAlign),
						color: get(foregroundColor)
					},
					layerId,
					activate
				);
			} finally {
				this.committing--;
			}
			if (this.draft) this.draft.ownerLayerId = documentRegistry.active?.activeLayerId ?? null;
			if (!ok) showNotice(m.could_not_commit_text(), 'error');
		} catch (err) {
			console.error('[text] commit failed', err);
			showNotice(m.could_not_commit_text(), 'error');
		}
	}

	cancel(): void {
		this.draft = null;
		this.sheet = false;
		this.value = '';
	}

	/** Drags the uncommitted text draft by its nub (Paint.NET behaviour). */
	dragHandle(e: PointerEvent): void {
		if (!this.draft) return;
		e.preventDefault();
		e.stopPropagation();
		const nub = e.currentTarget as HTMLElement;
		this.view.capturePointer(e, nub);
		const move = (ev: PointerEvent) => {
			if (!this.draft) return;
			const rect = this.view.element().getBoundingClientRect();
			const doc = documentRegistry.active;
			// Same 1px snap as on placement: free dragging, pixel-exact land.
			const imgX = doc ? Math.round((ev.clientX - rect.left - doc.view.panX) / doc.view.zoom) : this.draft.imgX;
			const imgY = doc ? Math.round((ev.clientY - rect.top - doc.view.panY) / doc.view.zoom) : this.draft.imgY;
			this.draft.imgX = imgX;
			this.draft.imgY = imgY;
		};
		const up = () => {
			nub.removeEventListener('pointermove', move as EventListener);
			nub.removeEventListener('pointerup', up);
			nub.removeEventListener('pointercancel', up);
			// refocus so typing can continue right away (not on a phone: the
			// canvas field there only shows the text)
			if (!get(isMobile)) requestAnimationFrame(() => this.area?.focus());
		};
		nub.addEventListener('pointermove', move as EventListener);
		nub.addEventListener('pointerup', up);
		nub.addEventListener('pointercancel', up);
	}

	/** The document changed. Another layer was selected (layers panel) while a
	 * draft is open: keep the typed text (an empty draft is dropped) and leave
	 * the clicked layer selected — its text frame then shows. */
	layersChanged(): void {
		const doc = documentRegistry.active;
		if (this.draft && doc && this.committing === 0 && doc.activeLayerId !== this.draft.ownerLayerId) void this.commit(false);
	}
}
