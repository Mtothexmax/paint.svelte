<script lang="ts">
	// Layer: components/mobile. The whole menubar as one touch list with a
	// search over every command (File … Effects, including the AI tools).
	// Item ids are command ids; picking one runs it and closes the sheet.
	import { MENUS, ADJUSTMENT_GROUPS, type MenuEntry } from '../../services/menuService';
	import { commands } from '../../services/commandRegistry';
	import { effects, effectMenusWithEntries } from '../../effects';
	import { closeMobileSheet } from '../../state/mobile';

	interface Item {
		id: string;
		label: string;
		icon: string;
	}
	interface Group {
		label: string | null;
		items: Item[];
	}
	interface Section {
		label: string;
		groups: Group[];
	}

	const ICONS: Record<string, string> = {
		'file.new': '🖼️',
		'file.newFromClipboard': '📋',
		'file.open': '📂',
		'file.save': '💾',
		'file.saveJpg': '💾',
		'file.copyImage': '📋',
		'file.close': '✖️',
		'view.zoomIn': '🔍',
		'view.zoomOut': '🔎',
		'view.actualSize': '⛶',
		'view.fitWindow': '⤢',
		'view.checkerDark': '◑',
		'edit.undo': '↩️',
		'edit.redo': '↪️',
		'edit.cut': '✂️',
		'edit.copy': '📄',
		'edit.paste': '📋',
		'edit.selectAll': '⌗',
		'edit.deselect': '✕',
		'edit.invertSelection': '⇄',
		'edit.delete': '⌫',
		'layers.add': '➕',
		'layers.duplicate': '⧉',
		'layers.delete': '🗑️',
		'layers.opacity': '◐',
		'image.resize': '📐',
		'image.canvasSize': '⬜',
		'image.cropToSelection': '✂️',
		'image.flatten': '▤',
		...Object.fromEntries(effects.map((e) => [`effects.${e.id}`, e.icon ?? '✨']))
	};

	function item(id: string, icon?: string, label?: string): Item {
		return { id, label: label ?? commands.label(id) ?? id, icon: icon ?? ICONS[id] ?? '•' };
	}

	function entriesToGroups(entries: MenuEntry[]): Group[] {
		const plain: Item[] = [];
		const groups: Group[] = [];
		for (const e of entries) {
			if (e.type === 'command') plain.push(item(e.commandId));
			else if (e.type === 'split') for (const p of e.parts) plain.push(item(p.commandId));
			else if (e.type === 'submenu') {
				groups.push({
					label: e.label,
					items: e.entries.filter((s) => s.type === 'command').map((s) => item((s as { commandId: string }).commandId))
				});
			}
		}
		return [{ label: null, items: plain }, ...groups].filter((g) => g.items.length);
	}

	/** Built once per open (labels come from the command registry). */
	const sections: Section[] = MENUS.map((m) => {
		if (m.label === 'Adjustments') {
			return {
				label: m.label,
				groups: ADJUSTMENT_GROUPS.map((g) => ({
					label: g.label,
					items: g.effects.map((e) => item(e.id, e.icon, commands.label(e.id) || e.label))
				}))
			};
		}
		if (m.label === 'Effects') {
			return {
				label: m.label,
				groups: effectMenusWithEntries.map((g) => ({
					label: g.label,
					items: g.effects.map((e) => item(`effects.${e.id}`, e.icon))
				}))
			};
		}
		return { label: m.label, groups: entriesToGroups(m.entries) };
	});

	let query = $state('');
	let section = $state<string>('All');
	/** Effect sub-groups are collapsed in the full list (there are many). */
	let expanded = $state<Record<string, boolean>>({});

	const results = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return null;
		const out: { where: string; item: Item }[] = [];
		for (const s of sections)
			for (const g of s.groups)
				for (const it of g.items)
					if (it.label.toLowerCase().includes(q))
						out.push({ where: g.label ? `${s.label} · ${g.label}` : s.label, item: it });
		return out;
	});

	const shown = $derived(section === 'All' ? sections : sections.filter((s) => s.label === section));

	function pick(id: string) {
		closeMobileSheet();
		if (commands.isEnabled(id)) commands.run(id);
	}
</script>

<input
	class="m-search"
	type="search"
	placeholder="Search commands … (e.g. “shadow”)"
	autocomplete="off"
	spellcheck={false}
	bind:value={query}
/>

{#if results}
	{#each results as r (r.item.id + r.where)}
		<button class="m-row" disabled={!commands.isEnabled(r.item.id)} onclick={() => pick(r.item.id)}>
			<span class="m-row-ic">{r.item.icon}</span>
			<span class="m-row-text">{r.item.label}<small>{r.where}</small></span>
		</button>
	{/each}
	{#if !results.length}<p class="m-empty">Nothing matches “{query.trim()}”.</p>{/if}
{:else}
	<div class="m-chips">
		{#each ['All', ...sections.map((s) => s.label)] as label (label)}
			<button class="m-chip" class:on={section === label} onclick={() => (section = label)}>{label}</button>
		{/each}
	</div>
	{#each shown as s (s.label)}
		{#each s.groups as g (g.label ?? '')}
			{@const key = `${s.label}/${g.label}`}
			{@const collapsible = s.label === 'Effects' && section === 'All'}
			{#if g.label}
				{#if collapsible}
					<button class="m-group m-group-btn" onclick={() => (expanded = { ...expanded, [key]: !expanded[key] })}>
						{s.label} · {g.label}<span>{expanded[key] ? '▾' : '▸'}</span>
					</button>
				{:else}
					<div class="m-group">{s.label} · {g.label}</div>
				{/if}
			{:else}
				<div class="m-group">{s.label}</div>
			{/if}
			{#if !collapsible || expanded[key]}
				{#each g.items as it (it.id)}
					<button class="m-row" disabled={!commands.isEnabled(it.id)} onclick={() => pick(it.id)}>
						<span class="m-row-ic">{it.icon}</span>
						<span class="m-row-text">{it.label}</span>
						{#if commands.shortcut(it.id)}<span class="m-row-hint">{commands.shortcut(it.id)}</span>{/if}
					</button>
				{/each}
			{/if}
		{/each}
	{/each}
{/if}
