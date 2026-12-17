<script lang="ts">
	// Layer: components. File ▸ Settings ▸ Plugins: install, switch off and
	// remove effect plugins (.paintjs packages).
	import EffectIcon from '../common/EffectIcon.svelte';
	import { inspectPlugin, installPlugin, plugins, removePlugin, setPluginEnabled } from '../../plugins/pluginService';

	let busy = $state(false);
	let messages = $state<{ text: string; error: boolean }[]>([]);

	const text = (err: unknown) => (err instanceof Error ? err.message : String(err));

	async function attempt(run: () => Promise<void>): Promise<void> {
		busy = true;
		messages = [];
		try {
			await run();
		} catch (err) {
			messages = [{ text: text(err), error: true }];
		} finally {
			busy = false;
		}
	}

	function pick(): void {
		const input = document.createElement('input');
		input.type = 'file';
		// No filter on phones' file pickers: they do not know the extension.
		if (!matchMedia('(pointer: coarse)').matches) input.accept = '.paintjs';
		input.multiple = true;
		input.onchange = () => void attempt(() => install([...(input.files ?? [])]));
		input.click();
	}

	async function install(files: File[]): Promise<void> {
		for (const file of files) {
			try {
				const record = await inspectPlugin(file);
				await installPlugin(record);
				const left = record.skipped.length ? ` Not available here: ${record.skipped.join(', ')}.` : '';
				messages.push({ text: `${record.manifest.name} installed.${left}`, error: false });
			} catch (err) {
				messages.push({ text: `${file.name}: ${text(err)}`, error: true });
			}
		}
	}
</script>

<h2>Plugins</h2>
<p class="pl-intro">
	Plugins add effects and adjustments. Works with effect plugins made for paint.js (<code>.paintjs</code> files) and with
	plugins that bring a GPU shader.
</p>
<button class="btn-primary" disabled={busy} onclick={pick}>{busy ? 'Working…' : 'Install plugin…'}</button>
<div aria-live="polite">
	{#each messages as m, i (i)}
		<p class="pl-msg" class:error={m.error}>{m.text}</p>
	{/each}
</div>

<ul class="pl-list">
	{#each $plugins as p (p.manifest.id)}
		<li class:off={!p.enabled}>
			<div class="pl-head">
				<label class="pl-name">
					<input
						type="checkbox"
						checked={p.enabled}
						disabled={busy}
						onchange={(e) => void attempt(() => setPluginEnabled(p.manifest.id, e.currentTarget.checked))}
					/>
					<span class="pl-title">{p.manifest.name}</span>
				</label>
				<button class="btn-secondary pl-remove" disabled={busy} onclick={() => void attempt(() => removePlugin(p.manifest.id))}>Remove</button>
			</div>
			<p class="pl-meta">
				Version {p.manifest.version} · {p.manifest.author}{#if p.manifest.license}{' · '}{p.manifest.license}{/if}
				{#if p.manifest.website}· <a href={p.manifest.website} target="_blank" rel="noopener noreferrer">Website</a>{/if}
			</p>
			{#if p.manifest.description}<p class="pl-desc">{p.manifest.description}</p>{/if}
			<p class="pl-effects">
				{#each p.effects as e (e.id)}
					<span class="pl-effect" title={e.shader.length ? 'Runs on the graphics card' : 'Runs on the processor'}>
						<EffectIcon icon={e.icon ?? '🧩'} />
						{e.name}{#if e.shader.length}<b>GPU</b>{/if}
					</span>
				{/each}
			</p>
			{#if p.skipped.length}<p class="pl-meta">Not available here: {p.skipped.join(', ')}</p>{/if}
		</li>
	{:else}
		<li class="pl-empty">No plugins installed.</li>
	{/each}
</ul>
<p class="pl-foot">
	Plugins run isolated: a plugin gets the pixels of the layer it changes, but no internet, no files and none of your other
	images. Remove one that misbehaves.
</p>

<style>
	h2 {
		margin: 4px 0 8px;
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.02em;
		color: #e7e9ee;
	}
	.pl-intro {
		margin: 0 0 10px;
		line-height: 1.45;
	}
	.pl-msg {
		margin: 8px 0 0;
		color: #8fd19e;
		overflow-wrap: anywhere;
		user-select: text;
		-webkit-user-select: text;
	}
	.pl-msg.error {
		color: #ff9a8f;
		white-space: pre-wrap;
	}
	.pl-list {
		list-style: none;
		margin: 12px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		max-height: max(150px, min(46vh, 100vh - 410px));
		overflow-y: auto;
	}
	.pl-list li {
		padding: 8px 10px;
		border-radius: 6px;
		background: rgba(255, 255, 255, 0.04);
		box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
	}
	.pl-list li.pl-empty {
		color: #7d828c;
	}
	.off .pl-title,
	.off .pl-desc,
	.off .pl-effects {
		opacity: 0.5;
	}
	.pl-head {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.pl-name {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		cursor: pointer;
	}
	.pl-title {
		font-weight: 600;
		color: #e7e9ee;
		overflow-wrap: anywhere;
	}
	.pl-remove {
		flex: 0 0 auto;
	}
	.pl-meta,
	.pl-desc,
	.pl-effects {
		margin: 4px 0 0;
		overflow-wrap: anywhere;
	}
	.pl-meta {
		font-size: 11px;
		color: #8d929c;
	}
	.pl-meta a {
		color: #6fb6ff;
	}
	.pl-effects {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
	}
	.pl-effect b {
		margin-left: 5px;
		padding: 0 4px;
		border-radius: 3px;
		background: rgba(111, 182, 255, 0.16);
		color: #8fc4ff;
		font-size: 9.5px;
		font-weight: 600;
	}
	.pl-foot {
		margin: 10px 0 0;
		font-size: 11px;
		line-height: 1.45;
		color: #7d828c;
	}
</style>
