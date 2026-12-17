<script lang="ts">
	// Layer: components. File ▸ Settings ▸ Plugins: install, switch off and
	// remove effect plugins (.glsl files; the built-in ones are always there).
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
		if (!matchMedia('(pointer: coarse)').matches) input.accept = '.glsl,.js';
		input.multiple = true;
		input.onchange = () => void attempt(() => install([...(input.files ?? [])]));
		input.click();
	}

	async function install(files: File[]): Promise<void> {
		for (const file of files) {
			try {
				const plugin = await inspectPlugin(file);
				await installPlugin(plugin);
				messages.push({ text: `${plugin.definition.name} installed. You find it under Effects ▸ Plugins.`, error: false });
			} catch (err) {
				messages.push({ text: `${file.name}: ${text(err)}`, error: true });
			}
		}
	}
</script>

<h2>Plugins</h2>
<p class="pl-intro">
	Plugins add effects to <b>Effects ▸ Plugins</b>. A plugin is one text file: a shader (<code>.glsl</code>) or a script with its own window (<code>.js</code>).
	<a href="https://github.com/Mtothexmax/paint.svelte/blob/main/PLUGINS.md" target="_blank" rel="noopener noreferrer">How to write one</a>
</p>
<button class="btn-primary" disabled={busy} onclick={pick}>{busy ? 'Working…' : 'Install plugin…'}</button>
<div aria-live="polite">
	{#each messages as m, i (i)}
		<p class="pl-msg" class:error={m.error}>{m.text}</p>
	{/each}
</div>

<ul class="pl-list">
	{#each $plugins as { definition: p, enabled } (p.id)}
		<li class:off={!enabled}>
			<div class="pl-head">
				<label class="pl-name">
					<input
						type="checkbox"
						checked={enabled}
						disabled={busy}
						onchange={(e) => void attempt(() => setPluginEnabled(p.id, e.currentTarget.checked))}
					/>
					<span class="pl-title">{p.icon} {p.name}</span>
				</label>
				<button class="btn-secondary pl-remove" disabled={busy} onclick={() => void attempt(() => removePlugin(p.id))}>Remove</button>
			</div>
			<p class="pl-meta">
				{p.script === null ? 'Shader' : 'Script'} · Version {p.version}{#if p.author}{' · '}{p.author}{/if}{#if p.license}{' · '}{p.license}{/if}
				{#if p.website}· <a href={p.website} target="_blank" rel="noopener noreferrer">Website</a>{/if}
			</p>
			{#if p.description}<p class="pl-desc">{p.description}</p>{/if}
		</li>
	{:else}
		<li class="pl-empty">No plugins of your own installed.</li>
	{/each}
</ul>
<p class="pl-foot">
	Plugins run shut off from your files and the internet. Still, install scripts only from people you trust. A very heavy plugin
	can make the app stutter; remove it here.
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
	.off .pl-desc {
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
	.pl-desc {
		margin: 4px 0 0;
		overflow-wrap: anywhere;
	}
	.pl-meta {
		font-size: 11px;
		color: #8d929c;
	}
	.pl-intro a,
	.pl-meta a {
		color: var(--accent-text);
	}
	.pl-foot {
		margin: 10px 0 0;
		font-size: 11px;
		line-height: 1.45;
		color: #7d828c;
	}
</style>
