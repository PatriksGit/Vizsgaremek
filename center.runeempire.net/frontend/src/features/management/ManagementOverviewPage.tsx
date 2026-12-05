import { faArrowRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { NoData } from '@/components/app/NoData'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { formMessage } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { ActionRow } from './ActionRow'
import { useManagementOverview, type ManagementOverview } from './overviewApi'
import { Card, CardHeader, Dot, LoadError, PageHeader, RankImage, StatTile } from './ui'

const FAILED = 'Az áttekintést most nem sikerült betölteni.'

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
      className="flex-1"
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
        <div className="border-t border-border px-5 py-3.5 text-muted-foreground">Még nincs bejegyzés.</div>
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
    <li className="flex min-h-14 items-center justify-between gap-3 border-t border-border px-5">
      <RankImage group={item.group} />
      <span
        className={cn(
          'font-bold tabular-nums',
          item.holders !== null && item.holders > 0 ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {count(item.holders)}
      </span>
    </li>
  )
}

/** ONE tall card: the active holders' count, "N rang a boltban", then a row per shop rank (no bars). */
function ActiveRanks({ ranks }: { ranks: ManagementOverview['ranks'] | undefined }) {
  return (
    // Its own height from lg (self-start): stretched to the left column it ended in an empty block.
    <Card aria-label="Aktív rang" className="flex flex-col lg:self-start">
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
        <p className="border-t border-border px-5 py-3.5 text-muted-foreground">Most nincs rang a boltban.</p>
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
  const error = useLastError(overview)
  const data = overview.data

  if (!data && overview.isFetched) {
    return (
      <>
        <PageHeader title="Áttekintés" />
        <Card>
          <LoadError message={formMessage(error, FAILED)} onRetry={() => void overview.refetch()} retrying={overview.isFetching} />
        </Card>
      </>
    )
  }

  const tile = (label: ReactNode, value: ReactNode | undefined, hint?: ReactNode) => (
    <StatTile size="lg" label={label} hint={data ? hint : <Skeleton className="h-4 w-36" />}>
      {data ? value : <ValueSkeleton />}
    </StatTile>
  )

  return (
    <>
      <PageHeader title="Áttekintés" />
      {!overview.isFetched && <p className="sr-only">Betöltés…</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <section aria-label="Számok" className="grid grid-cols-2 gap-4 lg:gap-5">
            {tile(
              'Regisztrált játékos',
              data && countFormat.format(data.players.total),
              data && <NewPlayers count={data.players.new_last_7_days} />,
            )}
            {tile(
              <>
                <Dot tone="ok" />
                Most online
              </>,
              data && countFormat.format(data.online),
            )}
          </section>
          <RecentActions actions={data?.recent_actions} now={data ? new Date(data.answeredAt) : undefined} />
        </div>
        <ActiveRanks ranks={data?.ranks} />
      </div>
    </>
  )
}
