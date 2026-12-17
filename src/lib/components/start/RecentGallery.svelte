<script lang="ts">
	// Layer: components/start. Desktop app: the recently opened / saved
	// images as a thumbnail gallery on the start screen. The header folds it
	// away (remembered); File ▸ Settings can hide it entirely. A file that no
	// longer exists is dropped from the list when clicked.
	import { m } from '../../i18n';
	import { openFromPicker, openPaths } from '../../services/fileService';
	import { dirName, pathExists } from '../../platform/desktopFiles';
	import { showToast } from '../../state/ui';
	import {
		recentImages,
		recentCollapsed,
		recentNamesOnly,
		forgetRecent,
		clearRecent,
		type RecentImage
	} from '../../state/recent';
	import FolderIcon from '@material-symbols/svg-400/rounded/folder_open.svg';
	import GridIcon from '@material-symbols/svg-400/rounded/grid_view.svg';
	import ListIcon from '@material-symbols/svg-400/rounded/view_list.svg';

	interface Props {
		/** Shown inside File ▸ Open Recent: always expanded (no fold toggle),
		 * and `onDone` closes the menu after opening something. */
		inMenu?: boolean;
		onDone?: () => void;
	}
	let { inMenu = false, onDone }: Props = $props();
	const collapsed = $derived(!inMenu && $recentCollapsed);

	/** Open dialog started in the folder of `item`. */
	function browseFolder(item: RecentImage): void {
		onDone?.();
		openFromPicker(dirName(item.path));
	}

	async function open(item: RecentImage): Promise<void> {
		if (!(await pathExists(item.path))) {
			forgetRecent(item.path);
			showToast(m.no_longer_exists_removed_from_the_list({ item: item.name }));
			return;
		}
		onDone?.();
		await openPaths([item.path]);
	}
</script>

{#if $recentImages.length > 0}
	<section class="rg" class:rg-menu={inMenu} aria-label={m.recent_images()}>
		<div class="rg-head">
			{#if inMenu}
				<span class="rg-toggle rg-title">{m.recent_images()} <span class="rg-count">{$recentImages.length}</span></span>
			{:else}
				<button
					type="button"
					class="rg-toggle"
					aria-expanded={!$recentCollapsed}
					onclick={() => recentCollapsed.set(!$recentCollapsed)}
				>
					<span class="rg-chevron" class:closed={$recentCollapsed} aria-hidden="true">▾</span>
					{m.recent_images()}
					<span class="rg-count">{$recentImages.length}</span>
				</button>
			{/if}
			{#if !collapsed}
				<span class="rg-tools">
					<button
						type="button"
						class="rg-view"
						class:on={!$recentNamesOnly}
						title={m.show_thumbnails()}
						aria-label={m.show_thumbnails()}
						aria-pressed={!$recentNamesOnly}
						onclick={() => recentNamesOnly.set(false)}><img src={GridIcon} alt="" draggable="false" /></button
					>
					<button
						type="button"
						class="rg-view"
						class:on={$recentNamesOnly}
						title={m.show_names_only()}
						aria-label={m.show_names_only()}
						aria-pressed={$recentNamesOnly}
						onclick={() => recentNamesOnly.set(true)}><img src={ListIcon} alt="" draggable="false" /></button
					>
					<button type="button" class="rg-clear" title={m.remove_all_images_from_this_list_the_files()} onclick={clearRecent}>
						{m.clear_list()}
					</button>
				</span>
			{/if}
		</div>
		{#if !collapsed && $recentNamesOnly}
			<ul class="rg-list">
				{#each $recentImages as item (item.path)}
					<li class="rg-row">
						<button type="button" class="rg-row-open" title={item.path} onclick={() => void open(item)}>
							<span class="rg-row-name">{item.name}</span>
							<span class="rg-row-dir">{dirName(item.path) ?? ''}</span>
						</button>
						<button
							type="button"
							class="rg-folder"
							title={m.open_in_this_images_folder()}
							aria-label={m.browse_the_folder_of({ item: item.name })}
							onclick={() => browseFolder(item)}><img src={FolderIcon} alt="" draggable="false" /></button
						>
						<button
							type="button"
							class="rg-row-remove"
							title={m.remove_from_the_list_the_file_stays()}
							aria-label={m.remove_from_the_list({ item: item.name })}
							onclick={() => forgetRecent(item.path)}>×</button
						>
					</li>
				{/each}
			</ul>
		{:else if !collapsed}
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
							class="rg-folder rg-folder-on-thumb"
							title={m.open_in_this_images_folder()}
							aria-label={m.browse_the_folder_of({ item: item.name })}
							onclick={() => browseFolder(item)}><img src={FolderIcon} alt="" draggable="false" /></button
						>
						<button
							type="button"
							class="rg-remove"
							title={m.remove_from_the_list_the_file_stays()}
							aria-label={m.remove_from_the_list({ item: item.name })}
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
	.rg-title {
		cursor: default;
	}
	.rg-menu .rg-grid,
	.rg-menu .rg-list {
		max-height: 60vh;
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
	.rg-tools {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.rg-view,
	.rg-folder {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 22px;
		padding: 0;
		border: 1px solid transparent;
		border-radius: 5px;
		background: transparent;
		cursor: pointer;
	}
	.rg-view img,
	.rg-folder img {
		width: 15px;
		height: 15px;
		filter: invert(0.88);
		opacity: 0.65;
		pointer-events: none;
	}
	.rg-view:hover img,
	.rg-view.on img,
	.rg-folder:hover img {
		opacity: 1;
	}
	.rg-view.on {
		border-color: var(--line);
		background: rgba(255, 255, 255, 0.06);
	}
	.rg-folder:hover {
		background: rgba(255, 255, 255, 0.1);
	}
	.rg-folder-on-thumb {
		position: absolute;
		top: 10px;
		left: 10px;
		background: rgba(0, 0, 0, 0.55);
	}
	.rg-folder-on-thumb:hover {
		background: rgba(0, 0, 0, 0.8);
	}
	.rg-list {
		list-style: none;
		margin: 8px 0 0;
		padding: 0;
		max-height: 34vh;
		overflow-y: auto;
	}
	.rg-row {
		display: flex;
		align-items: center;
		gap: 4px;
		border-radius: 6px;
	}
	.rg-row:hover {
		background: rgba(255, 255, 255, 0.04);
	}
	.rg-row-open {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: 10px;
		padding: 5px 8px;
		border: 0;
		background: transparent;
		cursor: pointer;
		font: inherit;
		text-align: left;
	}
	.rg-row-name {
		flex: 0 1 auto;
		min-width: 0;
		font-size: 12.5px;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.rg-row-dir {
		flex: 1 1 auto;
		min-width: 0;
		font-size: 11px;
		color: var(--text-faint);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.rg-row-remove {
		width: 22px;
		height: 22px;
		border: 0;
		border-radius: 11px;
		background: transparent;
		color: var(--text-faint);
		font-size: 14px;
		cursor: pointer;
		opacity: 0;
	}
	.rg-row:hover .rg-row-remove,
	.rg-row-remove:focus-visible {
		opacity: 1;
	}
	.rg-row-remove:hover {
		color: var(--text);
		background: rgba(255, 255, 255, 0.1);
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
