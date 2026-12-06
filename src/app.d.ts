// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

declare module '*.svg' {
	const src: string;
	export default src;
}

declare module '*.svg?raw' {
	const content: string;
	export default content;
}

declare global {
	/** App version from package.json (vite.config.ts `define`). */
	const __APP_VERSION__: string;
	interface Window {
		paintTransformDebug?: {
			read: () => Array<Record<string, unknown>>;
			clear: () => void;
			download: () => void;
		};
	}
}

export {};
