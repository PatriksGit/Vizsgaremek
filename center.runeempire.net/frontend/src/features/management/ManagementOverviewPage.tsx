import { faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { NoData } from '@/components/app/NoData'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES, managementPlayerPage } from '@/features/app/nav'
import { accentVars } from '@/features/ranks/shop'
import { formMessage } from '@/lib/api'
import { budapestDayAndTime, countFormat, dateOrDash } from '@/lib/budapest'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { actionText } from './actionText'
import { useManagementOverview, type ManagementOverview } from './overviewApi'
import { Card, CardRow, Dot, PageTitle } from './ui'

const FAILED = 'Az áttekintést most nem sikerült betölteni.'

/** A count, or the dash when LuckPerms gave none. */
function count(value: number | null) {
  return value === null ? <NoData /> : countFormat.format(value)
}

/** One of the three numbers: its label, the big value and a line under it. `undefined` data = still loading. */
function StatCard({ label, dot, value, note }: { label: string; dot?: boolean; value?: ReactNode; note?: ReactNode }) {
  return (
    <Card className="p-5">
      <p className="flex items-center gap-2 font-semibold text-muted-foreground">
        {dot && <Dot tone="ok" />}
        {label}
      </p>
      {value === undefined ? (
        <>
          <Skeleton className="mt-2 h-9 w-24" />
          <Skeleton className="mt-3 h-4 w-36" />
        </>
      ) : (
        <>
          <p className="mt-1.5 text-3xl leading-tight font-extrabold text-foreground">{value}</p>
          {note && <p className="mt-2 text-sm text-muted-foreground">{note}</p>}
        </>
      )}
    </Card>
  )
}

/** The gold strip: shown only while a manager has no 2FA; every name leads to that player's page. */
function TwoFactorWarning({ names }: { names: string[] }) {
  return (
    <div className="flex min-h-14 items-center gap-3.5 rounded-xl border border-primary/30 bg-primary/10 px-5 py-3">
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-primary" />
      <p className="min-w-0 flex-1 text-soft">
        <b className="text-foreground">{names.length} management fiókon nincs bekapcsolva a 2FA</b>
        {' · '}
        {names.map((name, index) => (
          <span key={name}>
            {index > 0 && ', '}
            <Link
              to={managementPlayerPage(name)}
              className={cn(
                'rounded-sm text-primary hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center',
                focusRing,
              )}
            >
              {name}
            </Link>
          </span>
        ))}
      </p>
    </div>
  )
}

function RecentActions({ actions }: { actions: ManagementOverview['recent_actions'] | undefined }) {
  return (
    <Card title="Friss staff műveletek" className="flex-[2_1_32rem]">
      {actions === undefined &&
        [0, 1, 2].map((row) => (
          <CardRow key={row} aria-hidden="true">
            <Skeleton className="size-8 shrink-0" />
            <Skeleton className="h-4 flex-1" />
          </CardRow>
        ))}
      {actions?.length === 0 && <CardRow className="text-muted-foreground">Még nincs bejegyzés.</CardRow>}
      {actions?.map((action) => (
        <CardRow key={action.id}>
          <PlayerHead name={action.manager.name} className="size-8 rounded-sm" />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-foreground">{actionText(action)}</span>
          <span className="shrink-0 text-sm text-muted-foreground">{dateOrDash(action.created_at, budapestDayAndTime)}</span>
        </CardRow>
      ))}
      <CardRow className="justify-end">
        <Link
          to={MANAGEMENT_PAGES.log}
          className={cn(
            'inline-flex items-center gap-2 rounded-sm font-bold text-primary hover:underline max-md:min-h-11',
            focusRing,
          )}
        >
          Teljes napló
          <FontAwesomeIcon icon={faChevronRight} className="size-3" aria-hidden="true" />
        </Link>
      </CardRow>
    </Card>
  )
}

/** One bar per shop rank, in the API's order; the widest is the largest count, in the rank's colour or the site gold. */
function RankBars({ items }: { items: ManagementOverview['ranks']['items'] | undefined }) {
  const widest = Math.max(0, ...(items ?? []).map((item) => item.holders ?? 0))
  return (
    <Card title="Aktív rangok" className="flex-[1_1_20rem]">
      {items === undefined && (
        <div aria-hidden="true" className="flex flex-col gap-4 px-5 pb-5">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-3 w-full" />
          ))}
        </div>
      )}
      {items?.length === 0 && <p className="px-5 pb-5 text-muted-foreground">Most nincs rang a boltban.</p>}
      {items && items.length > 0 && (
        <ul className="grid grid-cols-[5.25rem_minmax(0,1fr)_2rem] items-center gap-x-3 gap-y-4 px-5 pb-5">
          {items.map((item) => (
            // A row of the grid: display: contents keeps the three cells on the list's columns.
            <li key={item.group} className="contents">
              <span className="truncate font-bold text-foreground">{item.name}</span>
              <span
                role="img"
                aria-label={item.holders === null ? `${item.name}: nincs adat` : `${item.name}: ${item.holders} játékos`}
                className="h-3 rounded-md bg-sunken"
                style={accentVars(item.color)}
              >
                <span
                  className="block h-3 rounded-md"
                  style={{
                    width: widest > 0 && item.holders ? `${(item.holders / widest) * 100}%` : '0%',
                    backgroundColor: 'var(--c)',
                  }}
                />
              </span>
              <span className="text-right font-bold text-foreground">{count(item.holders)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** /management: the dashboard (artboard Main). Its own parts only: the frame gives the <main>. */
export function ManagementOverviewPage() {
  const overview = useManagementOverview()
  const error = useLastError(overview)
  const data = overview.data

  if (!data && overview.isFetched) {
    return (
      <>
        <PageTitle title="Áttekintés" />
        <p role="alert" className="text-center text-muted-foreground">
          {formMessage(error, FAILED)}
        </p>
      </>
    )
  }

  return (
    <>
      <PageTitle title="Áttekintés" />
      {!overview.isFetched && <p className="sr-only">Betöltés…</p>}

      {data && data.managers_without_two_factor.length > 0 && <TwoFactorWarning names={data.managers_without_two_factor} />}

      <section aria-label="Számok" className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Regisztrált játékos"
          value={data && countFormat.format(data.players.total)}
          note={data && <span className="text-ok">+{countFormat.format(data.players.new_last_7_days)} az elmúlt 7 napban</span>}
        />
        <StatCard label="Most online" dot value={data && countFormat.format(data.online)} />
        <StatCard
          label="Aktív rang"
          value={data && count(data.ranks.holders_total)}
          note={data && `${countFormat.format(data.ranks.in_shop)} rang a boltban`}
        />
      </section>

      <div className="flex flex-wrap items-start gap-4">
        <RecentActions actions={data?.recent_actions} />
        <RankBars items={data?.ranks.items} />
      </div>
    </>
  )
}
