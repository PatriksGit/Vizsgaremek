import { Check, Clock, Flame, X } from 'lucide-react'

import { NoData } from '@/components/app/NoData'
import { Skeleton } from '@/components/ui/skeleton'
import { DAY_NAMES, DAY_SHORT, serverTodayIndex, serverWeek } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { Streak, StreakDayStatus } from './api'
import type { DashboardWording } from './wording'

/** Each day's look and its screen-reader text; done and pending come from wording.ts (DashboardWording). */
const LOOK: Record<StreakDayStatus, { box: string; date: string; text?: string }> = {
  done: { box: 'border border-ok/35 bg-ok/12', date: 'text-ok-soft' },
  missed: { box: 'border border-danger/35 bg-danger/10', date: 'text-danger-soft', text: 'kimaradt' },
  pending: { box: 'today-pulse border-2 border-primary bg-primary/8', date: 'text-primary' },
  future: { box: 'border border-line bg-sunken', date: 'text-faint', text: 'még hátravan' },
  before: { box: 'border border-dashed border-line', date: 'text-faint', text: 'regisztráció előtt' },
}

/** Square, but no taller than its two lines need on a wide card; a little taller than wide on the narrowest phones. */
const boxShape = 'aspect-square max-h-14 w-full rounded-lg max-[359px]:aspect-3/4 md:rounded-[9px]'

/** A day of a streak that could not be read: its date only. */
const PLAIN = { box: 'border border-line bg-sunken', date: 'text-faint' }

const dayCount = (days: number) => `${days} nap`

/** "11.09": month and day, as the streak boxes show them. */
function monthDay(date: Date) {
  return `${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
}

type StreakPanelProps = {
  /** Left out while the stats load (skeletons); null when it could not be loaded (a dash, plain boxes). */
  streak?: Streak | null
  text: DashboardWording['streak']
  /** The server's moment the streak is from (the stats' answeredAt). */
  asOf: Date
  className?: string
}

/**
 * This week's daily logins, a small table in the hero: the streak and the
 * record on top, then seven boxes (a check for a day logged in, a cross for
 * a missed one, today pulsing gold with a clock until the login).
 */
export function StreakPanel({ streak, text, asOf, className }: StreakPanelProps) {
  const todayIndex = serverTodayIndex(asOf)
  const dates = serverWeek(asOf)
  // A day state a later backend sends (unknown here) gets the plain box and no word, never a crash.
  const dayText = (status: StreakDayStatus) => (status === 'done' || status === 'pending' ? text[status] : LOOK[status]?.text)

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {/* Both wrap: with large browser text the nowrap words no longer fit beside each other and ran out of the card. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex flex-wrap items-center gap-x-2.5 md:gap-x-3">
          <span aria-hidden="true" className="grid size-9.5 place-items-center rounded-[10px] bg-primary/10 md:size-11 md:rounded-[12px]">
            <Flame className="size-5 text-primary md:size-5.5" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-xs font-bold whitespace-nowrap text-faint">Napi sorozat</span>
            {streak ? (
              <span className="text-xl font-extrabold whitespace-nowrap text-foreground md:text-2xl">{dayCount(streak.current)}</span>
            ) : streak === null ? (
              <span className="text-xl font-extrabold text-muted-foreground md:text-2xl">
                <NoData />
              </span>
            ) : (
              <>
                <Skeleton className="mt-1 h-6 w-16 md:h-7" />
                <span className="sr-only">betöltés…</span>
              </>
            )}
          </span>
        </span>
        {/* One line: at 320 px "Rekord: 365" / "nap" broke the number from its unit. */}
        {streak && <span className="text-xs whitespace-nowrap text-faint">Rekord: {dayCount(streak.best)}</span>}
      </div>

      <ol aria-label="Napi sorozat ezen a héten" aria-busy={streak === undefined} className="grid grid-cols-7 gap-1.25 max-[359px]:gap-0.75 @max-[10.5rem]:gap-0.5 md:gap-1.5">
        {dates.map((date, index) => {
          const status = streak?.week[index]
          const today = index === todayIndex
          // A streak that could not be read keeps its dated boxes, plain: the same box and date, so one class sizes them.
          const look = status ? (LOOK[status] ?? PLAIN) : streak === null ? PLAIN : null

          return (
            <li key={DAY_SHORT[index]} className="flex flex-col items-center gap-1 md:gap-1.25">
              {look ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    boxShape, 'flex flex-col items-center justify-center gap-0.5',
                    look.box,
                    today && status === 'done' && 'border-2 border-ok',
                  )}
                >
                  {status === 'done' && <Check className="size-3.5 text-ok md:size-4" strokeWidth={3} />}
                  {status === 'missed' && <X className="size-3.25 text-danger md:size-3.75" strokeWidth={3} />}
                  {status === 'pending' && <Clock className="size-3.25 text-primary md:size-3.75" strokeWidth={2.5} />}
                  <span className={cn('text-[10px] leading-none font-bold max-[389px]:tracking-tighter max-[359px]:text-[9px] md:text-[11px]', look.date)}>{monthDay(date)}</span>
                </span>
              ) : (
                <Skeleton className={boxShape} />
              )}
              <span aria-hidden="true" className={cn('text-[11px]', today ? 'font-extrabold text-primary' : 'font-semibold text-faint')}>
                {today ? 'Ma' : DAY_SHORT[index]}
              </span>
              {status && <span className="sr-only">{`${DAY_NAMES[index]} (${monthDay(date)})${dayText(status) ? `: ${dayText(status)}` : ''}`}</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
