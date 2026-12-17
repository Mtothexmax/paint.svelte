<script lang="ts">
	// Layer: components/mobile. The whole menubar as an app-icon grid with a
	// search over every command (File … Effects, including the AI tools).
	// The search field lives in the sheet head (MobileSheets) and is bound in
	// via `query`. Item ids are command ids; picking one runs it and closes
	// the sheet.
	import { menus, adjustmentGroups, type MenuEntry } from '../../services/menuService';
	import { commands } from '../../services/commandRegistry';
	import { commandIcons } from '../../services/commandIcons';
	import { effectCatalog } from '../../effects';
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

	const icons = $derived(commandIcons($effectCatalog));

	function item(id: string, icon?: string, label?: string): Item {
		return { id, label: label ?? commands.label(id) ?? id, icon: icon ?? icons[id] ?? '•' };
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

	/** Rebuilt when the (lazy) effect catalog arrives; labels come from the
	 * command registry. */
	const allSections: Section[] = $derived($menus.map((m) => {
		if (m.label === 'Adjustments') {
			return {
				label: m.label,
				groups: $adjustmentGroups.map((g) => ({
					label: g.label,
					items: g.effects.map((e) => item(e.id, e.icon, commands.label(e.id) || e.label))
				}))
			};
		}
		if (m.label === 'Effects') {
			return {
				label: m.label,
				groups: ($effectCatalog?.effectMenusWithEntries ?? []).map((g) => ({
					label: g.label,
					items: g.effects.map((e) => item(`effects.${e.id}`, e.icon))
				}))
			};
		}
		return { label: m.label, groups: entriesToGroups(m.entries) };
	}));

	interface Props {
		query?: string;
		/** Only effects and adjustments, with the effect groups (Blurs, Distort, …)
		 * as the categories. */
		effectsOnly?: boolean;
	}
	let { query = $bindable(''), effectsOnly = false }: Props = $props();

	const byLabel = (label: string) => allSections.filter((s) => s.label === label);
	const sections: Section[] = $derived(
		effectsOnly
			? [
					...byLabel('Effects').flatMap((s) =>
						s.groups.map((g) => ({ label: g.label ?? s.label, groups: [{ ...g, label: null }] }))
					),
					...byLabel('Adjustments')
				]
			: allSections
	);
	let section = $state<string>('All');
	/** Effect sub-groups start expanded; each can be folded away by tapping its heading. */
	let collapsed = $state<Record<string, boolean>>({});

	const results = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return null;
		const out: { where: string; item: Item }[] = [];
		const seen = new Set<string>(); // a command listed in two menus shows once
		for (const s of sections)
			for (const g of s.groups)
				for (const it of g.items)
					if (it.label.toLowerCase().includes(q) && !seen.has(it.id)) {
						seen.add(it.id);
						out.push({ where: g.label ? `${s.label} · ${g.label}` : s.label, item: it });
					}
		return out;
	});

	const shown = $derived(section === 'All' ? sections : sections.filter((s) => s.label === section));

	// --- swipe between categories -----------------------------------------
	// Horizontal swipe on the menu content: left → next category, right →
	// previous (All, File, View, …). Vertical scrolling is untouched; the chip
	// row keeps its own horizontal scroll.
	const order = $derived.by(() => {
		const labels = sections.map((x) => x.label);
		if (effectsOnly) return ['All', ...labels];
		// What a phone is used for most comes first.
		const first = ['Effects', 'Adjustments'].filter((l) => labels.includes(l));
		return ['All', ...first, ...labels.filter((l) => !first.includes(l))];
	});
	let slideDir = $state<0 | 1 | -1>(0);
	let chipsEl: HTMLDivElement | undefined = $state();
	let swipeStart: { x: number; y: number } | null = null;

	function goSection(label: string, dir: 1 | -1 | 0 = 0) {
		section = label;
		slideDir = dir;
		// keep the active chip visible
		queueMicrotask(() => {
			const chip = chipsEl?.querySelector('.m-chip.on') as HTMLElement | null;
			chip?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
		});
	}
	function onSwipeStart(e: TouchEvent) {
		if (e.touches.length !== 1 || (e.target as Element).closest('.m-chips, input, [role="slider"]')) {
			swipeStart = null;
			return;
		}
		swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
	}
	function onSwipeEnd(e: TouchEvent) {
		if (!swipeStart) return;
		const t = e.changedTouches[0];
		const dx = t.clientX - swipeStart.x;
		const dy = t.clientY - swipeStart.y;
		swipeStart = null;
		if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
		const i = order.indexOf(section);
		const next = dx < 0 ? i + 1 : i - 1;
		if (next < 0 || next >= order.length) return;
		goSection(order[next], dx < 0 ? 1 : -1);
	}

	/** Tile caption: menu labels without the trailing "…". */
	const caption = (label: string) => label.replace(/\s*…$/, '');

	function pick(id: string) {
		closeMobileSheet();
		if (commands.isEnabled(id)) commands.run(id);
	}
</script>

{#snippet tile(it: Item, where?: string)}
	<button
		class="m-tile"
		disabled={!commands.isEnabled(it.id)}
		title={where ? `${it.label} — ${where}` : it.label}
		onclick={() => pick(it.id)}
	>
		<span class="m-tile-ic">{it.icon}</span>
		<span class="m-tile-label">{caption(it.label)}</span>
	</button>
{/snippet}

{#if results}
	<div class="m-grid">
		{#each results as r (r.item.id + r.where)}
			{@render tile(r.item, r.where)}
		{/each}
	</div>
	{#if !results.length}<p class="m-empty">Nothing matches “{query.trim()}”.</p>{/if}
{:else}
	<div class="m-chips" bind:this={chipsEl}>
		{#each order as label (label)}
			<button
				class="m-chip"
				class:on={section === label}
				onclick={() => goSection(label, order.indexOf(label) > order.indexOf(section) ? 1 : -1)}>{label}</button
			>
		{/each}
	</div>
	<div class="m-swipe" ontouchstart={onSwipeStart} ontouchend={onSwipeEnd} role="presentation">
	{#key section}
	<div class="m-section" class:from-right={slideDir === 1} class:from-left={slideDir === -1}>
	{#each shown as s (s.label)}
		{#each s.groups as g (g.label ?? '')}
			{@const key = `${s.label}/${g.label}`}
			{@const collapsible = s.label === 'Effects' && section === 'All'}
			{#if g.label}
				{#if collapsible}
					<button class="m-group m-group-btn" onclick={() => (collapsed = { ...collapsed, [key]: !collapsed[key] })}>
						{s.label} · {g.label}<span>{collapsed[key] ? '▸' : '▾'}</span>
					</button>
				{:else}
					<div class="m-group">{s.label} · {g.label}</div>
				{/if}
			{:else}
				<div class="m-group">{s.label}</div>
			{/if}
			{#if !collapsible || !collapsed[key]}
				<div class="m-grid">
					{#each g.items as it (it.id)}
						{@render tile(it)}
					{/each}
				</div>
			{/if}
		{/each}
	{/each}
	</div>
	{/key}
	</div>
{/if}
