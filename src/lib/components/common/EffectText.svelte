<script lang="ts">
	import './EffectSelect.css';
	// Layer: components. A text field for effect UIs whose param has
	// kind === 'text' (plugins). The only param that stores a string in the
	// otherwise numeric settings — hence the cast on the way in and out.
	interface Props {
		label: string;
		value: number;
		oninput?: () => void;
	}
	let { label, value = $bindable(), oninput }: Props = $props();

	function changed(e: Event): void {
		value = (e.currentTarget as HTMLInputElement).value as unknown as number;
		oninput?.();
	}
</script>

<label class="fsel">
	{#if label}<span class="fsel-label">{label}</span>{/if}
	<span class="fsel-row">
		<input class="fsel-input" type="text" maxlength="4096" aria-label={label || 'Text'} value={String(value ?? '')} oninput={changed} />
	</span>
</label>
