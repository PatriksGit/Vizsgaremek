import { CardTitle, Panel } from '@/components/app/Panel'
import { Skeleton } from '@/components/ui/skeleton'
import { serverTodayIndex } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

import { duration } from './playtime'
import { WeekChart } from './WeekChart'

type PlaytimeCardProps = {
  /** Minutes played on each day of this week, Monday first; left out while the stats load (a skeleton), null when they could not be loaded (a dash). */
  week?: number[] | null
  /** The server's moment the minutes are from (the stats' answeredAt). */
  asOf: Date
  /** Over an empty week: to the player on the overview, about them on another player's profile. */
  emptyText: string
  className?: string
}

/**
 * This week's playtime as a gold line over the days, today's column lit.
 * Hovering a day shows its time. While the stats load, a skeleton.
 */
export function PlaytimeCard({ week, asOf, emptyText, className }: PlaytimeCardProps) {
  const todayIndex = serverTodayIndex(asOf)
  // The days of this week up to today; the rest of the week stays empty.
  const played = week?.slice(0, todayIndex + 1)
  const total = played?.reduce((sum, minutes) => sum + minutes, 0) ?? 0

  return (
    <Panel
      as="section"
      aria-labelledby="playtime-title"
      className={cn('content-in flex flex-col gap-3.5 p-5 md:gap-4 md:p-6', className)}
      style={enterAfter(900)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle id="playtime-title">Játékidő ezen a héten</CardTitle>
        {week ? (
          <span className="text-[0.8125rem] text-muted-foreground">
            Összesen: <strong className="text-foreground">{duration(total)}</strong>
          </span>
        ) : week === null ? (
          <span className="text-[0.8125rem] text-muted-foreground">Összesen: {NO_DATA}</span>
        ) : (
          // As tall as the line and about as wide as "Összesen: 17 ó 5 p": a shorter bar stayed beside the title at 390 px
          // where the text wraps under it, and the card grew 32 px when the stats came.
          <Skeleton className="h-5 w-29" />
        )}
      </div>

      {played ? (
        <WeekChart played={played} total={total} todayIndex={todayIndex} emptyText={emptyText} />
      ) : week === null ? (
        <div className="grid min-h-47 flex-1 place-items-center rounded-xl border border-dashed border-line text-3xl font-extrabold text-muted-foreground md:min-h-62">
          {NO_DATA}
          <span className="sr-only">A játékidő most nem érhető el.</span>
        </div>
      ) : (
        <div aria-busy="true" className="flex flex-1 flex-col">
          <Skeleton className="min-h-47 w-full flex-1 rounded-xl md:min-h-62" />
          <span className="sr-only">A játékidő betöltése…</span>
        </div>
      )}
    </Panel>
  )
}
