import { Hourglass } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ReferenceArea, XAxis, YAxis } from 'recharts'

import { panelLook } from '@/components/app/Panel'
import { chartAxisTick, type ChartConfig, ChartContainer, chartLineCursor, ChartTooltip, ChartTooltipBox } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { DAY_NAMES, DAY_SHORT, serverTodayIndex } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

const chartConfig = { minutes: { color: 'var(--primary)' } } satisfies ChartConfig

/** "1 ó 30 p", "2 ó", "45 p". */
function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} p`
  return rest ? `${hours} ó ${rest} p` : `${hours} ó`
}

/** The days of this week up to today; the rest of the week stays empty. */
function playedSoFar(week: number[], todayIndex: number) {
  return week.slice(0, todayIndex + 1)
}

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
  const total = week ? playedSoFar(week, todayIndex).reduce((sum, minutes) => sum + minutes, 0) : 0

  return (
    <section
      aria-labelledby="playtime-title"
      className={cn(panelLook, 'content-in flex flex-col gap-3.5 p-5 md:gap-4 md:p-6', className)}
      style={enterAfter(900)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="playtime-title" className="font-heading text-lg font-bold text-foreground md:text-xl">
          Játékidő ezen a héten
        </h2>
        {week ? (
          <span className="text-[13px] text-muted-foreground">
            Összesen: <strong className="text-foreground">{duration(total)}</strong>
          </span>
        ) : week === null ? (
          <span className="text-[13px] text-muted-foreground">Összesen: {NO_DATA}</span>
        ) : (
          <Skeleton className="h-4 w-28" />
        )}
      </div>

      {week ? (
        <WeekChart week={week} total={total} todayIndex={todayIndex} emptyText={emptyText} />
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
    </section>
  )
}

function WeekChart({ week, total, todayIndex, emptyText }: { week: number[]; total: number; todayIndex: number; emptyText: string }) {
  const shown = playedSoFar(week, todayIndex)

  // Three equal steps of whole hours, high enough for the best day.
  const step = Math.max(1, Math.ceil(Math.max(...shown, 0) / 60 / 3)) * 60
  const rows = DAY_SHORT.map((_, index) => ({
    day: index,
    minutes: index <= todayIndex ? (shown[index] ?? 0) : null,
  }))

  return (
    // The chart is laid over its place, not in it: it follows the card's height (the Discord card beside it), up and down.
    <div className="relative min-h-47 flex-1 md:min-h-62">
      <ChartContainer
        config={chartConfig}
        className="absolute inset-0 aspect-auto"
        role="img"
        aria-label={`Játékidő ezen a héten, összesen ${duration(total)}`}
      >
        {/* One labelled image (role="img" above): no keyboard layer, whose svg was a Tab stop without a focus ring (VI-13). */}
        <AreaChart accessibilityLayer={false} data={rows} margin={{ top: 28, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="playtime-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--color-minutes)" stopOpacity={0.3} />
              <stop offset="1" stopColor="var(--color-minutes)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
          {/* Today's column, faintly gold. */}
          <ReferenceArea x1={todayIndex} x2={todayIndex} fill="var(--primary)" fillOpacity={0.06} radius={8} ifOverflow="visible" />
          <XAxis
            dataKey="day"
            scale="band"
            interval={0}
            tickLine={false}
            axisLine={{ stroke: 'var(--chart-axis)' }}
            tickMargin={10}
            tick={({ x, y, payload }) => {
              const today = payload.value === todayIndex
              return (
                <text
                  x={x}
                  y={y}
                  dy={8}
                  textAnchor="middle"
                  className={cn('text-xs', today ? 'fill-primary font-extrabold' : 'fill-faint font-semibold')}
                >
                  {today ? `${DAY_SHORT[payload.value]} · ma` : DAY_SHORT[payload.value]}
                </text>
              )
            }}
          />
          <YAxis
            width={34}
            domain={[0, step * 3]}
            ticks={[0, step, step * 2, step * 3]}
            tickFormatter={(minutes: number) => (minutes ? `${minutes / 60} ó` : '0')}
            tickLine={false}
            axisLine={false}
            tick={chartAxisTick}
          />
          <ChartTooltip
            cursor={chartLineCursor}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as (typeof rows)[number] | undefined
              if (!active || !row || row.minutes === null) return null
              return (
                <ChartTooltipBox className="items-center gap-0.5">
                  <span className="text-[11px] font-semibold text-muted-foreground">{DAY_NAMES[row.day]}</span>
                  <span className="text-[13px] font-extrabold text-foreground">{duration(row.minutes)}</span>
                </ChartTooltipBox>
              )
            }}
          />
          <Area
            dataKey="minutes"
            type="linear"
            stroke="var(--color-minutes)"
            strokeWidth={2.5}
            fill="url(#playtime-fill)"
            isAnimationActive={false}
            dot={({ cx, cy, index }) => {
              const today = index === todayIndex
              if (cx === undefined || cy === undefined || rows[index].minutes === null) return <g key={index} />
              return (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r={today ? 6 : 4}
                  fill={today ? 'var(--primary)' : 'var(--card)'}
                  stroke="var(--primary)"
                  strokeWidth={2}
                />
              )
            }}
            activeDot={{ r: 6, fill: 'var(--primary)', stroke: 'var(--card)', strokeWidth: 2 }}
          />
        </AreaChart>
      </ChartContainer>
      {/* The days the tooltip shows, for a screen reader (the chart is one image) and without a mouse; like the chart,
          only the days up to today (review 2026-11-24 HO-K5). */}
      <ul className="sr-only" aria-label="Napi játékidő">
        {shown.map((minutes, index) => (
          <li key={index}>{`${DAY_NAMES[index]}: ${duration(minutes)}`}</li>
        ))}
      </ul>

      {total === 0 && (
        // Centred on the plot, right of the 34 px hour labels (the YAxis width): centred on the whole card it covered
        // them on a phone (review 2026-11-24 VI-5). Balanced: "héten" was left alone on its line at 360-390 px (VI-8).
        <div className="absolute top-[45%] right-0 left-8.5 flex -translate-y-1/2 justify-center px-1">
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-xl border border-line bg-sunken px-4 py-3',
              'text-center text-sm font-bold text-balance text-foreground',
            )}
          >
            <Hourglass className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            {emptyText}
          </div>
        </div>
      )}
    </div>
  )
}
