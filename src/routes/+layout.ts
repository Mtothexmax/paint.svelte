// Prerender the single client-only route so the static build (GitHub Pages
// export, Tauri) gets an index.html shell; the page itself has ssr = false.
export const prerender = true;
