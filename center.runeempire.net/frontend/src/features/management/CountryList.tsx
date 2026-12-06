import { useState } from 'react'

import { countFormat } from '@/lib/budapest'

import { countryName, topCountries, type CountryRow } from './countries'
import { CardRow, Tag } from './ui'

/**
 * A country's flag (the self-hosted flag-icons, public/flags). It is decoration: the name beside it carries the meaning.
 * When the file is missing (a code without a flag) it becomes the two-letter chip, like RankMark's text fallback.
 */
function CountryFlag({ code }: { code: string }) {
  const [broken, setBroken] = useState(false)
  if (broken) {
    return (
      <Tag tone="neutral" aria-hidden="true" className="w-8 shrink-0 justify-center px-0">
        {code}
      </Tag>
    )
  }
  return (
    <img
      src={`/flags/${code.toLowerCase()}.svg`}
      alt=""
      width={24}
      height={18}
      onError={() => setBroken(true)}
      className="h-4.5 w-6 shrink-0 rounded-[3px] object-cover"
    />
  )
}

/** The share of the known accounts, whole percent; a country that has players never reads 0%. */
function share(count: number, total: number) {
  const percent = Math.round((count / total) * 100)
  return count > 0 && percent === 0 ? '<1%' : `${percent}%`
}

/**
 * One row: rank, flag, name, a bar scaled to the top country, the count and the share of the known accounts.
 * The count and the percent are one group, so when the row is too narrow (a large text size) they wrap together under
 * the name instead of the percent dropping alone under the flag. The bar shows only when the LIST is at least 26rem wide
 * (a container query on the list; rem, so a larger text size hides it too): the lg column beside the map is narrow even
 * on a wide window, and at 24rem the bar left the name so little room that "Egyesült Királyság" took two lines. Without
 * the bar the gaps are tighter and the count has no fixed width, so rank, flag, name, count and percent share one line
 * in the 281 px column of a 1024 px window (browser pass 2026-12-05); the fixed count width returns with the bar, so the
 * bars stay one column.
 */
function Row({
  rank,
  code,
  name,
  count,
  top,
  total,
}: {
  rank?: number
  code?: string
  name: string
  count: number
  top: number
  total: number
}) {
  return (
    <li>
      <CardRow className="min-h-14 flex-wrap gap-2 py-2.5 @min-[26rem]:gap-3">
        <span className="w-3 shrink-0 text-right text-[13px] font-medium text-muted-foreground tabular-nums">{rank}</span>
        {code ? <CountryFlag code={code} /> : <span aria-hidden="true" className="w-6 shrink-0" />}
        <span data-testid="country-name" className="min-w-24 flex-1 font-medium wrap-anywhere text-foreground">
          {name}
        </span>
        <span aria-hidden="true" className="hidden h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-sunken @min-[26rem]:block">
          <span
            data-bar=""
            className="block h-full rounded-full bg-primary"
            style={{ width: `${Math.min(100, (count / top) * 100)}%` }}
          />
        </span>
        <span className="ml-auto flex shrink-0 items-baseline gap-2 @min-[26rem]:gap-3">
          <span className="text-right font-bold text-foreground tabular-nums @min-[26rem]:w-12">{countFormat.format(count)}</span>
          <span className="sr-only"> fiók</span>
          <span className="w-9 text-right text-[13px] text-muted-foreground tabular-nums">{share(count, total)}</span>
        </span>
      </CardRow>
    </li>
  )
}

/**
 * "Játékosok országonként" as a list: the top 8 countries, then Egyéb for the rest, then the accounts with no known country.
 * The bar is decoration (the text gives the numbers): its width is the count over the top country's, the percent is over
 * all the known accounts.
 */
export function CountryList({ known, unknown }: { known: CountryRow[]; unknown: number }) {
  const { rows, other } = topCountries(known)
  const top = rows[0]?.count ?? 0
  const total = known.reduce((sum, row) => sum + row.count, 0)
  return (
    <>
      <ol className="@container">
        {rows.map((row, index) => (
          <Row
            key={row.code}
            rank={index + 1}
            code={row.code}
            name={countryName(row.code)}
            count={row.count}
            top={top}
            total={total}
          />
        ))}
        {other > 0 && <Row name="Egyéb" count={other} top={top} total={total} />}
      </ol>
      {unknown > 0 && (
        <p className="border-t border-border px-5 py-3.5 text-[13px] text-muted-foreground">
          Ismeretlen: {countFormat.format(unknown)} fiók
        </p>
      )}
    </>
  )
}
