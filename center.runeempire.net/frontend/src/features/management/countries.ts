/** The overview's players-by-country helpers: Hungarian country names, the top-N fold and the map's fill steps. */

export type CountryRow = { code: string; count: number }

/** The Hungarian name of a region code ("HU" gives "Magyarország"); the code itself when there is no name. */
export function countryName(code: string): string {
  try {
    const name = new Intl.DisplayNames('hu', { type: 'region' }).of(code)
    return name && name !== code ? name : code
  } catch {
    return code
  }
}

/** The biggest `limit` countries (most accounts first) and the sum of all the others. */
export function topCountries(known: CountryRow[], limit = 8): { rows: CountryRow[]; other: number } {
  const sorted = [...known].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
  const rows = sorted.slice(0, limit)
  const other = sorted.slice(limit).reduce((sum, row) => sum + row.count, 0)
  return { rows, other }
}

/** A country's map shade, 1 (faintest) to 4 (strongest): log-scaled, so one big country does not wash out the small ones. */
export function fillStep(count: number, max: number): 1 | 2 | 3 | 4 {
  const step = Math.max(1, Math.ceil((4 * Math.log(count + 1)) / Math.log(max + 1)))
  return Math.min(4, step) as 1 | 2 | 3 | 4
}
