import { describe, expect, it } from 'vitest';
import { canWrite } from './rbac/can';

// Phase 3 gate demo: deliberately wrong expectation. This PR must be blocked.
describe('gate demo', () => {
  it('claims a Viewer can write salary (wrong on purpose)', () => {
    expect(canWrite(['viewer'], 'salary')).toBe(true);
  });
});
