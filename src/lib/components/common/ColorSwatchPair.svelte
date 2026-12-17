<script lang="ts">
	// Layer: components/common. The foreground/background colour pair as two
	// overlapping squares (foreground top-left, background bottom-right). Each
	// square is its own button. Shared by the phone tool bar (opens the
	// picker for the tapped slot) and the colour picker's header (switches
	// the slot being edited; the active one is ringed) — so the picker shows
	// the very element that was tapped to open it.
	import { m } from '../../i18n';
	import { rgbaToCss } from '../../core/color';
	import { foregroundColor, backgroundColor, type ColorTarget } from '../../state/ui';

	interface Props {
		/** Slot currently being edited (ringed), or null. */
		active?: ColorTarget | null;
		/** Edge length of the whole pair in px. */
		size?: number;
		onpick: (slot: ColorTarget) => void;
	}
	let { active = null, size = 50, onpick }: Props = $props();

	const square = $derived(Math.round(size * 0.62));
</script>

<span class="csp" style="width:{size}px; height:{size}px; --sq:{square}px;">
	<button
		type="button"
		class="csp-sq csp-bg"
		class:on={active === 'bg'}
		style="background:{rgbaToCss($backgroundColor)}"
		aria-label={m.background_colour()}
		aria-pressed={active === 'bg'}
		title={m.background_colour()}
		onclick={() => onpick('bg')}
	></button>
	<button
		type="button"
		class="csp-sq csp-fg"
		class:on={active === 'fg'}
		style="background:{rgbaToCss($foregroundColor)}"
		aria-label={m.foreground_colour()}
		aria-pressed={active === 'fg'}
		title={m.foreground_colour()}
		onclick={() => onpick('fg')}
	></button>
</span>

<style>
	.csp {
		position: relative;
		display: inline-block;
		flex: none;
	}
	.csp-sq {
		position: absolute;
		width: var(--sq);
		height: var(--sq);
		padding: 0;
		border-radius: 8px;
		border: 2px solid #fff;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
		cursor: pointer;
	}
	.csp-fg {
		left: 0;
		top: 0;
		z-index: 1;
	}
	.csp-bg {
		right: 0;
		bottom: 0;
	}
	/* The slot being edited: accent ring, and brought to the front so the
	   background square is fully visible while it is the one being edited. */
	.csp-sq.on {
		z-index: 2;
		box-shadow:
			0 0 0 2px var(--accent),
			0 0 0 5px color-mix(in srgb, var(--accent) 35%, transparent),
			0 1px 4px rgba(0, 0, 0, 0.6);
	}
</style>
