<script lang="ts">
	// Layer: components/start. Desktop app: the recently opened / saved
	// images as a thumbnail gallery on the start screen. The header folds it
	// away (remembered); File ▸ Settings can hide it entirely. A file that no
	// longer exists is dropped from the list when clicked.
	import { openPaths } from '../../services/fileService';
	import { pathExists } from '../../platform/desktopFiles';
	import { showToast } from '../../state/ui';
	import { recentImages, recentCollapsed, forgetRecent, clearRecent, type RecentImage } from '../../state/recent';

	async function open(item: RecentImage): Promise<void> {
		if (!(await pathExists(item.path))) {
			forgetRecent(item.path);
			showToast(`“${item.name}” no longer exists — removed from the list.`);
			return;
		}
		await openPaths([item.path]);
	}
</script>

{#if $recentImages.length > 0}
	<section class="rg" aria-label="Recent images">
		<div class="rg-head">
			<button
				type="button"
				class="rg-toggle"
				aria-expanded={!$recentCollapsed}
				onclick={() => recentCollapsed.set(!$recentCollapsed)}
			>
				<span class="rg-chevron" class:closed={$recentCollapsed} aria-hidden="true">▾</span>
				Recent images
				<span class="rg-count">{$recentImages.length}</span>
			</button>
			{#if !$recentCollapsed}
				<button type="button" class="rg-clear" title="Remove all images from this list (the files stay)" onclick={clearRecent}>
					Clear list
				</button>
			{/if}
		</div>
		{#if !$recentCollapsed}
			<ul class="rg-grid">
				{#each $recentImages as item (item.path)}
					<li class="rg-item">
						<button type="button" class="rg-open" title={item.path} onclick={() => void open(item)}>
							<span class="rg-thumb">
								{#if item.thumb}<img src={item.thumb} alt="" draggable="false" />{:else}<span class="rg-none">🖼️</span>{/if}
							</span>
							<span class="rg-name">{item.name}</span>
						</button>
						<button
							type="button"
							class="rg-remove"
							title="Remove from the list (the file stays)"
							aria-label="Remove {item.name} from the list"
							onclick={() => forgetRecent(item.path)}>×</button
						>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.rg {
		width: 100%;
		max-width: 860px;
		-webkit-user-select: none;
		user-select: none;
	}
	.rg-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid var(--line);
		padding-bottom: 6px;
	}
	.rg-toggle,
	.rg-clear {
		background: none;
		border: 0;
		padding: 2px 4px;
		font: inherit;
		cursor: pointer;
	}
	.rg-toggle {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
	}
	.rg-chevron {
		display: inline-block;
		transition: transform 120ms ease;
	}
	.rg-chevron.closed {
		transform: rotate(-90deg);
	}
	.rg-count {
		font-weight: 500;
		font-size: 11px;
		color: var(--text-faint);
	}
	.rg-clear {
		font-size: 11px;
		color: var(--text-faint);
	}
	.rg-clear:hover {
		color: var(--text);
	}
	.rg-grid {
		list-style: none;
		margin: 10px 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
		gap: 10px;
		max-height: 34vh;
		overflow-y: auto;
	}
	.rg-item {
		position: relative;
	}
	.rg-open {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 6px;
		border-radius: 7px;
		border: 1px solid transparent;
		background: transparent;
		cursor: pointer;
		font: inherit;
	}
	.rg-open:hover {
		border-color: var(--line);
		background: rgba(255, 255, 255, 0.04);
	}
	.rg-thumb {
		display: flex;
		align-items: center;
		justify-content: center;
		aspect-ratio: 4 / 3;
		border-radius: 5px;
		overflow: hidden;
		background: #22252b;
	}
	.rg-thumb img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
	}
	.rg-none {
		font-size: 26px;
	}
	.rg-name {
		font-size: 11.5px;
		color: var(--text-dim);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.rg-remove {
		position: absolute;
		top: 2px;
		right: 2px;
		width: 20px;
		height: 20px;
		border-radius: 10px;
		border: 0;
		background: rgba(0, 0, 0, 0.6);
		color: #fff;
		font-size: 13px;
		line-height: 20px;
		cursor: pointer;
		opacity: 0;
		transition: opacity 100ms;
	}
	.rg-item:hover .rg-remove,
	.rg-remove:focus-visible {
		opacity: 1;
	}
</style>
