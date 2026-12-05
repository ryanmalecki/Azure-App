import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { validateAppField, validateNextReviewDate, validatePreferredName } from './app-field-validators';

/** Asserts a failure with `code` and returns the message. */
function expectFail(res: { ok: boolean; error?: { code: string; message: string } }, code: string): string {
  expect(res.ok).toBe(false);
  expect(res.error?.code).toBe(code);
  return res.error?.message ?? '';
}

describe('validatePreferredName (§12.3)', () => {
  it('accepts exactly 100 characters', () => {
    expect(validatePreferredName('a'.repeat(100))).toEqual({ ok: true, value: 'a'.repeat(100) });
  });

  it('rejects 101 characters', () => {
    expectFail(validatePreferredName('a'.repeat(101)), 'too_long');
  });

  it('counts code points, not UTF-16 units (100 emoji ok, 101 rejected)', () => {
    expect(validatePreferredName('😀'.repeat(100)).ok).toBe(true);
    expectFail(validatePreferredName('😀'.repeat(101)), 'too_long');
  });

  it('measures length after trimming and whitespace collapse', () => {
    expect(validatePreferredName(`  ${'a'.repeat(100)}  `)).toEqual({ ok: true, value: 'a'.repeat(100) });
    expect(validatePreferredName('  Al    Bo  ')).toEqual({ ok: true, value: 'Al Bo' });
  });

  it('normalises to NFC', () => {
    expect(validatePreferredName('René')).toEqual({ ok: true, value: 'René' });
  });

  it.each(['=SUM(A1)', '+1', '-1', '@cmd', '=', '  =HYPERLINK("x")'])(
    'rejects formula-leading text %j',
    (value) => {
      expectFail(validatePreferredName(value), 'formula_characters');
    },
  );

  it.each(['\tcmd', '\rcmd'])('rejects tab/CR-leading text %j (as control characters)', (value) => {
    expectFail(validatePreferredName(value), 'control_characters');
  });

  it.each(['A\u0000B', 'A\u0007B', 'A\nB', 'A\u001fB', 'A\u007fB', 'A\u0085B', 'A\u009fB'])(
    'rejects control characters %j',
    (value) => {
      expectFail(validatePreferredName(value), 'control_characters');
    },
  );

  it.each(['Mary-Jane', 'Anne=Marie', 'O+Brien', 'a@b', 'Zoë', '李'])('accepts %j', (value) => {
    expect(validatePreferredName(value)).toEqual({ ok: true, value });
  });

  it.each([null, undefined, '', '   '])('blank %j clears the value (null)', (value) => {
    expect(validatePreferredName(value)).toEqual({ ok: true, value: null });
  });

  it.each([42, true, {}, ['Al']])('rejects non-string %j', (value) => {
    expectFail(validatePreferredName(value), 'invalid_type');
  });

  it('error messages never echo the input', () => {
    const msg = expectFail(validatePreferredName('=SECRET_PAYLOAD'), 'formula_characters');
    expect(msg).not.toContain('SECRET_PAYLOAD');
  });
});

describe('validateNextReviewDate (§12.3)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const HIRE = '2020-05-10';

  it.each(['2027-02-30', '2027-13-01', '2027-00-10', '2027-04-31', 'not a date', '2027/01/01', '27-01-01', '2027-1-1', '2027-01-01T00:00:00Z', '20270101'])(
    'rejects invalid date %j',
    (value) => {
      expectFail(validateNextReviewDate(value, HIRE), 'invalid_date');
    },
  );

  it.each([123, true, {}])('rejects non-string %j', (value) => {
    expectFail(validateNextReviewDate(value, HIRE), 'invalid_date');
  });

  it('rejects a date before the hire date', () => {
    expectFail(validateNextReviewDate('2020-05-09', HIRE), 'before_hire_date');
  });

  it('accepts a date equal to the hire date', () => {
    expect(validateNextReviewDate('2020-05-10', HIRE)).toEqual({ ok: true, value: '2020-05-10' });
  });

  it('accepts exactly today + 5 years (frozen clock, default `today`)', () => {
    expect(validateNextReviewDate('2031-06-15', HIRE)).toEqual({ ok: true, value: '2031-06-15' });
  });

  it('rejects today + 5 years + 1 day', () => {
    expectFail(validateNextReviewDate('2031-06-16', HIRE), 'too_far_ahead');
  });

  it('uses the UTC date for "today"', () => {
    // 2026-06-15 20:30 in UTC-8 is already 2026-06-16 in UTC, so the limit moves to 2031-06-16.
    vi.setSystemTime(new Date('2026-06-15T20:30:00-08:00'));
    expect(validateNextReviewDate('2031-06-16', HIRE).ok).toBe(true);
    expectFail(validateNextReviewDate('2031-06-17', HIRE), 'too_far_ahead');
  });

  it('clamps the limit to Feb 28 when today is Feb 29', () => {
    vi.setSystemTime(new Date('2028-02-29T12:00:00Z'));
    expect(validateNextReviewDate('2033-02-28', HIRE).ok).toBe(true);
    expectFail(validateNextReviewDate('2033-03-01', HIRE), 'too_far_ahead');
  });

  it('an explicit `today` overrides the clock', () => {
    expect(validateNextReviewDate('2035-01-01', HIRE, '2030-01-01').ok).toBe(true);
    expectFail(validateNextReviewDate('2035-01-02', HIRE, '2030-01-01'), 'too_far_ahead');
  });

  it('without a hire date only the upper limit applies', () => {
    expect(validateNextReviewDate('1990-01-01', null).ok).toBe(true);
    expect(validateNextReviewDate('1990-01-01', undefined).ok).toBe(true);
  });

  it('trims surrounding whitespace', () => {
    expect(validateNextReviewDate(' 2027-01-01 ', HIRE)).toEqual({ ok: true, value: '2027-01-01' });
  });

  it.each([null, undefined, ''])('blank %j clears the value (null)', (value) => {
    expect(validateNextReviewDate(value, HIRE)).toEqual({ ok: true, value: null });
  });
});

describe('validateAppField dispatch', () => {
  it('routes preferredName and nextReviewDate to their validators', () => {
    expect(validateAppField('preferredName', '=x').ok).toBe(false);
    expect(validateAppField('preferredName', 'Al')).toEqual({ ok: true, value: 'Al' });
    expectFail(
      validateAppField('nextReviewDate', '2020-01-01', { hireDate: '2021-01-01', today: '2026-01-01' }),
      'before_hire_date',
    );
    expect(validateAppField('nextReviewDate', '2027-01-01', { hireDate: '2021-01-01', today: '2026-01-01' }).ok).toBe(true);
  });

  it.each(['salary', 'lastName', 'employeeId', 'hireDate', 'isDeleted', 'uploadHash', 'unknown', '', '__proto__'])(
    'rejects non-app field %j',
    (field) => {
      expectFail(validateAppField(field, 'x'), 'not_app_field');
    },
  );
});
