import { readFileSync } from 'node:fs';
import { expect, test } from './app';

// The whole interface in German: no English text may be left over.
const read = (l: string) => JSON.parse(readFileSync(`messages/${l}.json`, 'utf8')) as Record<string, string>;
const en = read('en');
const de = read('de');
const germans = new Set(Object.values(de));
/** English texts that would give away a missed translation. */
const english = Object.keys(en)
	.filter((k) => en[k] !== de[k] && !en[k].includes('{') && !germans.has(en[k]))
	.map((k) => en[k]);

test.use({
	locale: 'de-DE',
	// Browsers that do not know the rule say so (plugins/session.ts).
	allowErrors: [/Content-Security-Policy directive 'webrtc'/]
});

/** Every text a person can see or have read out, below `selector`. */
const texts = () => {
	const out: string[] = [];
	const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	while (walk.nextNode()) {
		const parent = walk.currentNode.parentElement;
		if (parent && !/^(SCRIPT|STYLE)$/.test(parent.tagName)) out.push(walk.currentNode.textContent!.trim().replace(/\s+/g, ' '));
	}
	for (const el of document.querySelectorAll('[title], [aria-label], [placeholder]'))
		for (const a of ['title', 'aria-label', 'placeholder']) out.push((el.getAttribute(a) ?? '').replace(/ \([^()]*\)$/, ''));
	return [...new Set(out.filter(Boolean))];
};

test('a German browser gets a German app, and the choice is kept', async ({ app }) => {
	expect(await app.evaluate(() => document.documentElement.lang)).toBe('de');
	await expect(app.getByRole('button', { name: 'Bearbeiten', exact: true })).toBeVisible();
	await app.evaluate(async () => {
		await window.kit.noise(60, 40);
		(await window.kit.lib('services/commandRegistry.ts')).commands.run('file.settings');
	});
	await app.getByRole('button', { name: 'English', exact: true }).click();
	await expect(app.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
	// The open image is still there.
	await expect(app.getByText('Test 1').first()).toBeVisible();
	await app.reload();
	await expect(app.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
});

test('nothing is left in English', async ({ app }) => {
	const left = new Set<string>();
	const seen = new Set<string>();
	const look = async (where: string) => {
		for (const t of await app.evaluate(texts)) {
			seen.add(t);
			if (english.includes(t)) left.add(`${where}: ${t}`);
		}
	};
	await look('start');
	await app.evaluate(() => window.kit.noise(120, 80));
	await look('editor');
	for (const id of ['Datei', 'Ansicht', 'Bearbeiten', 'Bild', 'Ebenen', 'Korrekturen', 'Effekte']) {
		const entry = app.getByRole('button', { name: id, exact: true }).first();
		await entry.click();
		await look(id);
		await entry.click();
	}
	const tools: string[] = await app.evaluate(async () => (await window.kit.lib('state/tools.ts')).TOOLS.map((t: { id: string }) => t.id));
	for (const id of tools) {
		await app.evaluate(async (id) => (await window.kit.lib('services/commandRegistry.ts')).commands.run(`tools.${id}`), id);
		await look(id);
	}
	// Every command that opens a window.
	const ids: string[] = await app.evaluate(async () =>
		(await window.kit.lib('services/commandRegistry.ts')).commands
			.all()
			.filter((c: { id: string; label: string }) => /^effects\./.test(c.id) || /…$/.test(c.label))
			.map((c: { id: string }) => c.id)
			.filter((id: string) => !/^file\.(open|import|save|export|revert)/.test(id))
	);
	expect(ids.length).toBeGreaterThan(60);
	for (const id of ids) {
		await app.evaluate(async (id) => {
			(await window.kit.lib('services/commandRegistry.ts')).commands.run(id);
			await new Promise((r) => setTimeout(r, 60));
		}, id);
		await look(id);
		if (id === 'file.settings')
			for (const tab of ['Tastenkürzel', 'Plugins', 'Datenschutz', 'Über']) {
				await app.getByRole('button', { name: tab, exact: true }).last().click();
				await look(`settings ${tab}`);
			}
		await app.evaluate(async () => (await window.kit.lib('services/dialogService.ts')).closeDialog());
	}
	if (process.env.TEXTS) (await import('node:fs')).writeFileSync(process.env.TEXTS, [...seen].join('\n'));
	expect([...left]).toEqual([]);
});
