import { Hourglass } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ReferenceArea, XAxis, YAxis } from 'recharts'

import { chartAxisTick, type ChartConfig, ChartContainer, chartLineCursor, ChartTooltip, ChartTooltipBox } from '@/components/ui/chart'
import { DAY_NAMES, DAY_SHORT } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { duration } from './playtime'

const chartConfig = { minutes: { color: 'var(--primary)' } } satisfies ChartConfig

type WeekChartProps = {
  /** The minutes of each day from Monday to today. */
  played: number[]
  total: number
  todayIndex: number
  emptyText: string
}

/** The week's minutes as a gold line over its seven days, today's column lit; `emptyText` lies over a week without play. */
export function WeekChart({ played, total, todayIndex, emptyText }: WeekChartProps) {
  // Three equal steps of whole hours, high enough for the best day.
  const step = Math.max(1, Math.ceil(Math.max(...played, 0) / 60 / 3)) * 60
  const rows = DAY_SHORT.map((_, index) => ({ day: index, minutes: played[index] ?? null }))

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
                  {today ? 'Ma' : DAY_SHORT[payload.value]}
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
        {played.map((minutes, index) => (
          <li key={index}>{`${DAY_NAMES[index]}: ${duration(minutes)}`}</li>
        ))}
      </ul>

      {total === 0 && <EmptyWeek text={emptyText} />}
    </div>
  )
}

/**
 * The line over an empty week's chart. Centred on the plot, right of the 34 px hour labels (the YAxis width): centred on the
 * whole card it covered them on a phone (review 2026-11-24 VI-5). Balanced: "héten" was left alone on its line at 360-390 px (VI-8).
 */
function EmptyWeek({ text }: { text: string }) {
  return (
    <div className="absolute top-[45%] right-0 left-8.5 flex -translate-y-1/2 justify-center px-1">
      <div
        className={cn(
          // Narrow on a phone: the balanced text stood far from the icon in a box as wide as the card.
          'flex items-center gap-2.5 rounded-xl border border-line bg-sunken px-4 py-3 max-sm:max-w-50',
          'text-center text-sm font-bold text-balance text-foreground',
        )}
      >
        <Hourglass className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        {text}
      </div>
    </div>
  )
}
