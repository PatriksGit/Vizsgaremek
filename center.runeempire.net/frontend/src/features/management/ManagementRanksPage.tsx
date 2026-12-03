import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { NoData } from '@/components/app/NoData'
import { Pill } from '@/components/app/Pill'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES, managementRankPage } from '@/features/app/nav'
import { seasonEndText, seasonOver } from '@/features/ranks/dates'
import { accentVars, discountPercent } from '@/features/ranks/shop'
import { formMessage } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { blurAfterPointerClick } from '@/lib/focus'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { None } from './None'
import { useManagementRanks, type ManagementRank } from './ranksApi'
import { PageTitle } from './ui'

const FAILED = 'A rangokat most nem sikerült betölteni.'

/** The table's columns (written in capitals by CSS, so a screen reader reads words, not letters). The last one is the link. */
const COLUMNS = ['Rang', 'LuckPerms', 'Súly', '30 nap', '90 nap', 'Kapható', 'Aktív']

const cellClass = 'border-t border-border px-5 py-3.25 align-middle whitespace-nowrap text-soft'

/**
 * /management/rangok (artboard Ranks): the shop's ranks in the API's order (= the shop's order) as a table; a row's
 * "Szerkesztés" opens the rank's own page, "Új rang" the create page.
 */
export function ManagementRanksPage() {
  const ranks = useManagementRanks()
  const error = useLastError(ranks)
  const data = ranks.data

  return (
    <>
      <PageTitle title="Rangok" />
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">
          <Link
            to={MANAGEMENT_PAGES.newRank}
            onClick={blurAfterPointerClick}
            className={cn(buttonVariants(), 'h-11 gap-2 rounded-xl px-5 font-extrabold md:h-10', focusRing)}
          >
            <FontAwesomeIcon icon={faPlus} className="size-3.5" aria-hidden="true" />
            Új rang
          </Link>
        </div>

        {!data && ranks.isFetched ? (
          <p role="alert" className="text-center text-muted-foreground">
            {formMessage(error, FAILED)}
          </p>
        ) : data?.length === 0 ? (
          <p className="text-center text-muted-foreground">Még nincs rang.</p>
        ) : (
          <RanksTable ranks={data} />
        )}
      </div>
    </>
  )
}

/** The table in a box that scrolls sideways on a narrow screen; skeleton rows while the first answer is on its way. */
function RanksTable({ ranks }: { ranks: ManagementRank[] | undefined }) {
  // One moment for every row, so a season ending while the page is open reads the same everywhere.
  const now = new Date()

  return (
    <section aria-busy={!ranks} className="overflow-x-auto rounded-xl border border-border bg-card">
      {!ranks && <p className="sr-only">Betöltés…</p>}
      <table className="w-full min-w-205 border-collapse">
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-5 py-3 text-left text-xs font-extrabold tracking-wider whitespace-nowrap text-muted-foreground uppercase"
              >
                {column}
              </th>
            ))}
            <th scope="col" className="px-5 py-3 text-right">
              <span className="sr-only">Szerkesztés</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ranks ? ranks.map((rank) => <Row key={rank.group} rank={rank} now={now} />) : <SkeletonRows />}
        </tbody>
      </table>
    </section>
  )
}

function Row({ rank, now }: { rank: ManagementRank; now: Date }) {
  const discount = discountPercent(rank.prices, 90)
  const price30 = rank.prices.find((price) => price.days === 30)
  const price90 = rank.prices.find((price) => price.days === 90)

  return (
    <tr>
      <td className={cellClass}>
        {rank.prefixUrl ? (
          <img src={rank.prefixUrl} alt={rank.name} className="h-5.25 w-auto [image-rendering:pixelated]" />
        ) : (
          <span
            style={accentVars(rank.color)}
            className="inline-block rounded-md bg-(--c) px-2.5 py-1 text-xs font-extrabold tracking-wide text-(--on-c) uppercase"
          >
            {rank.name}
          </span>
        )}
      </td>
      <td className={cn(cellClass, 'font-mono text-sm')}>{rank.group}</td>
      <td className={cellClass}>{rank.weight === null ? <None /> : rank.weight}</td>
      <td className={cellClass}>{price30 ? <Runes runes={price30.runes} /> : <None />}</td>
      <td className={cellClass}>
        {price90 ? <Runes runes={price90.runes} /> : <None />}
        {discount > 0 && (
          <Pill tone="ok" className="ml-2 rounded-md px-2 py-0.5">
            {`−${discount}%`}
          </Pill>
        )}
      </td>
      <td className={cellClass}>{soldText(rank, now)}</td>
      <td className={cellClass}>{rank.holders === null ? <NoData /> : `${countFormat.format(rank.holders)} játékos`}</td>
      <td className={cn(cellClass, 'text-right')}>
        <Link
          to={managementRankPage(rank.group)}
          onClick={blurAfterPointerClick}
          aria-label={`Szerkesztés: ${rank.name}`}
          className={cn(
            'inline-flex items-center rounded-lg border border-line bg-raised px-3.5 py-1.5 font-bold text-foreground transition-colors hover:bg-sunken max-md:min-h-11',
            focusRing,
          )}
        >
          Szerkesztés
        </Link>
      </td>
    </tr>
  )
}

function Runes({ runes }: { runes: number }) {
  return (
    <>
      <b className="font-extrabold text-foreground">{countFormat.format(runes)}</b> rúna
    </>
  )
}

/** "Egész évben", "<last day>-ig" or "Lejárt" once the season is over. */
function soldText(rank: ManagementRank, now: Date) {
  if (!rank.seasonEndsAt) return 'Egész évben'
  return seasonOver(rank, now) ? 'Lejárt' : seasonEndText(rank.seasonEndsAt)
}

function SkeletonRows() {
  return [0, 1, 2].map((row) => (
    <tr key={row} aria-hidden="true">
      {[...COLUMNS, 'Szerkesztés'].map((column) => (
        <td key={column} className={cellClass}>
          <Skeleton className="h-4 w-16" />
        </td>
      ))}
    </tr>
  ))
}
