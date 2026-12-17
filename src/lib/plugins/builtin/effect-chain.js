/* paint-plugin
{
	"id": "effect-chain",
	"name": "Effect Chain",
	"icon": "🔗",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Runs several effects one after another and keeps the list to use again.",
	"type": "script",
	"width": 440,
	"translations": {
		"de": {
			"Effect Chain": "Effektkette",
			"Runs several effects one after another and keeps the list to use again.": "Führt mehrere Effekte nacheinander aus und merkt sich die Liste zum Wiederverwenden.",
			"Remove": "Entfernen",
			"Saved chains": "Gespeicherte Ketten",
			"Delete": "Löschen",
			"Delete this saved chain": "Diese gespeicherte Kette löschen",
			"Effect to add": "Effekt zum Hinzufügen",
			"Add": "Hinzufügen",
			"Name of this chain": "Name dieser Kette",
			"Save": "Speichern",
			"Choose an effect…": "Effekt wählen…",
			"Use this step": "Diesen Schritt benutzen",
			"Settings": "Einstellungen",
			"Earlier": "Früher",
			"Later": "Später",
			"Pick the effects that should run one after another.": "Wähle die Effekte, die nacheinander laufen sollen.",
			"Saved chains…": "Gespeicherte Ketten…",
			"No saved chains yet": "Noch keine gespeicherten Ketten",
			"Chain {0}": "Kette {0}",
			"{0} (not available)": "{0} (nicht verfügbar)"
		}
	}
}
*/
// @ts-nocheck: runs in its own page, see PLUGINS.md

const byId = new Map(paint.effects.map((e) => [e.id, e]));

/** Steps: { effect, on, open, values }. */
let steps = [];
/** Saved chains by name, and the one from last time. */
const saved = { chains: {}, last: [], ...paint.saved };

function make(tag, properties = {}, ...children) {
	const element = Object.assign(document.createElement(tag), properties);
	element.append(...children);
	return element;
}

// --- Window -----------------------------------------------------------------

const chains = make('select', { className: 'grow', ariaLabel: paint.text('Saved chains') });
const remove = make('button', { textContent: paint.text('Delete'), title: paint.text('Delete this saved chain') });
const list = make('div');
const choice = make('select', { className: 'grow', ariaLabel: paint.text('Effect to add') });
const add = make('button', { textContent: paint.text('Add'), disabled: true });
const name = make('input', { type: 'text', className: 'grow', placeholder: paint.text('Name of this chain'), maxLength: 60, ariaLabel: paint.text('Name of this chain') });
const save = make('button', { textContent: paint.text('Save') });
const gap = () => make('div', { style: 'height: 8px' });
document.body.append(make('div', { className: 'row' }, chains, remove), gap(), list, make('div', { className: 'row' }, choice, add), gap(), make('div', { className: 'row' }, name, save));

choice.append(new Option(paint.text('Choose an effect…'), ''));
for (const menu of new Set(paint.effects.map((e) => e.menu))) {
	const group = make('optgroup', { label: menu });
	for (const e of paint.effects) if (e.menu === menu) group.append(new Option(`${e.icon} ${e.name}`.trim(), e.id));
	choice.append(group);
}
choice.onchange = () => (add.disabled = !choice.value);
add.onclick = () => {
	const effect = byId.get(choice.value);
	choice.value = '';
	add.disabled = true;
	for (const s of steps) s.open = false;
	steps.push({ effect: effect.id, on: true, open: true, values: defaults(effect) });
	draw();
	update();
};

function defaults(effect) {
	return Object.fromEntries(effect.controls.map((c) => [c.key, c.default]));
}

const button = (text, title, onclick, disabled = false) => make('button', { textContent: text, title, ariaLabel: title, onclick, disabled });

function draw() {
	list.replaceChildren(
		...steps.map((step, i) => {
			const effect = byId.get(step.effect);
			const on = make('input', { type: 'checkbox', checked: step.on, disabled: !effect, title: paint.text('Use this step'), ariaLabel: paint.text('Use this step') });
			on.onchange = () => {
				step.on = on.checked;
				update();
			};
			const move = (by) => () => {
				steps.splice(i + by, 0, ...steps.splice(i, 1));
				draw();
				update();
			};
			const card = make(
				'div',
				{ className: 'card' },
				make(
					'div',
					{ className: 'row', style: 'flex-wrap: nowrap' },
					on,
					make('span', { className: 'grow', textContent: effect ? `${effect.icon} ${effect.name}` : paint.text('{0} (not available)', step.effect) }),
					button('⚙', paint.text('Settings'), () => {
						step.open = !step.open;
						draw();
					}, !effect?.controls.length),
					button('↑', paint.text('Earlier'), move(-1), i === 0),
					button('↓', paint.text('Later'), move(1), i === steps.length - 1),
					button('✕', paint.text('Remove'), () => {
						steps.splice(i, 1);
						draw();
						update();
					})
				)
			);
			if (step.open && effect?.controls.length) card.append(gap(), paint.controls(effect.controls, step.values, update));
			return card;
		})
	);
	if (!steps.length) list.append(make('p', { textContent: paint.text('Pick the effects that should run one after another.') }));
	save.disabled = !steps.length;
}

function drawChains(selected = '') {
	const names = Object.keys(saved.chains).sort((a, b) => a.localeCompare(b));
	chains.replaceChildren(new Option(names.length ? paint.text('Saved chains…') : paint.text('No saved chains yet'), ''), ...names.map((n) => new Option(n, n)));
	chains.value = selected;
	chains.disabled = !names.length;
	remove.disabled = !selected;
}

chains.onchange = () => {
	remove.disabled = !chains.value;
	if (!chains.value) return;
	name.value = chains.value;
	load(saved.chains[chains.value]);
};
remove.onclick = () => {
	delete saved.chains[chains.value];
	paint.save(saved);
	drawChains();
};
save.onclick = () => {
	const title = name.value.trim() || paint.text('Chain {0}', Object.keys(saved.chains).length + 1);
	name.value = title;
	saved.chains[title] = keep();
	paint.save(saved);
	drawChains(title);
};
name.onkeydown = (e) => {
	if (e.key === 'Enter' && steps.length) save.click();
};

// --- The chain --------------------------------------------------------------

const keep = () => steps.map(({ effect, on, values }) => ({ effect, on, values: { ...values } }));

function load(kept) {
	steps = kept.map((s) => {
		const effect = byId.get(s.effect);
		return { effect: s.effect, on: s.on, open: false, values: effect ? { ...defaults(effect), ...s.values } : s.values };
	});
	draw();
	update();
}

let timer;
function update() {
	paint.run(steps.filter((s) => s.on && byId.has(s.effect)));
	clearTimeout(timer);
	timer = setTimeout(() => {
		saved.last = keep();
		paint.save(saved);
	}, 300);
}

paint.on('reset', () => {
	chains.value = '';
	name.value = '';
	drawChains();
	load([]);
});

drawChains();
load(saved.last);
