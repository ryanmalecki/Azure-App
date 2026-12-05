/**
 * Characters that make spreadsheet apps treat a cell as a formula (OWASP CSV injection guidance).
 * Used both to reject input and to escape exports.
 */
export const FORMULA_LEADING_CHARS: readonly string[] = ['=', '+', '-', '@', '\t', '\r'];

export function startsWithFormulaChar(value: string): boolean {
  return value.length > 0 && FORMULA_LEADING_CHARS.includes(value.charAt(0));
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/;

export function hasControlChars(value: string): boolean {
  return CONTROL_CHARS.test(value);
}

/** NFC + trim + collapse internal whitespace (§4.5.5 canonical string form). */
export function normalizeText(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/** Length in Unicode code points (so emoji/surrogate pairs count as one character). */
export function codePointLength(value: string): number {
  return Array.from(value).length;
}
