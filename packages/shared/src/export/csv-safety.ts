import { startsWithFormulaChar } from '../validation/text';

/**
 * Neutralises spreadsheet formula injection in exported text cells by prefixing a single quote
 * (OWASP CSV injection guidance). Numbers, booleans and null are returned unchanged. RFC 4180 quoting
 * is the CSV writer's job (AG Grid / server CSV writer).
 */
export function escapeCsvFormula(value: unknown): unknown {
  if (typeof value === 'string' && startsWithFormulaChar(value)) return `'${value}`;
  return value;
}
