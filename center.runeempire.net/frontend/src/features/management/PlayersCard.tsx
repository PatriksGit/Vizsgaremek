import { faChevronRight, faUserPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { focusRing } from '@/components/app/interactive'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { ManagementOverview } from './overviewApi'
import { RegistrationsChart, RegistrationsChartSkeleton } from './RegistrationsChart'
import { Card, Dot } from './ui'

/** The "+N az elmúlt 7 napban" line: green only above zero, muted at zero. */
function NewPlayers({ count: joined }: { count: number }) {
  return (
    <span className={cn(joined > 0 && 'font-semibold text-ok')}>+{countFormat.format(joined)} az elmúlt 7 napban</span>
  )
}

/** "25% a regisztráltakból"; "<1%" when someone is online but the share rounds to 0; nothing without registrations. */
function onlineShare(online: number, total: number) {
  if (total === 0) return undefined
  const percent = Math.round((online / total) * 100)
  return `${online > 0 && percent === 0 ? '<1' : percent}% a regisztráltakból`
}

/**
 * One header number, the whole of it a link (Regisztrált to the players page, Most online to it filtered): the label,
 * the value 36 px bold and a quiet line whose room is kept when empty, so the two line up. The text starts on the card
 * title's 20 px line (8 px grid inset + 12 px); a sunken hover and the chevron that nudges.
 */
function NumberLink({ to, label, value, hint }: { to: string; label: ReactNode; value: ReactNode; hint: ReactNode }) {
  return (
    <Link to={to} className={cn('group relative block min-w-0 rounded-[10px] outline-none', focusRing)}>
      <div className="flex h-full flex-col rounded-[10px] px-3 py-5 transition-colors group-hover:bg-sunken">
        <span className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">{label}</span>
        <div className="mt-2 -ml-px text-4xl leading-[1.1] font-bold tracking-tight wrap-anywhere text-foreground">{value}</div>
        <div className="mt-1.5 min-h-4.75 text-[13px] text-muted-foreground">{hint}</div>
      </div>
      <FontAwesomeIcon
        icon={faChevronRight}
        aria-hidden="true"
        className="absolute top-5 right-3 size-3.5 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
      />
    </Link>
  )
}

/**
 * The Áttekintés' "Játékosok" card (2026-12-06): the registered and online counts as two links in its header, the
 * registrations per month under them (RegistrationsChart). Skeletons while the answer is on its way.
 */
export function PlayersCard({ players, online }: { players: ManagementOverview['players'] | undefined; online: number | undefined }) {
  const loaded = players !== undefined && online !== undefined
  return (
    <Card title="Játékosok" className="xl:col-start-1 xl:row-start-1">
      <div className="grid grid-cols-1 gap-x-1 px-2 sm:grid-cols-2">
        <NumberLink
          to={MANAGEMENT_PAGES.players}
          label="Regisztrált játékos"
          value={loaded ? countFormat.format(players.total) : <Skeleton className="h-9 w-24" />}
          hint={loaded ? <NewPlayers count={players.new_last_7_days} /> : <Skeleton className="h-4 w-36" />}
        />
        <NumberLink
          to={`${MANAGEMENT_PAGES.players}?allapot=online`}
          label={
            <>
              <Dot tone="ok" />
              Most online
            </>
          }
          value={loaded ? countFormat.format(online) : <Skeleton className="h-9 w-24" />}
          hint={loaded ? onlineShare(online, players.total) : <Skeleton className="h-4 w-36" />}
        />
      </div>
      <div className="border-t border-border px-5 pt-4 pb-5">
        {!loaded ? (
          <RegistrationsChartSkeleton />
        ) : players.by_month.length === 0 ? (
          <EmptyState icon={faUserPlus} title="Még nincs regisztrált játékos" />
        ) : (
          <RegistrationsChart months={players.by_month} />
        )}
      </div>
    </Card>
  )
}
