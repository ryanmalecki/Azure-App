import { describe, expect, it } from 'vitest';
import { canWrite } from './rbac/can';

// Phase 3 gate demo: fixed expectation.
describe('gate demo', () => {
  it('a Viewer cannot write salary', () => {
    expect(canWrite(['viewer'], 'salary')).toBe(false);
  });
});
