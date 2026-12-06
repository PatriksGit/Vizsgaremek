import { faArrowRight, faChevronRight, faClockRotateLeft, faHatWizard } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { NoData } from '@/components/app/NoData'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES, managementRankPage } from '@/features/app/nav'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { ActionRow } from './ActionRow'
import { CountriesCard } from './CountriesCard'
import { useManagementOverview, type ManagementOverview } from './overviewApi'
import { rowLinkClass, tileGridClass } from './look'
import { Card, CardHeader, Dot, EmptyState, LoadError, PageHeader, RankImage, StatTile } from './ui'

const FAILED = 'Nem sikerült betölteni az áttekintést.'

/** Makes a link's ::after cover its whole row (the row's li is `relative`), like the players table's rows. */
const stretchedLink = "after:absolute after:inset-0 after:content-['']"

/** A count, or the dash when LuckPerms gave none. */
function count(value: number | null) {
  return value === null ? <NoData /> : countFormat.format(value)
}

/** The "+N az elmúlt 7 napban" line: green only above zero, muted at zero. */
function NewPlayers({ count: joined }: { count: number }) {
  return (
    <span className={cn(joined > 0 && 'font-semibold text-ok')}>+{countFormat.format(joined)} az elmúlt 7 napban</span>
  )
}

/** A stat tile's value while the answer is on its way. */
function ValueSkeleton() {
  return <Skeleton className="h-9 w-24" />
}

/** "Friss staff műveletek": the newest staff-log rows (Task 20's ActionRow), "Teljes napló" in the header. */
function RecentActions({ actions, now }: { actions: ManagementOverview['recent_actions'] | undefined; now: Date | undefined }) {
  return (
    <Card
      aria-label="Friss staff műveletek"
      className="lg:col-start-1 lg:row-start-2"
    >
      <CardHeader
        title="Friss staff műveletek"
        action={
          <Link
            to={MANAGEMENT_PAGES.log}
            className={cn(
              'inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-[13.5px] font-bold text-primary hover:text-primary/80',
              focusRing,
            )}
          >
            Teljes napló
            <FontAwesomeIcon icon={faArrowRight} className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />
      {(actions === undefined || now === undefined) &&
        [0, 1, 2].map((row) => (
          <div key={row} aria-hidden="true" className="flex items-center gap-3 border-t border-border px-5 py-3.5">
            <Skeleton className="size-7 shrink-0 rounded-[5px]" />
            <Skeleton className="h-4 flex-1" />
          </div>
        ))}
      {actions?.length === 0 && (
        <div className="border-t border-border">
          <EmptyState icon={faClockRotateLeft} title="Még nincs bejegyzés" />
        </div>
      )}
      {now && actions && actions.length > 0 && (
        <ul className="fade-in">
          {actions.map((action) => (
            <li key={action.id}>
              <ActionRow action={action} now={now} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** One row of the rank card: the rank's image and its holder count (muted at zero, bold foreground above). */
function RankRow({ item }: { item: ManagementOverview['ranks']['items'][number] }) {
  return (
    <li className="group relative flex min-h-14 items-center justify-between gap-3 border-t border-border px-5 transition-colors hover:bg-sunken">
      <Link to={managementRankPage(item.group)} className={cn(rowLinkClass, 'gap-0', stretchedLink)}>
        <RankImage group={item.group} />
      </Link>
      <span
        className={cn(
          'inline-flex items-center gap-3 font-bold tabular-nums',
          item.holders !== null && item.holders > 0 ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {count(item.holders)}
        <FontAwesomeIcon
          icon={faChevronRight}
          aria-hidden="true"
          className="size-3.5 font-normal text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
        />
      </span>
    </li>
  )
}

/** ONE tall card: the active holders' count, "N rang a boltban", then a row per shop rank (no bars). */
function ActiveRanks({ ranks }: { ranks: ManagementOverview['ranks'] | undefined }) {
  return (
    // Its own height from lg (self-start): stretched to the left column it ended in an empty block.
    <Card
      aria-label="Aktív rang"
      className="flex flex-col lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start"
    >
      <div className="p-5">
        <p className="text-[13px] font-medium text-muted-foreground">Aktív rang</p>
        <div className="mt-2 -ml-px text-4xl leading-[1.1] font-bold tracking-tight text-foreground">
          {ranks ? count(ranks.holders_total) : <ValueSkeleton />}
        </div>
        <div className="mt-1.5 min-h-4.75 text-[13px] text-muted-foreground">
          {ranks ? `${countFormat.format(ranks.in_shop)} rang a boltban` : <Skeleton className="h-4 w-32" />}
        </div>
      </div>
      {ranks === undefined &&
        [0, 1, 2, 3].map((row) => (
          <div key={row} aria-hidden="true" className="flex min-h-14 items-center border-t border-border px-5">
            <Skeleton className="h-4 w-full" />
          </div>
        ))}
      {ranks?.items.length === 0 && (
        <div className="border-t border-border">
          <EmptyState icon={faHatWizard} title="Most nincs rang a boltban" />
        </div>
      )}
      {ranks && ranks.items.length > 0 && (
        <ul className="fade-in">
          {ranks.items.map((item) => (
            <RankRow key={item.group} item={item} />
          ))}
        </ul>
      )}
    </Card>
  )
}

/** /management: the dashboard (artboards Main, MainAdatokkal, MobilMain). The frame gives the <main>. */
export function ManagementOverviewPage() {
  const overview = useManagementOverview()
  const data = overview.data

  if (!data && overview.isFetched) {
    return (
      <>
        <PageHeader title="Áttekintés" />
        <Card>
          <LoadError message={FAILED} onRetry={() => void overview.refetch()} retrying={overview.isFetching} />
        </Card>
      </>
    )
  }

  // The whole tile is one link to the players page; Most online opens it filtered to the online players.
  const tile = (to: string, label: ReactNode, value: ReactNode | undefined, hint?: ReactNode) => (
    <Link
      to={to}
      className={cn('group relative block min-w-0 rounded-[14px] outline-none', focusRing)}
    >
      <StatTile
        size="lg"
        label={label}
        hint={data ? hint : <Skeleton className="h-4 w-36" />}
        className="h-full transition-colors group-hover:bg-sunken"
      >
        {data ? value : <ValueSkeleton />}
      </StatTile>
      <FontAwesomeIcon
        icon={faChevronRight}
        aria-hidden="true"
        className="absolute top-5 right-5 size-3.5 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
      />
    </Link>
  )

  return (
    <>
      <PageHeader title="Áttekintés" />
      {!overview.isFetched && <p className="sr-only">Betöltés…</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-5">
        <section aria-label="Számok" className={cn(tileGridClass, 'min-w-0 gap-4 lg:col-start-1 lg:row-start-1 lg:gap-5')}>
          {tile(
            MANAGEMENT_PAGES.players,
            'Regisztrált játékos',
            data && countFormat.format(data.players.total),
            data && <NewPlayers count={data.players.new_last_7_days} />,
          )}
          {tile(
            `${MANAGEMENT_PAGES.players}?allapot=online`,
            <>
              <Dot tone="ok" />
              Most online
            </>,
            data && countFormat.format(data.online),
          )}
        </section>
        <ActiveRanks ranks={data?.ranks} />
        <RecentActions actions={data?.recent_actions} now={data ? new Date(data.answeredAt) : undefined} />
      </div>
      <CountriesCard countries={data?.countries} />
    </>
  )
}
