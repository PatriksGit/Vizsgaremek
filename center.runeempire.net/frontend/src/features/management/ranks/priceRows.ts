import { discountPercent } from '@/features/ranks/shop'

/** One price row of the rank form: every value is the typed text; `percent` only helps the manager and is never sent. */
export type PriceRow = { days: string; runes: string; percent: string }

/** A price with days: the rows are only a timed rank's. */
type TimedPrice = { days: number; runes: number }

export const MAX_PRICE_ROWS = 4
export const DAYS_MAX = 365

/**
 * A typed price as a whole number of runes, or 0 while it is not one (half-typed, empty). The one reading of a typed
 * price before the form is sent: the discount hint and the preview card must agree on it.
 */
export function typedRunes(typed: string): number {
  const value = typed.trim()
  return /^\d+$/.test(value) ? Number(value) : 0
}

/** Typed days as a whole 1..365, else 0. */
export function typedDays(typed: string): number {
  const value = typed.trim()
  if (!/^\d+$/.test(value)) return 0
  const days = Number(value)
  return days >= 1 && days <= DAYS_MAX ? days : 0
}

/** The index of the row with the fewest typed days (ties: the first), or null when no row has valid days. */
export function shortestRow(rows: PriceRow[]): number | null {
  let best: number | null = null
  rows.forEach((row, index) => {
    const days = typedDays(row.days)
    if (days > 0 && (best === null || days < typedDays(rows[best].days))) best = index
  })
  return best
}

/** The price a percent discount gives for `days`, from the shortest row's per-day price; never under 1 rune. */
export function priceForPercent(shortest: { days: number; runes: number }, days: number, percent: number): number {
  return Math.max(1, Math.round((shortest.runes / shortest.days) * days * (1 - percent / 100)))
}

/** The rows with valid days as the shop lists them: the first row of each days value, shortest first. */
export function previewPrices(rows: PriceRow[]): TimedPrice[] {
  const seen = new Set<number>()
  const prices: TimedPrice[] = []
  for (const row of rows) {
    const days = typedDays(row.days)
    if (days === 0 || seen.has(days)) continue
    seen.add(days)
    prices.push({ days, runes: typedRunes(row.runes) })
  }
  return prices.sort((a, b) => a.days - b.days)
}

/** The real saving of row `index` against the shortest row, as the shop shows it; 0 while either price is not valid. */
export function rowPercent(rows: PriceRow[], index: number): number {
  const shortest = shortestRow(rows)
  if (shortest === null || shortest === index) return 0
  const days = typedDays(rows[index].days)
  if (days === 0 || typedRunes(rows[index].runes) === 0 || typedRunes(rows[shortest].runes) === 0) return 0
  return discountPercent(previewPrices(rows), days)
}
