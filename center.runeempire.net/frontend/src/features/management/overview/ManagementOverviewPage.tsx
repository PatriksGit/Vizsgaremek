import { faArrowRight, faClockRotateLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { focusRing } from '@/components/app/interactive'
import { MANAGEMENT_PAGES } from '@/config/nav'
import { ActionRow, ActionRowSkeletons } from '@/features/management/log/ActionRow'
import { Card, CardHeader, LoadError } from '@/features/management/shared/cards'
import { PageHeader } from '@/features/management/shared/PageHeader'
import type { Answered } from '@/lib/resource'
import { cn } from '@/lib/utils'

import { CountriesCard } from './CountriesCard'
import { useManagementOverview, type ManagementOverview } from './overviewApi'
import { PlayersCard } from './PlayersCard'
import { ServerStats } from './ServerStats'

const FAILED = 'Nem sikerült betölteni az áttekintést.'

/** "Friss staff műveletek": the newest staff-log rows, "Teljes napló" in the header. */
function RecentActions({ overview }: { overview: Answered<ManagementOverview> | undefined }) {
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
      {!overview && <ActionRowSkeletons rows={5} />}
      {overview?.recent_actions.length === 0 && (
        <div className="flex flex-1 flex-col border-t border-border">
          <EmptyState icon={faClockRotateLeft} title="Még nincs bejegyzés" />
        </div>
      )}
      {overview && overview.recent_actions.length > 0 && (
        <ul className="fade-in">
          {overview.recent_actions.map((action) => (
            <li key={action.id}>
              <ActionRow action={action} now={new Date(overview.answeredAt)} />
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
          <LoadError message={FAILED} query={overview} />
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
        <RecentActions overview={data} />
      </div>
      <CountriesCard countries={data?.countries} />
    </>
  )
}
