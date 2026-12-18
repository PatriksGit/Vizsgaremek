/**
 * An amount of runes as typed: digits only (no sign, decimal point or exponent: Number() would take "1e3"), 1..max;
 * otherwise null. Digit groups may be split by spaces, as the site writes numbers ("12 000", or a value copied from the
 * page, whose countFormat puts a no-break space U+00A0 or a narrow one U+202F between them).
 */
export function parseRuneAmount(text: string, max: number): number | null {
  const digits = text.trim().replace(/[ \u00A0\u202F]/g, '')
  if (!/^\d{1,15}$/.test(digits)) return null
  const amount = Number(digits)
  return amount >= 1 && amount <= max ? amount : null
}
