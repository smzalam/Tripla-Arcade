// Placeholder test proving the Vitest + TypeScript setup works. Replace it in Phase 2.
import { describe, expect, it } from 'vitest';
import { ENGINE_NAME } from './index';

describe('engine package', () => {
    it('is wired up', () => {
        expect(ENGINE_NAME).toBe('tripla-engine');
    });
});
