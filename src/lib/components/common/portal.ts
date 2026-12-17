// Layer: components/common. Svelte action: moves an element to the end of
// <body>, so that no ancestor can clip it or keep it below other controls.
export function portal(node: HTMLElement) {
	document.body.appendChild(node);
	return {
		destroy() {
			node.remove();
		}
	};
}
