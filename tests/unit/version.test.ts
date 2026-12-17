import { expect, it } from 'vitest';
import { isNewer } from '../../src/lib/core/version';

it('compares version numbers, not text', () => {
	expect(isNewer('v0.3.10', '0.3.9')).toBe(true);
	expect(isNewer('1.0.0', '0.9.9')).toBe(true);
	expect(isNewer('0.3.9', '0.3.9')).toBe(false);
	expect(isNewer('0.2.99', '0.3.0')).toBe(false);
	expect(isNewer('v0.4.0-beta', '0.3.9')).toBe(false);
	expect(isNewer('', '0.3.9')).toBe(false);
});
