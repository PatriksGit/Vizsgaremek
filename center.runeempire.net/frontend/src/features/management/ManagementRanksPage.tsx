import { faPencil, faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { NoData } from '@/components/app/NoData'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES, managementRankPage } from '@/features/app/nav'
import { seasonLastDayText, seasonOver } from '@/features/ranks/dates'
import { accentVars, discountPercent } from '@/features/ranks/shop'
import { useIsMobile } from '@/hooks/use-mobile'
import { formMessage } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { blurAfterPointerClick } from '@/lib/focus'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { goldButtonClass, tableClass, tdClass, thClass } from './look'
import { None } from './None'
import { useManagementRanks, type ManagementRank } from './ranksApi'
import { Card, CardFooter, IconLink, PageTitle, Tag } from './ui'

const FAILED = 'A rangokat most nem sikerült betölteni.'

/** The table's columns (written in capitals by CSS, so a screen reader reads words, not letters). The last one is the pencil. */
const COLUMNS = ['Rang', 'Súly', '30 nap', '90 nap', 'Kapható', 'Aktív játékos']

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
      className="border-transparent bg-transparent text-muted-foreground after:absolute after:inset-0 after:content-['']"
    />
  )
}

/**
 * /management/rangok (artboards Rangok, RangokSzezon, MobilRangok): the shop's ranks in the API's order (= the shop's
 * order), a table from md and one card per rank below it (one tree, chosen by useIsMobile); a rank's pencil opens its own
 * page, "Új rang" the create page.
 */
export function ManagementRanksPage() {
  const ranks = useManagementRanks()
  const error = useLastError(ranks)
  const data = ranks.data
  const mobile = useIsMobile()

  return (
    <>
      <PageTitle title="Rangok" />
      <div className="flex flex-col gap-4 md:gap-5">
        <div className="flex md:justify-end">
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
          <p role="alert" className="text-center text-muted-foreground">
            {formMessage(error, FAILED)}
          </p>
        ) : data?.length === 0 ? (
          <p className="text-center text-muted-foreground">Még nincs rang.</p>
        ) : (
          <Card aria-busy={!data}>
            {!data && <p className="sr-only">Betöltés…</p>}
            {mobile ? <RankCards ranks={data} /> : <RanksTable ranks={data} />}
            {data && <CardFooter>{data.length} rang a boltban</CardFooter>}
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
    <div className="overflow-x-auto">
      <table className={cn(tableClass, 'min-w-225')}>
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
    </div>
  )
}

function Row({ rank, now }: { rank: ManagementRank; now: Date }) {
  const price30 = rank.prices.find((price) => price.days === 30)
  const price90 = rank.prices.find((price) => price.days === 90)

  return (
    <tr className="relative transition-colors hover:bg-raised/40">
      <td className={cn(tdClass, 'min-w-57.5')}>
        <span className="flex items-center gap-3.5">
          <RankMark rank={rank} />
          <span className="font-mono text-[12.5px] text-muted-foreground">{rank.group}</span>
        </span>
      </td>
      <td className={cn(tdClass, 'tabular-nums')}>{rank.weight === null ? <None /> : rank.weight}</td>
      <td className={cn(tdClass, 'whitespace-nowrap')}>{price30 ? <Runes runes={price30.runes} /> : <None />}</td>
      <td className={cn(tdClass, 'whitespace-nowrap')}>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {price90 ? <Runes runes={price90.runes} /> : <None />}
          <Discount rank={rank} />
        </span>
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

/** One rank below md, as drawn: the image and group with the pencil, the prices, then the sale line. */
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
      {ranks.map((rank) => {
        const price30 = rank.prices.find((price) => price.days === 30)
        const price90 = rank.prices.find((price) => price.days === 90)
        return (
          <div
            key={rank.group}
            className="relative flex flex-col gap-2.5 border-t border-border py-3.5 pr-3 pl-4 text-[13px] text-soft first:border-t-0"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-3">
                <RankMark rank={rank} />
                <span className="truncate font-mono text-[12.5px] text-muted-foreground">{rank.group}</span>
              </span>
              <EditLink rank={rank} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <span>30 nap: {price30 ? <Runes runes={price30.runes} /> : <None />}</span>
              <span className="inline-flex items-center gap-2">
                90 nap: {price90 ? <Runes runes={price90.runes} /> : <None />}
                <Discount rank={rank} />
              </span>
            </div>
            <div className="text-muted-foreground">
              <Sold rank={rank} now={now} /> · <Holders holders={rank.holders} /> aktív játékos
              {rank.weight !== null && ` · súly ${rank.weight}`}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** The prefix image, or the name plate in the rank's colour when it has none. */
function RankMark({ rank }: { rank: ManagementRank }) {
  return rank.prefixUrl ? (
    <img src={rank.prefixUrl} alt={rank.name} className="h-5.75 w-auto max-w-none shrink-0 [image-rendering:pixelated]" />
  ) : (
    <span
      style={accentVars(rank.color)}
      className="inline-block shrink-0 rounded-md bg-(--c) px-2.5 py-1 text-xs font-extrabold tracking-wide text-(--on-c) uppercase"
    >
      {rank.name}
    </span>
  )
}

/** The price: the number bold in the foreground colour, "rúna" muted. */
function Runes({ runes }: { runes: number }) {
  return (
    <span className="text-muted-foreground">
      <b className="font-bold text-foreground tabular-nums">{countFormat.format(runes)}</b> rúna
    </span>
  )
}

/** The real discount of the 90-day price, with the true minus sign, as the green tag; nothing without one. */
function Discount({ rank }: { rank: ManagementRank }) {
  const discount = discountPercent(rank.prices, 90)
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
