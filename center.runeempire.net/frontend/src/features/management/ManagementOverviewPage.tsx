import { faArrowRight, faClockRotateLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { focusRing } from '@/components/app/interactive'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { cn } from '@/lib/utils'

import { ActionRow } from './ActionRow'
import { CountriesCard } from './CountriesCard'
import { useManagementOverview, type ManagementOverview } from './overviewApi'
import { PageHeader } from './PageHeader'
import { PlayersCard } from './PlayersCard'
import { ServerStats } from './ServerStats'
import { Card, CardHeader, LoadError } from './ui'

const FAILED = 'Nem sikerült betölteni az áttekintést.'

/** "Friss staff műveletek": the newest staff-log rows (Task 20's ActionRow), "Teljes napló" in the header. */
function RecentActions({ actions, now }: { actions: ManagementOverview['recent_actions'] | undefined; now: Date | undefined }) {
  return (
    // From xl, beside the Játékosok card, it reaches down to that card's bottom (the grid is items-start for the rest), so
    // the two cards end on one line above the tiles and an empty log centres its EmptyState there.
    <Card aria-label="Friss staff műveletek" className="xl:col-start-2 xl:row-start-1 xl:flex xl:flex-col xl:self-stretch">
      <CardHeader
        title="Friss staff műveletek"
        action={
          <Link
            to={MANAGEMENT_PAGES.log}
            className={cn(
              'inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-sm font-bold text-primary hover:text-primary/80',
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
        <div className="flex flex-1 flex-col border-t border-border">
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

  return (
    <>
      <PageHeader title="Áttekintés" />
      {!overview.isFetched && <p className="sr-only">Betöltés…</p>}

      {/* Side by side from xl only: at 1024 the 1/3 column wrapped the actions card's header ("Friss staff / műveletek").
          Below xl everything stacks in DOM order, full width. */}
      <div className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:items-start">
        <PlayersCard players={data?.players} online={data?.online} />
        <div className="xl:col-span-2 xl:row-start-2">
          <ServerStats stats={data?.stats} />
        </div>
        <RecentActions actions={data?.recent_actions} now={data ? new Date(data.answeredAt) : undefined} />
      </div>
      <CountriesCard countries={data?.countries} />
    </>
  )
}
