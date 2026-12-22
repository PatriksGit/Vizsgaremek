import { useId, type ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import { chartAxisTick, type ChartConfig, ChartContainer, chartLineCursor, ChartTooltip, ChartTooltipBox } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { calendarMonthLong, calendarMonthShort, countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { ManagementOverview } from './overviewApi'

type Month = ManagementOverview['players']['by_month'][number]

/** One series per panel, both in the site gold (the panels' labels name them: no legend needed). */
const chartConfig = { total: { color: 'var(--primary)' }, new: { color: 'var(--primary)' } } satisfies ChartConfig

/**
 * Both panels' plot edges: the same y-axis width (yAxisWidth) and side margins, so each month's point on the area sits
 * right over its bar (both x-axes are band scales: a point at its band's centre, like the bar).
 */
const SIDE_MARGIN = { left: 0, right: 8 }

/**
 * The y-axis width both panels share: room for the upper panel's top label (the running total rounded up to a nice
 * step, so a quarter more), about 6.5 px a character at 11 px, at least 36 px. A fixed width cut "10 000 000" off.
 */
function yAxisWidth(largest: number) {
  return Math.max(36, Math.ceil(countFormat.format(Math.ceil(largest * 1.25)).length * 6.5) + 10)
}

/** Links the panels: the month hovered in one is lit in the other. */
const SYNC_ID = 'registrations'

/** The panels' heights, shared with the skeleton that holds their place while the answer is on its way. */
const UPPER_HEIGHT = 'h-40 md:h-48'
const LOWER_HEIGHT = 'h-16 md:h-20'

/** The chart's place while the answer is on its way: the panels' labels and heights, so nothing jumps when it arrives. */
export function RegistrationsChartSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      <Skeleton className="h-4 w-28" />
      <Skeleton className={cn('w-full rounded-xl', UPPER_HEIGHT)} />
      <Skeleton className="h-4 w-24" />
      <Skeleton className={cn('w-full rounded-xl', LOWER_HEIGHT)} />
    </div>
  )
}

/** "Összes regisztrált", "Új regisztráció": the quiet name over a panel. */
function PanelLabel({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-4 font-semibold text-muted-foreground">{children}</p>
}

/** The y-axis of both panels, but for its ticks: the same width (yAxisWidth), no lines. */
function yAxisLook(months: Month[]) {
  return {
    width: yAxisWidth(Math.max(...months.map((row) => row.total))),
    allowDecimals: false,
    tickFormatter: (count: number) => countFormat.format(count),
    tickLine: false,
    axisLine: false,
    tick: chartAxisTick,
  }
}

/** The tooltip's box: the month and its two numbers. */
function MonthBox({ row }: { row: Month }) {
  return (
    <ChartTooltipBox className="gap-0.5">
      <span className="text-[11px] font-semibold text-muted-foreground">{calendarMonthLong(row.month)}</span>
      <span className="text-[13px] font-extrabold text-foreground">Összesen: {countFormat.format(row.total)}</span>
      <span className="text-[13px] font-semibold text-soft">Új: {countFormat.format(row.new)}</span>
    </ChartTooltipBox>
  )
}

/** The upper panel: the running total as a gold area, with the tooltip of both panels. */
function TotalPanel({ months }: { months: Month[] }) {
  const gradient = useId()
  return (
    <ChartContainer config={chartConfig} className={cn('aspect-auto w-full', UPPER_HEIGHT)}>
      {/* One labelled image (RegistrationsChart's role="img"): no keyboard layer, whose svg would be a Tab stop without a focus ring. */}
      {/* bottom 8: room under the plot for the y-axis' "0" label, which sits on the baseline (see interval={0}). */}
      <AreaChart accessibilityLayer={false} data={months} syncId={SYNC_ID} margin={{ top: 8, bottom: 8, ...SIDE_MARGIN }}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-total)" stopOpacity={0.3} />
            <stop offset="1" stopColor="var(--color-total)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
        {/* The months are named under the lower panel only. */}
        <XAxis dataKey="month" scale="band" hide />
        {/* interval 0, every tick the scale makes (five, 36 px or more apart): recharts' default thinning dropped the "0",
            whose label, centred on the bottom edge, does not fit inside the plot's height. */}
        <YAxis {...yAxisLook(months)} interval={0} />
        <ChartTooltip
          cursor={chartLineCursor}
          content={({ active, payload }) => {
            const row = payload?.[0]?.payload as Month | undefined
            return active && row ? <MonthBox row={row} /> : null
          }}
        />
        <Area
          dataKey="total"
          type="linear"
          stroke="var(--color-total)"
          strokeWidth={2}
          fill={`url(#${gradient})`}
          isAnimationActive={false}
          // Only the latest month gets a dot: the end of the line, where the headline number is.
          dot={({ cx, cy, index }) =>
            index === months.length - 1 && cx !== undefined && cy !== undefined ? (
              <circle key={index} cx={cx} cy={cy} r={4} fill="var(--color-total)" stroke="var(--card)" strokeWidth={2} />
            ) : (
              <g key={index} />
            )
          }
          activeDot={{ r: 5, fill: 'var(--color-total)', stroke: 'var(--card)', strokeWidth: 2 }}
        />
      </AreaChart>
    </ChartContainer>
  )
}

/** The lower panel: each month's new registrations as short bars, and the months' names for both panels. */
function NewPanel({ months }: { months: Month[] }) {
  // Only 0 and the tallest bar are named; a window without one registration keeps 0 on its baseline.
  const mostNew = Math.max(...months.map((row) => row.new))
  // Across a new year the first month carries its year ("2025. jún."), and so does January ("2026. jan."), except right
  // after the first month: two long labels side by side would make recharts drop January even on a wide screen.
  const crossesYear = months[0].month.slice(0, 4) !== months[months.length - 1].month.slice(0, 4)
  const place = new Map(months.map((row, index) => [row.month, index]))
  const tickLabel = (month: string) => {
    const index = place.get(month) ?? 0
    return calendarMonthShort(month, crossesYear && (index === 0 || (month.endsWith('-01') && index > 1)))
  }

  return (
    <ChartContainer config={chartConfig} className={cn('aspect-auto w-full', LOWER_HEIGHT)}>
      <BarChart accessibilityLayer={false} data={months} syncId={SYNC_ID} barCategoryGap="30%" margin={{ top: 4, bottom: 0, ...SIDE_MARGIN }}>
        <XAxis
          dataKey="month"
          height={22}
          // No interval={0}: recharts leaves out the labels that would collide (12 months on a 320 px phone).
          interval="preserveStartEnd"
          minTickGap={10}
          tickFormatter={tickLabel}
          tickLine={false}
          axisLine={{ stroke: 'var(--chart-axis)' }}
          tickMargin={6}
          tick={chartAxisTick}
        />
        <YAxis {...yAxisLook(months)} domain={[0, Math.max(mostNew, 1)]} ticks={mostNew > 0 ? [0, mostNew] : [0]} />
        {/* No box of its own (the upper panel shows it): this tooltip only lights the month and tells the upper panel. */}
        <ChartTooltip cursor={{ fill: 'var(--primary)', fillOpacity: 0.08, stroke: 'none' }} content={() => null} />
        <Bar dataKey="new" fill="var(--color-new)" fillOpacity={0.6} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  )
}

/**
 * The registrations per month as two stacked panels on one month axis (never a second y-scale, the dataviz rule): the
 * running total, and the new registrations of each month under it. Linked by SYNC_ID, so hovering either panel shows
 * the month's tooltip over the upper one. One labelled image for a screen reader, with every month in a list beside it.
 */
export function RegistrationsChart({ months }: { months: Month[] }) {
  const first = months[0]
  const last = months[months.length - 1]

  return (
    <div>
      <div
        role="img"
        aria-label={`Regisztrált játékosok havonta, ${calendarMonthLong(first.month)} – ${calendarMonthLong(last.month)}: összesen ${countFormat.format(last.total)}, ebben a hónapban ${countFormat.format(last.new)} új`}
        className="flex flex-col gap-2"
      >
        {/* The window's ends with their years, always: on a phone recharts thins the month ticks, and January (the only
            tick that names the new year) can drop out. aria-hidden: the image's label already names the window. It wraps
            under the label when both do not fit (a large text size): nowrap alone pushed it past the card's edge. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <PanelLabel>Összes regisztrált</PanelLabel>
          <span aria-hidden="true" className="text-xs leading-4 font-medium whitespace-nowrap text-muted-foreground">
            {`${calendarMonthShort(first.month, true)} – ${calendarMonthShort(last.month, true)}`}
          </span>
        </div>
        <TotalPanel months={months} />
        <PanelLabel>Új regisztráció</PanelLabel>
        <NewPanel months={months} />
      </div>
      {/* The months the tooltip shows, for a screen reader (the chart is one image) and without a mouse. */}
      <ul className="sr-only" aria-label="Regisztrációk havonta">
        {months.map((row) => (
          <li key={row.month}>{`${calendarMonthLong(row.month)}: összesen ${countFormat.format(row.total)}, új ${countFormat.format(row.new)}`}</li>
        ))}
      </ul>
    </div>
  )
}
