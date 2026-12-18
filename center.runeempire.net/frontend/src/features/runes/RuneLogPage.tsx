import {
  faArrowDown,
  faArrowUp,
  faCartShopping,
  faCoins,
  faHatWizard,
  faPaperPlane,
  faScaleBalanced,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { BalanceBar } from '@/components/app/BalanceBar'
import { Panel, quietTileLook } from '@/components/app/Panel'
import { Pill } from '@/components/app/Pill'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { site } from '@/config/site'
import { useMyBalance } from '@/features/home/api'
import { formMessage } from '@/lib/api'
import { budapestDayAndTime, countFormat, dateOrDash } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { type RuneMovement, useRuneLog } from './api'

/** How each kind reads. The other player of a payment stands under it when it was made on the website (`by`). */
const KINDS: Record<RuneMovement['kind'], { title: string; icon: IconDefinition }> = {
  credit: { title: 'Jóváírás', icon: faArrowDown },
  debit: { title: 'Levonás', icon: faArrowUp },
  purchase: { title: 'Játékbeli vásárlás', icon: faCartShopping },
  rank: { title: 'Rangvásárlás', icon: faHatWizard },
  sent: { title: 'Rúnát küldtél', icon: faPaperPlane },
  received: { title: 'Rúnát kaptál', icon: faArrowDown },
  set: { title: 'Egyenleg beállítva', icon: faScaleBalanced },
  other: { title: 'Rúnamozgás', icon: faCoins },
}

/**
 * The player's Napló (owner, 2026-12-18: the credits, the debits, the rank purchases "meg ilyenek"): their rune
 * movements in the game and on the website, newest first, each with the balance before and after it.
 */
export function RuneLogPage() {
  const balance = useMyBalance()
  const log = useRuneLog()
  const movements = log.data?.pages.flatMap((page) => page.data)

  return (
    <div className="flex flex-col gap-5">
      <title>{`Napló | ${site.name}`}</title>
      <h1 className="font-heading text-4xl text-foreground">Napló</h1>
      <BalanceBar balance={balance} />

      {movements ? (
        movements.length === 0 ? (
          <Panel as="section">
            <p className="text-muted-foreground">Még nincs rúnamozgásod.</p>
          </Panel>
        ) : (
          <>
            <Panel as="section" className="content-in p-0 md:p-0" style={enterAfter(200)}>
              <ul aria-label="Rúnamozgások" className="divide-y divide-border">
                {movements.map((movement) => (
                  <MovementRow key={movement.id} movement={movement} />
                ))}
              </ul>
            </Panel>
            {log.hasNextPage && (
              <div className="flex flex-col items-center gap-2">
                <Button variant="outline" disabled={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>
                  Régebbiek betöltése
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
          <p className="text-muted-foreground">A naplót most nem sikerült betölteni.</p>
          <Button disabled={log.isFetching} onClick={() => void log.refetch()}>
            Újrapróbálás
          </Button>
        </Panel>
      ) : (
        <div aria-busy="true">
          <span className="sr-only">betöltés…</span>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      )}
    </div>
  )
}

function MovementRow({ movement: { kind, amount, balance_before: before, balance_after: after, by, rank, at } }: { movement: RuneMovement }) {
  // A kind a later backend sends reads as the plain one, never a crash.
  const { title, icon } = KINDS[kind] ?? KINDS.other

  return (
    <li className="fade-in flex items-center gap-3 px-4 py-3.5 md:gap-4 md:px-5">
      <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', quietTileLook)}>
        <FontAwesomeIcon icon={icon} className="size-4" />
      </span>
      {/* Where the two do not fit side by side (a 320 px phone, a very large amount) the amount goes under the text. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex min-w-40 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold wrap-anywhere text-foreground">
            {rank ? `${rank.name} rang${rank.days === null ? '' : ` · ${rank.days} nap`}` : title}
            {rank && <RankStatus status={rank.status} />}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {by && <span className="wrap-anywhere">{by} · </span>}
            <time dateTime={at} className="whitespace-nowrap">
              {dateOrDash(at, budapestDayAndTime)}
            </time>
          </span>
          {rank?.status === 'failed' && <span className="text-[13px] text-danger">A rangot nem kaptad meg. Írj nekünk Discordon.</span>}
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
