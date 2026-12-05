<script lang="ts">
	// Layer: components/common. One segment of a segmented control (`.seg`)
	// in the tool options bar. Icon and label are separate elements so ONE
	// markup serves both layouts purely through CSS:
	//  - desktop: a compact row, icon + label side by side (as before);
	//  - phone (.mobile-shell): a square touch tile, icon on top, small label
	//    underneath (see mobile.css "tool option tiles").
	interface Props {
		on: boolean;
		/** Emoji / glyph shown as the icon. */
		icon?: string;
		/** Image icon (wins over `icon`). */
		img?: string;
		imgClass?: string;
		label?: string;
		title?: string;
		ariaLabel?: string;
		/** Inline style for the label (e.g. bold / italic for B / I). */
		labelStyle?: string;
		onclick: () => void;
	}
	let { on, icon, img, imgClass = '', label, title, ariaLabel, labelStyle, onclick }: Props = $props();
</script>

<button
	type="button"
	class="seg-btn"
	class:on
	class:text-only={!icon && !img}
	{title}
	aria-label={ariaLabel ?? (label ? undefined : title)}
	aria-pressed={on}
	{onclick}
>
	{#if img}
		<img class="seg-ic-img {imgClass}" src={img} alt="" draggable="false" />
	{:else if icon}
		<span class="seg-ic" aria-hidden="true">{icon}</span>
	{/if}
	{#if label}<span class="seg-label" style={labelStyle}>{label}</span>{/if}
</button>
