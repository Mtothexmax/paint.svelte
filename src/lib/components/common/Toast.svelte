<script lang="ts">
	// Layer: components/common. Floating, click-through hint at the top of the
	// window (see showToast). It never blocks input and fades out by itself.
	import { fade, fly } from 'svelte/transition';
	import { toast } from '../../state/ui';
</script>

{#if $toast}
	{#key $toast.id}
		<div class="toast" role="status" aria-live="polite" in:fly={{ y: -8, duration: 160 }} out:fade={{ duration: 250 }}>
			{$toast.text}
		</div>
	{/key}
{/if}

<style>
	.toast {
		position: fixed;
		left: 50%;
		top: 76px;
		transform: translateX(-50%);
		z-index: 1500;
		max-width: min(90vw, 460px);
		padding: 9px 16px;
		border-radius: 8px;
		background: rgba(24, 26, 30, 0.94);
		border: 1px solid rgb(var(--accent-ring-rgb) / 0.45);
		box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
		color: #eef1f6;
		font-size: 13px;
		font-weight: 500;
		text-align: center;
		pointer-events: none;
		user-select: none;
	}
</style>
