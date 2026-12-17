<script lang="ts">
	// Layer: components. File ▸ Settings ▸ Shortcuts: every command with its
	// keys; click the keys and press new ones.
	import { m } from '../../i18n';
	import { onMount } from 'svelte';
	import { commands, type CommandDef } from '../../services/commandRegistry';
	import { assignShortcut, hasCustomShortcuts, isCustomShortcut, keymapVersion, resetAllShortcuts, resetShortcut, showKeys } from '../../services/keymap';
	import { comboFromEvent, isAssignable } from '../../core/keys';
	import { loadEffects } from '../../effects';

	const GROUPS: [prefix: string, title: string][] = [
		['tools', m.tools()],
		['file', m.file()],
		['edit', m.edit()],
		['view', m.view()],
		['image', m.image()],
		['layers', m.layers_2()],
		['adjustments', m.adjustments()],
		['effects', m.adjustments_and_effects_with_a_window()],
		['ai', m.ai()]
	];

	let search = $state('');
	/** The command waiting for its new keys. */
	let recording = $state<string | null>(null);
	let note = $state('');
	/** Effects register their commands when the catalog arrives. */
	let loaded = $state(0);

	onMount(() => {
		void loadEffects().then(() => loaded++);
	});

	const name = (def: CommandDef) => def.label.replace(/…$/, '');
	const groups = $derived.by(() => {
		void loaded;
		void $keymapVersion;
		const find = search.trim().toLowerCase();
		const all = commands.all().map((def) => ({ id: def.id, name: name(def), keys: commands.shortcut(def.id) ?? '', own: isCustomShortcut(def.id) }));
		return GROUPS.map(([prefix, title]) => ({
			title,
			rows: all.filter((c) => c.id.startsWith(prefix + '.') && (!find || c.name.toLowerCase().includes(find) || c.keys.toLowerCase().includes(find)))
		})).filter((g) => g.rows.length);
	});
	const changed = $derived.by(() => {
		void $keymapVersion;
		return hasCustomShortcuts();
	});

	// Capture phase: the keys being recorded must not run a command, and Escape
	// must not close the window.
	function onKey(e: KeyboardEvent): void {
		if (!recording) return;
		e.preventDefault();
		e.stopImmediatePropagation();
		const combo = comboFromEvent(e);
		if (!combo) return;
		const id = recording;
		if (combo === 'escape') {
			recording = null;
			note = '';
			return;
		}
		if (!isAssignable(combo)) {
			note = m.has_a_fixed_use_press_other_keys({ combo: showKeys(combo) });
			return;
		}
		recording = null;
		const other = assignShortcut(id, combo);
		note = other ? m.no_longer_runs({ combo: showKeys(combo), other: name(other) }) : '';
	}

	function record(id: string): void {
		recording = recording === id ? null : id;
		note = '';
	}
	function clear(id: string): void {
		assignShortcut(id, '');
		recording = null;
		note = '';
	}
</script>

<svelte:window onkeydowncapture={onKey} />

<div class="sc-head">
	<input type="search" class="sc-search" placeholder={m.search_commands_or_keys()} aria-label={m.search_commands_or_keys()} bind:value={search} onfocus={() => (recording = null)} />
	<button type="button" class="mini-btn" disabled={!changed} onclick={() => { resetAllShortcuts(); note = ''; }}>{m.reset_all()}</button>
</div>
<p class="sc-note" aria-live="polite">{note || m.click_a_shortcut_then_press_the_new_keys()}</p>

<div class="sc-list">
	{#each groups as group (group.title)}
		<h3>{group.title}</h3>
		<ul>
			{#each group.rows as row (row.id)}
				<li>
					<span class="sc-name">{row.name}</span>
					{#if row.own}
						<button type="button" class="sc-small" title={m.back_to_the_default_keys()} aria-label={m.reset({ name: row.name })} onclick={() => { resetShortcut(row.id); note = ''; }}>↺</button>
					{/if}
					{#if row.keys}
						<button type="button" class="sc-small" title={m.remove_the_shortcut()} aria-label={m.remove_the_shortcut_of({ row: row.name })} onclick={() => clear(row.id)}>×</button>
					{/if}
					<button type="button" class="sc-keys" class:rec={recording === row.id} class:own={row.own} aria-label={m.shortcut_of({ row: row.name, keys: row.keys || m.no_keys() })} onclick={() => record(row.id)}>
						{recording === row.id ? m.press_keys() : row.keys || '—'}
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="sc-none">{m.no_command_found()}</p>
	{/each}
</div>

<style>
	.sc-head {
		display: flex;
		gap: 8px;
	}
	.sc-search {
		flex: 1 1 auto;
		min-width: 0;
		padding: 5px 9px;
		border: 1px solid rgba(0, 0, 0, 0.7);
		border-radius: 6px;
		background: #0d0f11;
		color: #e7e9ee;
		font: inherit;
	}
	.sc-note {
		margin: 7px 0;
		font-size: 11px;
		color: #9aa0aa;
	}
	.sc-list {
		height: 370px;
		overflow-y: auto;
		padding-right: 6px;
	}
	h3 {
		margin: 12px 0 4px;
		font-size: 11px;
		font-weight: 600;
		color: #8d929c;
	}
	h3:first-child {
		margin-top: 0;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 2px 0 2px 6px;
		border-radius: 4px;
	}
	li:hover {
		background: rgba(255, 255, 255, 0.04);
	}
	.sc-name {
		flex: 1 1 auto;
	}
	.sc-small {
		width: 22px;
		height: 22px;
		border: 0;
		border-radius: 4px;
		background: transparent;
		color: #8d929c;
		cursor: pointer;
	}
	.sc-small:hover {
		background: rgba(255, 255, 255, 0.1);
		color: #fff;
	}
	.sc-keys {
		min-width: 112px;
		padding: 3px 8px;
		border: 1px solid rgba(0, 0, 0, 0.7);
		border-radius: 5px;
		background: #1b1e22;
		color: #c9ccd3;
		font: inherit;
		font-size: 11.5px;
		cursor: pointer;
	}
	.sc-keys.own {
		color: var(--accent-text);
	}
	.sc-keys:hover,
	.sc-keys.rec {
		border-color: var(--accent-text);
		color: #fff;
	}
	.sc-none {
		color: #7d828c;
	}
</style>
