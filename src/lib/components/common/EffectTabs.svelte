<script lang="ts">
	// Layer: components. A row of tabs for an effect param with kind === 'tabs'
	// (a mode switch, e.g. the segmentation method). Stores the picked option's
	// numeric value in the setting, like EffectSelect.
	interface Props {
		label: string;
		value: number;
		options: { value: number; label: string; title?: string }[];
		oninput?: () => void;
	}
	let { label, value = $bindable(), options, oninput }: Props = $props();

	function pick(v: number): void {
		if (v === value) return;
		value = v;
		oninput?.();
	}
</script>

<div class="ftabs" role="tablist" aria-label={label}>
	{#each options as o (o.value)}
		<button
			type="button"
			role="tab"
			class="ftab"
			class:on={o.value === value}
			aria-selected={o.value === value}
			title={o.title ?? o.label}
			onclick={() => pick(o.value)}>{o.label}</button
		>
	{/each}
</div>

<style>
	.ftabs {
		display: flex;
		gap: 2px;
		padding: 2px;
		margin: 0 0 10px;
		border-radius: 6px;
		background: var(--well);
		border: 1px solid var(--border);
	}
	/* Width follows the label (spare room shared out), so short and long
	   names both fit before anything has to be ellipsised. */
	.ftab {
		flex: 1 1 auto;
		min-width: 0;
		padding: 5px 4px;
		border: none;
		border-radius: 4px;
		background: transparent;
		color: var(--text-dim);
		font: inherit;
		font-size: 12px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: pointer;
	}
	.ftab:hover {
		color: var(--text);
		background: rgba(255, 255, 255, 0.06);
	}
	.ftab.on {
		background: var(--accent-soft);
		color: var(--text);
		box-shadow: inset 0 0 0 1px var(--accent);
	}
</style>
