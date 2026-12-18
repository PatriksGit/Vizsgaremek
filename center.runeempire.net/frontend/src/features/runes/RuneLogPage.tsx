import {
  faArrowDown,
  faArrowUp,
  faCartShopping,
  faClockRotateLeft,
  faCoins,
  faHatWizard,
  faInbox,
  faPaperPlane,
  faScaleBalanced,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useId } from 'react'

import { BackLink } from '@/components/app/BackLink'
import { BalanceBar } from '@/components/app/BalanceBar'
import { EmptyState } from '@/components/app/EmptyState'
import { focusRing } from '@/components/app/interactive'
import { PageTitle } from '@/components/app/PageTitle'
import { Panel, quietTileLook } from '@/components/app/Panel'
import { Pill } from '@/components/app/Pill'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { site } from '@/config/site'
import { useMyBalance } from '@/features/home/api'
import { formMessage } from '@/lib/api'
import { budapestClock, budapestDayHeading, countFormat, dateOrDash, groupByBudapestDay } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

import { type RuneMovement, useRuneLog } from './api'

/**
 * How each kind reads. `who` is what the named player (`by`) was in it: staff for a credit, a debit and a set balance; the
 * other player of a payment only when it was made on the website (the game does not write down who it was).
 */
const KINDS: Record<RuneMovement['kind'], { title: string; icon: IconDefinition; who?: string }> = {
  credit: { title: 'Jóváírás', icon: faArrowDown, who: 'Staff' },
  debit: { title: 'Levonás', icon: faArrowUp, who: 'Staff' },
  purchase: { title: 'Játékbeli vásárlás', icon: faCartShopping },
  rank: { title: 'Rangvásárlás', icon: faHatWizard },
  sent: { title: 'Rúnát küldtél', icon: faPaperPlane, who: 'Neki' },
  received: { title: 'Rúnát kaptál', icon: faInbox, who: 'Tőle' },
  set: { title: 'Egyenleg beállítva', icon: faScaleBalanced, who: 'Staff' },
  other: { title: 'Rúnamozgás', icon: faCoins },
}

/** The page's buttons: a pill, like the other player pages' ones. */
const buttonClass = 'h-10 rounded-full px-5 font-bold'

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
      <title>{`Napló | ${site.name}`}</title>
      <BackLink to="/runak" className="md:hidden">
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
              <div className="flex flex-col items-center gap-2">
                <Button
                  variant="outline"
                  disabled={log.isFetchingNextPage}
                  // Disabled it would drop the focus while the older ones load, back to the top of the page.
                  focusableWhenDisabled
                  onClick={() => void log.fetchNextPage()}
                  className={cn(buttonClass, 'data-disabled:opacity-50')}
                >
                  {log.isFetchingNextPage ? 'Betöltés…' : 'Régebbiek betöltése'}
                </Button>
                {log.isFetchNextPageError && (
                  <p role="alert" className="text-center text-sm text-danger">
                    {formMessage(log.error)}
                  </p>
                )}
              </div>
            )}
          </>
        )
      ) : log.isFetched ? (
        <Panel as="section" className="flex flex-col items-start gap-4">
          <p role="alert" className="text-muted-foreground">
            A naplót most nem sikerült betölteni.
          </p>
          <Button disabled={log.isFetching} focusableWhenDisabled onClick={() => void log.refetch()} className={cn(buttonClass, 'data-disabled:opacity-50')}>
            Újrapróbálás
          </Button>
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
          <Skeleton className="size-10 shrink-0 rounded-xl" />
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

function MovementRow({ movement: { kind, amount, balance_before: before, balance_after: after, by, rank, at } }: { movement: RuneMovement }) {
  // A kind a later backend sends reads as the plain one, never a crash.
  const { title, icon, who } = KINDS[kind] ?? KINDS.other

  return (
    <li className="fade-in flex items-center gap-3 px-4 py-3.5 md:gap-4 md:px-5">
      <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', quietTileLook)}>
        <FontAwesomeIcon icon={icon} className="size-4" />
      </span>
      {/* Where the two do not fit side by side (a narrow phone, a very large amount) the amount goes under the text. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
        {/* 30: the text's room on a 360 px phone. "Hamarosan megkapod" is one line and needs more, or it would reach the amount. */}
        <div className={cn('flex flex-1 flex-col gap-0.5', rank?.status === 'pending' ? 'min-w-35' : 'min-w-30')}>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold wrap-anywhere text-foreground">
            {rank ? `${rank.name} rang${rank.days === null ? '' : `\u00a0· ${rank.days}\u00a0nap`}` : title}
            {rank && <RankStatus status={rank.status} />}
          </span>
          <span className="text-[13px] text-muted-foreground">
            <time dateTime={at} className="whitespace-nowrap">
              {dateOrDash(at, budapestClock)}
            </time>
            {/* After the time: a long name wraps behind its label, and no line starts with the dot. */}
            {by && <span className="wrap-anywhere">{`\u00a0· ${who ? `${who}: ` : ''}${by}`}</span>}
          </span>
          {rank?.status === 'failed' && (
            <span className="text-[13px] text-danger">
              A rangot nem kaptad meg. Írj nekünk{' '}
              <a
                href={site.discordInviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn('rounded-sm font-bold underline underline-offset-2 hover:text-foreground', focusRing)}
              >
                Discordon
              </a>
              .
            </span>
          )}
        </div>
        <div className="ml-auto flex shrink-0 flex-col items-end gap-0.5 whitespace-nowrap tabular-nums">
          {amount === null ? (
            <span className="font-extrabold text-foreground">{countFormat.format(after)} rúna</span>
          ) : (
            <>
              <span className={cn('font-extrabold', amount < 0 ? 'text-danger' : 'text-ok')}>
                {amount < 0 ? '−' : '+'}
                {countFormat.format(Math.abs(amount))} rúna
              </span>
              {before !== null && (
                <span className="text-[13px] text-muted-foreground">
                  <span className="sr-only">Egyenleg: </span>
                  {countFormat.format(before)} → {countFormat.format(after)}
                </span>
              )}
            </>
          )}
        </div>
      </div>
    </li>
  )
}

function RankStatus({ status }: { status: 'pending' | 'delivered' | 'failed' }) {
  if (status === 'delivered') return <Pill tone="ok">Megkaptad</Pill>
  if (status === 'failed') return <Pill className="bg-danger/12 text-danger">Sikertelen</Pill>
  return <Pill tone="quiet" className="whitespace-nowrap">Hamarosan megkapod</Pill>
}
