import { describe, expect, it } from 'vitest';
import { FORMULA_LEADING_CHARS } from '../validation/text';
import { escapeCsvFormula } from './csv-safety';

describe('escapeCsvFormula (OWASP CSV injection)', () => {
  it('covers exactly = + - @ tab CR', () => {
    expect([...FORMULA_LEADING_CHARS].sort()).toEqual(['\t', '\r', '+', '-', '=', '@'].sort());
  });

  it.each(['=SUM(A1:A9)', '+1', '-1', '@cmd', '\tx', '\rx', '=', '=HYPERLINK("http://x","y")'])(
    'prefixes a single quote to %j',
    (value) => {
      expect(escapeCsvFormula(value)).toBe(`'${value}`);
    },
  );

  it.each(['Alpha', 'Mary-Jane', 'a=b', '', ' =x', "'already", '0', 'SYN-0001'])('leaves %j unchanged', (value) => {
    expect(escapeCsvFormula(value)).toBe(value);
  });

  it.each([72000, -5, 0, true, false, null, undefined])('returns non-string %j unchanged', (value) => {
    expect(escapeCsvFormula(value)).toBe(value);
  });

  it('only inspects the first character', () => {
    expect(escapeCsvFormula('x=1+2-3@4')).toBe('x=1+2-3@4');
  });
});
