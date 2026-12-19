import { faClockRotateLeft } from '@fortawesome/free-solid-svg-icons'
import { useId } from 'react'

import { BackLink } from '@/components/app/BackLink'
import { BalanceBar } from '@/components/app/BalanceBar'
import { EmptyState } from '@/components/app/EmptyState'
import { LoadError } from '@/components/app/LoadError'
import { LoadMore } from '@/components/app/LoadMore'
import { PageTitle } from '@/components/app/PageTitle'
import { Panel } from '@/components/app/Panel'
import { Skeleton } from '@/components/ui/skeleton'
import { PAGES } from '@/features/app/nav'
import { useMyBalance } from '@/features/home/api'
import { budapestDayHeading, groupByBudapestDay } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

import { useRuneLog } from './api'
import { MovementRow } from './MovementRow'

/**
 * The player's Napló (owner, 2026-12-18: the credits, the debits, the rank purchases "meg ilyenek"): their rune
 * movements in the game and on the website, newest first under their (Budapest) day, each with the balance before and after it.
 */
export function RuneLogPage() {
  const balance = useMyBalance()
  const log = useRuneLog()
  const id = useId()
  const pages = log.data?.pages
  const movements = pages?.flatMap((page) => page.data)

  return (
    <div className="mx-auto flex w-full max-w-220 flex-col gap-5 lg:mt-6">
      <BackLink to={PAGES.runes} className="md:hidden">
        Vissza: Rúnák
      </BackLink>
      <PageTitle>Napló</PageTitle>
      <BalanceBar balance={balance} />

      {pages && movements ? (
        movements.length === 0 ? (
          <Panel as="section" className="content-in p-0" style={enterAfter(200)}>
            <EmptyState
              icon={faClockRotateLeft}
              title="Még nincs rúnamozgásod"
              text="Itt látod majd, ha rúnát kapsz, küldesz, vagy rangot veszel."
            />
          </Panel>
        ) : (
          <>
            <Panel as="section" aria-label="Rúnamozgások" className="content-in overflow-hidden p-0" style={enterAfter(200)}>
              {/* "Ma" by the newest page's moment on the server's clock, not the visitor's. */}
              {groupByBudapestDay(movements, (movement) => movement.at).map((day, index) => (
                <div key={day.key} className={cn(index > 0 && 'border-t border-border')}>
                  <h2 id={`${id}-${day.key}`} className="flex min-h-10 items-center bg-sidebar px-4 text-[13px] font-bold text-soft md:px-5">
                    {day.date ? budapestDayHeading(day.date, new Date(pages[0].answeredAt)) : NO_DATA}
                  </h2>
                  <ul aria-labelledby={`${id}-${day.key}`} className="divide-y divide-border border-t border-border">
                    {day.rows.map((movement) => (
                      <MovementRow key={movement.id} movement={movement} />
                    ))}
                  </ul>
                </div>
              ))}
            </Panel>
            {log.hasNextPage && (
              // Room for the line a failed load puts under the button, so the footer stays where it is.
              <div className="min-h-17">
                <LoadMore list={log} />
              </div>
            )}
          </>
        )
      ) : log.isFetched ? (
        <Panel as="section" className="p-0">
          <LoadError message="A naplót most nem sikerült betölteni." query={log} />
        </Panel>
      ) : (
        <LoadingRows />
      )}
    </div>
  )
}

/** The log's own shape while it loads: a day's heading and its rows, enough to keep the footer below the window, so it does not jump. */
function LoadingRows() {
  return (
    <Panel aria-busy="true" className="overflow-hidden p-0">
      <span className="sr-only">betöltés…</span>
      <div className="h-10 bg-sidebar" />
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 border-t border-border px-4 py-3.5 md:gap-4 md:px-5">
          <Skeleton className="size-10 shrink-0 rounded-[10px]" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-32 rounded" />
            <Skeleton className="h-3 w-20 rounded" />
          </div>
          <Skeleton className="h-4 w-20 rounded" />
        </div>
      ))}
    </Panel>
  )
}
