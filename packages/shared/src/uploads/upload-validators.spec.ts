import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findDuplicateEmployeeIds,
  validateEmployeeId,
  validateHireDate,
  validatePersonName,
  validateSalary,
  validateTemplateHeaders,
  validateUploadRow,
} from './upload-validators';

function expectFail(res: { ok: boolean; error?: { code: string } }, code: string): void {
  expect(res.ok).toBe(false);
  expect(res.error?.code).toBe(code);
}

describe('EmployeeId: ^[A-Z0-9-]{1,20}$ after trim + uppercase', () => {
  it.each([
    ['A', 'A'],
    ['1', '1'],
    ['SYN-0001', 'SYN-0001'],
    ['A'.repeat(20), 'A'.repeat(20)],
    ['1234567890-ABCDEFGHI', '1234567890-ABCDEFGHI'],
  ])('accepts %j', (raw, expected) => {
    expect(validateEmployeeId(raw)).toEqual({ ok: true, value: expected });
  });

  it('rejects 21 characters', () => {
    expectFail(validateEmployeeId('A'.repeat(21)), 'invalid_employee_id');
  });

  it('case-insensitive: lowercase input is uppercased to the canonical ID', () => {
    expect(validateEmployeeId('syn-0001')).toEqual({ ok: true, value: 'SYN-0001' });
    expect(validateEmployeeId('Ab-c9')).toEqual({ ok: true, value: 'AB-C9' });
  });

  it('trims before checking length', () => {
    expect(validateEmployeeId(`  ${'a'.repeat(20)}  `)).toEqual({ ok: true, value: 'A'.repeat(20) });
  });

  it.each(['AB_1', 'AB 1', 'AB.1', 'AB/1', 'ÄB1', '=1', '+1', '@1', 'A\u0000'])('rejects %j', (raw) => {
    expectFail(validateEmployeeId(raw), 'invalid_employee_id');
  });

  it.each([null, undefined, '', '   '])('blank %j is required', (raw) => {
    expectFail(validateEmployeeId(raw), 'required');
  });

  it('accepts a non-negative integer cell (xlsx number) as text', () => {
    expect(validateEmployeeId(12345)).toEqual({ ok: true, value: '12345' });
    expect(validateEmployeeId(0)).toEqual({ ok: true, value: '0' });
  });

  it.each([-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 2, true, {}])('rejects non-text %j', (raw) => {
    expectFail(validateEmployeeId(raw), 'invalid_type');
  });

  it('duplicates are detected case-insensitively', () => {
    expect([...findDuplicateEmployeeIds(['abc-1', 'ABC-1', 'X', ' x ', 'Y'])].sort()).toEqual(['ABC-1', 'X']);
    expect(findDuplicateEmployeeIds(['A', 'B']).size).toBe(0);
  });
});

describe('FirstName / LastName', () => {
  it('accepts 1 and 100 characters; rejects 101', () => {
    expect(validatePersonName('A')).toEqual({ ok: true, value: 'A' });
    expect(validatePersonName('a'.repeat(100)).ok).toBe(true);
    expectFail(validatePersonName('a'.repeat(101)), 'too_long');
  });

  it('trims, collapses whitespace and normalises to NFC', () => {
    expect(validatePersonName('  Mary   Jane  ')).toEqual({ ok: true, value: 'Mary Jane' });
    expect(validatePersonName('Zoë')).toEqual({ ok: true, value: 'Zoë' });
  });

  it.each(['=cmd', '+1', '-1', '@SUM', ' =x'])('rejects formula-leading %j', (raw) => {
    expectFail(validatePersonName(raw), 'formula_characters');
  });

  it.each(['\tx', 'A\nB', 'A\u0000', 'A\u007f'])('rejects control characters %j', (raw) => {
    expectFail(validatePersonName(raw), 'control_characters');
  });

  it.each([null, undefined, '', '  '])('blank %j is required', (raw) => {
    expectFail(validatePersonName(raw), 'required');
  });

  it('rejects non-text', () => {
    expectFail(validatePersonName(42), 'invalid_type');
  });

  it('names the header in the message', () => {
    const res = validatePersonName('', 'LastName');
    expect(res.ok ? '' : res.error.message).toContain('LastName');
  });

  it.each(["O'Brien", 'Smith-Jones', 'José'])('accepts %j', (raw) => {
    expect(validatePersonName(raw)).toEqual({ ok: true, value: raw });
  });
});

describe('Salary: > 0, <= 2 dp, <= 10,000,000, no currency, thousands separators stripped', () => {
  it.each([
    ['0.01', 0.01],
    ['1', 1],
    ['85000', 85000],
    ['85000.5', 85000.5],
    ['85000.50', 85000.5],
    ['  85000.25  ', 85000.25],
    ['10000000', 10_000_000],
    ['10000000.00', 10_000_000],
    ['85,000', 85000],
    ['85,000.50', 85000.5],
    ['1,234,567.89', 1234567.89],
    ['10,000,000', 10_000_000],
  ])('accepts text %j -> %d', (raw, expected) => {
    expect(validateSalary(raw)).toEqual({ ok: true, value: expected });
  });

  it.each([
    [0.01, 0.01],
    [85000, 85000],
    [88500.5, 88500.5],
    [84150.75, 84150.75],
    [10_000_000, 10_000_000],
  ])('accepts number %d', (raw, expected) => {
    expect(validateSalary(raw)).toEqual({ ok: true, value: expected });
  });

  it.each(['0', '0.00', '0,000', 0, -0])('rejects zero %j', (raw) => {
    expect(validateSalary(raw).ok).toBe(false);
  });

  it.each(['0', '0.00', 0])('zero %j is not_positive', (raw) => {
    expectFail(validateSalary(raw), 'not_positive');
  });

  it.each(['-1', '-0.01', ' -85000', -1, -0.01])('rejects negative %j as not_positive', (raw) => {
    expectFail(validateSalary(raw), 'not_positive');
  });

  it.each(['85000.505', '0.001', '1,000.123', 85000.505, 0.001])('rejects > 2 decimal places %j', (raw) => {
    expectFail(validateSalary(raw), 'too_many_decimals');
  });

  it('accepts trailing zeros beyond 2 dp in text (value has <= 2 significant decimals)', () => {
    // "85000.100" is the value 85000.1; the rule is about the value's scale, not its spelling.
    expect(validateSalary('85000.100')).toEqual({ ok: true, value: 85000.1 });
  });

  it.each(['10000000.01', '10,000,000.01', '10000001', 10_000_000.01, 1e9])('rejects above 10,000,000 %j', (raw) => {
    expectFail(validateSalary(raw), 'too_large');
  });

  it.each(['abc', '1e5', '85000.', '.5', '+85000', '1 000', '85 000', '1,00', '85,0000', ',850', '850,', '1,,000', '1.000,50', '12a', '0x10'])(
    'rejects non-numeric / malformed %j',
    (raw) => {
      expectFail(validateSalary(raw), 'invalid_number');
    },
  );

  it.each(['$85000', '85000€', '£1', '¥100', '85000 USD', 'eur 100', '₹5'])('rejects currency %j', (raw) => {
    expectFail(validateSalary(raw), 'currency_symbol');
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])('rejects non-finite %d', (raw) => {
    expectFail(validateSalary(raw), 'invalid_number');
  });

  it.each([null, undefined, '', '  '])('blank %j is required', (raw) => {
    expectFail(validateSalary(raw), 'required');
  });

  it.each([true, {}, [85000]])('rejects non-number type %j', (raw) => {
    expectFail(validateSalary(raw), 'invalid_type');
  });
});

describe('HireDate: YYYY-MM-DD, >= 1900-01-01, <= today + 365 days', () => {
  const TODAY = '2026-06-15';

  it.each(['2024-02-29', '2000-02-29', '2014-03-17', '1900-01-01', '2026-06-15', ' 2020-01-01 '])(
    'accepts %j',
    (raw) => {
      expect(validateHireDate(raw, TODAY)).toEqual({ ok: true, value: raw.trim() });
    },
  );

  it.each(['2023-02-29', '1900-02-29', '2025-02-29'])('rejects Feb 29 in non-leap year %j', (raw) => {
    expectFail(validateHireDate(raw, TODAY), 'invalid_date');
  });

  it.each(['2024-13-01', '2024-00-10', '2024-04-31', '2024-06-31', '2024-01-32', '2024-01-00'])(
    'rejects invalid month/day %j',
    (raw) => {
      expectFail(validateHireDate(raw, TODAY), 'invalid_date');
    },
  );

  it.each([
    '2024/01/15',
    '15/01/2024',
    '01/15/2024',
    '01-15-2024',
    '15.01.2024',
    '2024-1-5',
    '2024-01-5',
    '20240115',
    '2024-01-15T00:00:00Z',
    '2024-01-15 00:00',
    'Jan 15 2024',
    '15 January 2024',
    '24-01-15',
    '+2024-01-15',
  ])('rejects other format %j', (raw) => {
    expectFail(validateHireDate(raw, TODAY), 'invalid_date');
  });

  it('rejects before 1900-01-01', () => {
    expectFail(validateHireDate('1899-12-31', TODAY), 'date_too_early');
  });

  it('accepts exactly today + 365 days and rejects today + 366', () => {
    expect(validateHireDate('2027-06-15', TODAY).ok).toBe(true);
    expectFail(validateHireDate('2027-06-16', TODAY), 'date_too_late');
  });

  describe('with a frozen clock (default `today`)', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2027-03-01T08:00:00Z'));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('limit is today + 365 days across a leap day', () => {
      // 2027-03-01 + 365 days = 2028-02-29 (2028 is a leap year).
      expect(validateHireDate('2028-02-29').ok).toBe(true);
      expectFail(validateHireDate('2028-03-01'), 'date_too_late');
    });
  });

  it('accepts a date-only xlsx Date cell (UTC midnight)', () => {
    expect(validateHireDate(new Date(Date.UTC(2024, 1, 29)), TODAY)).toEqual({ ok: true, value: '2024-02-29' });
  });

  it('rejects an xlsx Date cell with a time part', () => {
    expectFail(validateHireDate(new Date(Date.UTC(2024, 0, 15, 9, 30)), TODAY), 'date_has_time');
    expectFail(validateHireDate(new Date(Date.UTC(2024, 0, 15, 0, 0, 0, 1)), TODAY), 'date_has_time');
  });

  it('rejects an invalid Date', () => {
    expectFail(validateHireDate(new Date('nope'), TODAY), 'invalid_date');
  });

  it('applies the range checks to Date cells too', () => {
    expectFail(validateHireDate(new Date(Date.UTC(1899, 11, 31)), TODAY), 'date_too_early');
    expectFail(validateHireDate(new Date(Date.UTC(2027, 5, 16)), TODAY), 'date_too_late');
  });

  it.each([45000, true, {}])('rejects non-date type %j (e.g. raw Excel serial)', (raw) => {
    expectFail(validateHireDate(raw, TODAY), 'invalid_type');
  });

  it.each([null, undefined, '', '  '])('blank %j is required', (raw) => {
    expectFail(validateHireDate(raw, TODAY), 'required');
  });
});

describe('validateTemplateHeaders', () => {
  it('accepts the exact headers', () => {
    const res = validateTemplateHeaders(['EmployeeId', 'FirstName', 'LastName', 'Salary', 'HireDate']);
    expect(res.ok).toBe(true);
    expect([...res.columnMap.entries()]).toEqual([
      [0, 'employeeId'],
      [1, 'firstName'],
      [2, 'lastName'],
      [3, 'salary'],
      [4, 'hireDate'],
    ]);
  });

  it('matches case-insensitively, trimmed, in any order', () => {
    const res = validateTemplateHeaders([' hiredate', 'SALARY ', 'employeeid', 'LastName', 'firstname']);
    expect(res.ok).toBe(true);
    expect(res.columnMap.get(0)).toBe('hireDate');
    expect(res.columnMap.get(2)).toBe('employeeId');
  });

  it('a missing required column fails the batch', () => {
    const res = validateTemplateHeaders(['EmployeeId', 'FirstName', 'LastName', 'HireDate']);
    expect(res.ok).toBe(false);
    expect(res.missing).toEqual(['Salary']);
  });

  it('a duplicate column fails the batch', () => {
    const res = validateTemplateHeaders(['EmployeeId', 'FirstName', 'LastName', 'Salary', 'HireDate', 'salary']);
    expect(res.ok).toBe(false);
    expect(res.duplicate).toEqual(['Salary']);
  });

  it('unknown columns are reported but ignored', () => {
    const res = validateTemplateHeaders(['EmployeeId', 'Notes', 'FirstName', 'LastName', 'Salary', 'HireDate']);
    expect(res.ok).toBe(true);
    expect(res.unknown).toEqual(['Notes']);
    expect(res.columnMap.has(1)).toBe(false);
  });

  it('aliases are not accepted (no aliases in v1)', () => {
    const res = validateTemplateHeaders(['Employee ID', 'First Name', 'LastName', 'Salary', 'HireDate']);
    expect(res.ok).toBe(false);
    expect(res.missing).toEqual(['EmployeeId', 'FirstName']);
  });
});

describe('validateUploadRow', () => {
  const TODAY = '2026-06-15';

  it('returns the canonical row for a valid input', () => {
    const res = validateUploadRow(
      { employeeId: ' syn-1 ', firstName: ' Alpha ', lastName: 'Example', salary: '72,000.50', hireDate: '2014-03-17' },
      TODAY,
    );
    expect(res).toEqual({
      ok: true,
      value: { employeeId: 'SYN-1', firstName: 'Alpha', lastName: 'Example', salary: 72000.5, hireDate: '2014-03-17' },
    });
  });

  it('collects every field error, not just the first', () => {
    const res = validateUploadRow(
      { employeeId: 'bad id', firstName: '', lastName: '=x', salary: '0', hireDate: '2024-02-30' },
      TODAY,
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors.map((e) => [e.fieldKey, e.code])).toEqual([
      ['employeeId', 'invalid_employee_id'],
      ['firstName', 'required'],
      ['lastName', 'formula_characters'],
      ['salary', 'not_positive'],
      ['hireDate', 'invalid_date'],
    ]);
  });

  it('error messages never echo cell values', () => {
    const res = validateUploadRow(
      { employeeId: 'SECRET_ID_VALUE!', firstName: '=SECRET', lastName: 'x', salary: '$999999', hireDate: 'SECRETDATE' },
      TODAY,
    );
    expect(res.ok).toBe(false);
    if (res.ok) return;
    for (const e of res.errors) {
      expect(e.message).not.toMatch(/SECRET|999999/);
    }
  });
});
