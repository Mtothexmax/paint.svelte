// Layer: plugins. Shapes shared by the plugin reader, sandbox and service.
// The package format (.paintjs = ZIP with plugin.json + plugin.js) and the
// `paintDotJs` API follow paint.js' public plugin API, version 1, so its
// effect plugins run here too. `shader` is this app's own addition.

export const PLUGIN_API_VERSION = 1;

export interface PluginManifest {
	id: string;
	name: string;
	version: string;
	author: string;
	description: string;
	license: string;
	website: string;
}

export type PluginControl =
	| { type: 'range'; key: string; label: string; min: number; max: number; step: number; defaultValue: number; track: string }
	| { type: 'checkbox'; key: string; label: string; defaultValue: boolean }
	| { type: 'color'; key: string; label: string; defaultValue: string }
	| { type: 'text'; key: string; label: string; defaultValue: string }
	| { type: 'select'; key: string; label: string; defaultValue: string; choices: { value: string; label: string }[] };

export interface PluginEffect {
	id: string;
	name: string;
	menu: 'Effects' | 'Adjustments';
	category: string;
	/** PNG data URL from the package. */
	icon?: string;
	controls: PluginControl[];
	/** Has render() / renderPixel(): runs on the CPU in the sandbox. */
	cpu: boolean;
	/** GLSL passes: runs on the GPU in the app's own Pixi pipeline. */
	shader: string[];
}

/** One installed plugin, as stored. `effects` is the checked description, so
 * menus can be built at startup without running any plugin code. */
export interface PluginRecord {
	manifest: PluginManifest;
	source: string;
	effects: PluginEffect[];
	/** Parts of the package this app cannot offer (own windows, file types). */
	skipped: string[];
	enabled: boolean;
	installedAt: number;
}

export type ControlValue = string | number | boolean;
