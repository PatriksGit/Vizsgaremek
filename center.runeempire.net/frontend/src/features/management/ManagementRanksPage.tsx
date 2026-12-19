import { faHatWizard, faPencil, faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { NoData } from '@/components/app/NoData'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES, managementRankPage } from '@/features/app/nav'
import { seasonLastDayText, seasonOver } from '@/features/ranks/dates'
import { accentVars, discountPercent } from '@/features/ranks/shop'
import { countFormat } from '@/lib/budapest'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { goldButtonClass, tableClass, tdClass, thClass } from './look'
import { None } from './None'
import { PageHeader } from './PageHeader'
import { useManagementRanks, type ManagementRank } from './ranksApi'
import { ScrollX } from './ScrollX'
import { Card, CardFooter, IconLink, LoadError, Tag } from './ui'
import { useCompactList } from './useCompactList'

const FAILED = 'Nem sikerült betölteni a rangokat.'

/** The table's columns (written in capitals by CSS, so a screen reader reads words, not letters). The last one is the pencil. */
const COLUMNS = ['Rang', 'Súly', 'Árak', 'Kapható', 'Aktív játékos']

/**
 * The pencil, stretched over the whole row or card (its ::after covers the nearest positioned ancestor): the one link a
 * rank has, named "Szerkesztés: <name>".
 */
function EditLink({ rank }: { rank: ManagementRank }) {
  return (
    <IconLink
      icon={faPencil}
      label={`Szerkesztés: ${rank.name}`}
      to={managementRankPage(rank.group)}
      size="sm"
      className="border-transparent bg-transparent text-muted-foreground group-hover:text-primary after:absolute after:inset-0 after:content-['']"
    />
  )
}

/**
 * /management/gazdasag (artboards Rangok, RangokSzezon, MobilRangok): the shop's ranks in the API's order (= the shop's
 * order), a table from lg and one card per rank below it (one tree, chosen by useCompactList); a rank's pencil opens its own
 * page, "Új rang" the create page.
 */
export function ManagementRanksPage() {
  const ranks = useManagementRanks()
  const data = ranks.data
  const mobile = useCompactList()

  return (
    <>
      <PageHeader title="Gazdaság" />
      <div className="flex flex-col gap-4 md:gap-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="text-[15px] font-bold text-foreground">Rangok</h2>
          <Link
            to={MANAGEMENT_PAGES.newRank}
            onClick={blurAfterPointerClick}
            className={cn(goldButtonClass, 'max-md:w-full')}
          >
            <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
            Új rang
          </Link>
        </div>

        {!data && ranks.isFetched ? (
          <Card>
            <LoadError message={FAILED} onRetry={() => void ranks.refetch()} retrying={ranks.isFetching} />
          </Card>
        ) : data?.length === 0 ? (
          <Card>
            <EmptyState icon={faHatWizard} title="Még nincs rang" text="Az „Új rang” gombbal adhatod hozzá az elsőt." />
          </Card>
        ) : (
          <Card aria-busy={!data}>
            {!data && <p className="sr-only">Betöltés…</p>}
            {mobile ? <RankCards ranks={data} /> : <RanksTable ranks={data} />}
            {data && (
              <CardFooter>
                {/* Too long for one line on a phone, the note wraps under the count instead of squeezing it. */}
                <div className="flex w-full flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5">
                  <span>{data.length} rang a boltban</span>
                  <span className="ml-auto text-right max-lg:ml-0 max-lg:text-left">
                    Súly: a LuckPerms-csoport súlya. A játék a nagyobb súlyú rangot mutatja.
                  </span>
                </div>
              </CardFooter>
            )}
          </Card>
        )}
      </div>
    </>
  )
}

/** The table (a box of its own scrolls it sideways); skeleton rows while the first answer is on its way. */
function RanksTable({ ranks }: { ranks: ManagementRank[] | undefined }) {
  // One moment for every row, so a season ending while the page is open reads the same everywhere.
  const now = new Date()

  return (
    <ScrollX className="relative">
      <table className={cn(tableClass, 'min-w-200')}>
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className={thClass}>
                {column}
              </th>
            ))}
            <th scope="col" className={thClass}>
              <span className="sr-only">Szerkesztés</span>
            </th>
          </tr>
        </thead>
        <tbody>{ranks ? ranks.map((rank) => <Row key={rank.group} rank={rank} now={now} />) : <SkeletonRows />}</tbody>
      </table>
    </ScrollX>
  )
}

function Row({ rank, now }: { rank: ManagementRank; now: Date }) {
  return (
    <tr className="group fade-in relative transition-colors hover:bg-raised">
      <td className={cn(tdClass, 'min-w-57.5')}>
        <span className="flex items-center gap-3.5">
          <ListRankMark rank={rank} />
          <span className="font-mono text-[13px] text-muted-foreground">{rank.group}</span>
        </span>
      </td>
      <td className={cn(tdClass, 'tabular-nums')}>{rank.weight === null ? <None /> : rank.weight}</td>
      {/* Up to four lines: a little room above and below, so they do not touch the row's borders. */}
      <td className={cn(tdClass, 'py-2 whitespace-nowrap')}>
        <Prices rank={rank} />
      </td>
      <td className={cn(tdClass, 'whitespace-nowrap')}>
        <Sold rank={rank} now={now} />
      </td>
      <td className={cn(tdClass, 'whitespace-nowrap')}>
        <Holders holders={rank.holders} />
      </td>
      <td className={cn(tdClass, 'w-5 text-right')}>
        <EditLink rank={rank} />
      </td>
    </tr>
  )
}

/** One rank below md, as drawn: the image and group with the pencil, the price lines, then the sale line. */
function RankCards({ ranks }: { ranks: ManagementRank[] | undefined }) {
  const now = new Date()

  if (!ranks) {
    return (
      <div aria-hidden="true">
        {[0, 1, 2].map((card) => (
          <div key={card} className="flex flex-col gap-2.5 border-t border-border py-3.5 pr-3 pl-4">
            <Skeleton className="h-5.75 w-32" />
            <Skeleton className="h-4 w-48" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div>
      {ranks.map((rank) => (
        <div
          key={rank.group}
          className="group fade-in relative flex flex-col gap-2.5 border-t border-border py-3.5 pr-3 pl-4 text-[13px] text-soft first:border-t-0"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              {/* A wide prefix image shrinks to the card at a large text size (the table's cell scrolls instead). */}
              <ListRankMark rank={rank} className="max-w-full min-w-0 shrink object-contain object-left" />
              <span className="font-mono text-[13px] wrap-anywhere text-muted-foreground">{rank.group}</span>
            </span>
            <EditLink rank={rank} />
          </div>
          <Prices rank={rank} />
          <div className="text-muted-foreground">
            <Sold rank={rank} now={now} /> · <Holders holders={rank.holders} /> aktív játékos
            {rank.weight !== null && ` · súly ${rank.weight}`}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The prefix image, or the name plate in the rank's colour when it has none. */
function ListRankMark({ rank, className }: { rank: ManagementRank; className?: string }) {
  return rank.prefixUrl ? (
    <img
      src={rank.prefixUrl}
      alt={rank.name}
      className={cn('h-5.75 w-auto max-w-none shrink-0 [image-rendering:pixelated]', className)}
    />
  ) : (
    <span
      style={accentVars(rank.color)}
      className="inline-block shrink-0 rounded-md bg-(--c) px-2.5 py-1 text-xs font-extrabold tracking-wide text-(--on-c) uppercase"
    >
      {rank.name}
    </span>
  )
}

/**
 * Every option a rank sells for (1-4, shortest first as the API lists them; a permanent rank has one), one line each:
 * "N nap · X rúna" or "Örökre · X rúna", the
 * number bold in the foreground colour, the rest muted. Every discounted option carries its real discount tag; the shortest has none.
 */
function Prices({ rank }: { rank: ManagementRank }) {
  return (
    <ul aria-label="Árak" className="flex flex-col">
      {rank.prices.map((option) => (
        // Every line as tall as the tag (min-h-6), so the last one does not stand apart.
        <li key={option.days} className="flex min-h-6 items-center gap-2.5">
          <span className="text-muted-foreground">
            {option.days === null ? 'Örökre' : `${option.days} nap`} · <b className="font-bold text-foreground tabular-nums">{countFormat.format(option.runes)}</b>{' '}
            rúna
          </span>
          <Discount rank={rank} days={option.days} />
        </li>
      ))}
    </ul>
  )
}

/** The real discount of the `days`-day price, with the true minus sign, as the green tag; nothing without one. */
function Discount({ rank, days }: { rank: ManagementRank; days: number | null }) {
  const discount = discountPercent(rank.prices, days)
  return discount > 0 ? <Tag tone="ok">{`−${discount}%`}</Tag> : null
}

/** "Egész évben", the season's last day as a gold tag, or "Lejárt" in red once the season is over. */
function Sold({ rank, now }: { rank: ManagementRank; now: Date }) {
  if (!rank.seasonEndsAt) return <span>Egész évben</span>
  if (seasonOver(rank, now)) return <Tag tone="danger">Lejárt</Tag>
  return <Tag tone="gold">{seasonLastDayText(rank.seasonEndsAt)}</Tag>
}

/** The count of active players: a zero is muted, more is bold in the foreground colour; unreadable is the dash. */
function Holders({ holders }: { holders: number | null }) {
  if (holders === null) return <NoData />
  return (
    <span className={cn('tabular-nums', holders > 0 ? 'font-bold text-foreground' : 'text-muted-foreground')}>
      {countFormat.format(holders)}
    </span>
  )
}

function SkeletonRows() {
  return [0, 1, 2].map((row) => (
    <tr key={row} aria-hidden="true">
      {[...COLUMNS, 'Szerkesztés'].map((column) => (
        <td key={column} className={tdClass}>
          <Skeleton className="h-4 w-16" />
        </td>
      ))}
    </tr>
  ))
}
