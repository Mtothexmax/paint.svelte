// i18n consistency check (npm run i18n:check, part of npm run check):
// every messages/<locale>.json has exactly the keys of the base locale (en),
// keys are lower_snake_case and every translation uses the same {placeholders}.
// messages/*.json is the source of truth – edit it directly or with the inlang
// tools (Sherlock in VS Code, Fink for translators).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const settings = JSON.parse(fs.readFileSync(path.join(root, 'project.inlang/settings.json'), 'utf8'));
const read = (l) => {
	const { $schema: _schema, ...msgs } = JSON.parse(fs.readFileSync(path.join(root, 'messages', `${l}.json`), 'utf8'));
	return msgs;
};
const params = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join();
const base = read(settings.baseLocale);
const problems = [];
for (const key of Object.keys(base)) if (!/^[a-z][a-z0-9_]*$/.test(key)) problems.push(`${settings.baseLocale}: bad key "${key}" (use lower_snake_case)`);
for (const l of settings.locales.filter((x) => x !== settings.baseLocale)) {
	const msgs = read(l);
	for (const key of Object.keys(base)) {
		if (!(key in msgs)) problems.push(`${l}: missing "${key}"`);
		else if (params(base[key]) !== params(msgs[key])) problems.push(`${l}: "${key}" placeholders {${params(msgs[key])}} ≠ {${params(base[key])}}`);
	}
	for (const key of Object.keys(msgs)) if (!(key in base)) problems.push(`${l}: "${key}" is not in ${settings.baseLocale}`);
}
if (problems.length) {
	console.error(`i18n check: ${problems.length} problem(s)\n  ` + problems.join('\n  '));
	process.exit(1);
}
console.log(`i18n check: ${Object.keys(base).length} messages × ${settings.locales.length} locales ok`);
