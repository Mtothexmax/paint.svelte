import { defineConfig } from 'vitest/config';

// Unit tests: plain logic without a browser (npm test). Everything that needs
// WebGL or the page itself is in tests/e2e (npm run test:e2e).
export default defineConfig({
	test: { include: ['tests/unit/**/*.test.ts'] }
});
