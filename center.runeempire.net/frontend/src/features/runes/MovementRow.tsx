import {
  faArrowDown,
  faArrowUp,
  faCartShopping,
  faCoins,
  faHatWizard,
  faInbox,
  faPaperPlane,
  faScaleBalanced,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { ExternalLink } from '@/components/app/ExternalLink'
import { focusRing } from '@/components/app/interactive'
import { quietTileLook } from '@/components/app/Panel'
import { Pill } from '@/components/app/Pill'
import { site } from '@/config/site'
import { durationText } from '@/features/ranks/dates'
import { budapestClock, countFormat, dateOrDash } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { RuneMovement } from './api'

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

/** One movement of the Napló: what it was, when and with whom, then the amount and the balance before and after it. */
export function MovementRow({ movement: { kind, amount, balance_before: before, balance_after: after, by, rank, at } }: { movement: RuneMovement }) {
  // A kind a later backend sends reads as the plain one, never a crash.
  const { title, icon, who } = KINDS[kind] ?? KINDS.other

  return (
    // A container: a narrow row (a 320 px phone, large text) always puts the amount under the text.
    <li className="fade-in @container flex items-center gap-3 px-4 py-3.5 md:gap-4 md:px-5">
      <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-[10px]', quietTileLook)}>
        <FontAwesomeIcon icon={icon} className="size-4" />
      </span>
      {/* Where the two do not fit side by side (a narrow phone, a very large amount) the amount goes under the text. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
        {/* 30: the text's room on a 360 px phone. "Hamarosan megkapod" is one line and needs more, or it would reach the amount.
            Never more than the row has (large text), and the whole row where it is narrow: a name there broke mid-word. */}
        <div
          className={cn(
            'flex flex-1 flex-col gap-0.5 @max-[17rem]:basis-full',
            rank?.status === 'pending' ? 'min-w-[min(8.75rem,100%)]' : 'min-w-[min(7.5rem,100%)]',
          )}
        >
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold wrap-anywhere text-foreground">
            {rank ? `${rank.name} rang\u00a0· ${durationText(rank.days).replace(' ', '\u00a0')}` : title}
            {rank && <DeliveryPill status={rank.status} />}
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
              <ExternalLink
                href={site.discordInviteUrl}
                className={cn('rounded-sm font-bold underline underline-offset-2 hover:text-foreground', focusRing)}
              >
                Discordon
              </ExternalLink>
              .
            </span>
          )}
        </div>
        {/* Within the row: with large text "rúna" and the balance after the arrow may go to the next line. */}
        <div className="ml-auto flex max-w-full shrink-0 flex-col items-end gap-0.5 text-right tabular-nums">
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

/** How far a bought rank has got. */
function DeliveryPill({ status }: { status: 'pending' | 'delivered' | 'failed' }) {
  if (status === 'delivered') return <Pill tone="ok">Megkaptad</Pill>
  if (status === 'failed') return <Pill className="bg-danger/12 text-danger">Sikertelen</Pill>
  return <Pill tone="quiet" className="whitespace-nowrap">Hamarosan megkapod</Pill>
}
