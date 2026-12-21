import { faPencil } from '@fortawesome/free-solid-svg-icons'

import { NoData } from '@/components/app/NoData'
import { Skeleton } from '@/components/ui/skeleton'
import { managementRankPage } from '@/config/nav'
import { IconLink } from '@/features/management/shared/controls'
import { stretchedLinkClass, tableClass, tdClass, thClass } from '@/features/management/shared/look'
import { None } from '@/features/management/shared/None'
import { ScrollX } from '@/features/management/shared/ScrollX'
import { Tag } from '@/features/management/shared/Tag'
import { useCompactList } from '@/features/management/shared/useCompactList'
import { seasonLastDayText, seasonOver } from '@/features/ranks/dates'
import { accentVars, discountPercent } from '@/features/ranks/shop'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { ManagementRank } from './ranksApi'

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
      className={cn('border-transparent bg-transparent text-muted-foreground group-hover:text-primary', stretchedLinkClass)}
    />
  )
}

type RankListProps = { ranks: ManagementRank[] | undefined; now: Date }

/**
 * The shop's ranks: a table from lg, one card per rank below it; skeletons while the first answer is on its way. `now` is
 * the server's moment of the list (one for every row, so a season reads the same everywhere).
 */
export function RankList({ ranks, now }: RankListProps) {
  return useCompactList() ? <RankCards ranks={ranks} now={now} /> : <RanksTable ranks={ranks} now={now} />
}

/** The table (a box of its own scrolls it sideways); skeleton rows while the first answer is on its way. */
function RanksTable({ ranks, now }: RankListProps) {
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
        <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <ListRankMark rank={rank} />
          <span className="font-mono text-[13px] text-muted-foreground">{rank.group}</span>
        </span>
      </td>
      <td className={cn(tdClass, 'tabular-nums')}>{rank.weight === null ? <None /> : rank.weight}</td>
      <td className={tdClass}>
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

/** One card per rank, as drawn: the image and group with the pencil, the price lines, then the sale line. */
function RankCards({ ranks, now }: RankListProps) {
  if (!ranks) {
    return (
      <div aria-hidden="true">
        {[0, 1, 2].map((card) => (
          // As tall as a card with two prices: the pencil's row, the price lines, the sale line.
          <div key={card} className="flex flex-col gap-2.5 border-t border-border py-3.5 pr-3 pl-5 first:border-t-0">
            <div className="flex h-11 items-center md:h-8">
              <Skeleton className="h-5.75 w-32" />
            </div>
            <Skeleton className="h-14 w-40" />
            <Skeleton className="h-4.75 w-48" />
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
          className="group fade-in relative flex flex-col gap-2.5 border-t border-border py-3.5 pr-3 pl-5 text-[13px] text-soft first:border-t-0"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              {/* A wide prefix image shrinks to the card and a long name plate wraps in it (the table's cell scrolls instead). */}
              <ListRankMark rank={rank} className="max-w-full min-w-0 shrink object-contain object-left wrap-anywhere" />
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
      className={cn(
        'inline-block shrink-0 rounded-md bg-(--c) px-2.5 py-1 text-xs font-extrabold tracking-wide text-(--on-c) uppercase',
        className,
      )}
    >
      {rank.name}
    </span>
  )
}

/**
 * Every option a rank sells for (1-4, shortest first as the API lists them; a permanent rank has one), one line each:
 * "N nap · X rúna" or "Örökre · X rúna", the number bold in the foreground colour, the rest muted. Every discounted
 * option carries its real discount tag; the shortest has none.
 */
function Prices({ rank }: { rank: ManagementRank }) {
  return (
    <ul aria-label="Árak" className="flex flex-col">
      {rank.prices.map((option) => (
        // Every line taller than the tag (24 px), so two tags do not touch. In the table a price never wraps: nowrap on the
        // line itself, because index.css sets text-wrap on every li.
        <li key={option.days} className="flex min-h-7 items-center gap-2.5 lg:whitespace-nowrap">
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

/** One bar per column, as wide as what comes there, so the column heads stay where they are; the prices' as tall as two lines. */
const SKELETON_BARS = ['h-5.75 w-48', 'h-4 w-6', 'h-14 w-40', 'h-4 w-24', 'h-4 w-6', 'h-4 w-4']

function SkeletonRows() {
  return [0, 1, 2, 3].map((row) => (
    <tr key={row} aria-hidden="true">
      {SKELETON_BARS.map((bar, column) => (
        <td key={column} className={tdClass}>
          <Skeleton className={bar} />
        </td>
      ))}
    </tr>
  ))
}
