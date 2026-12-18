import * as React from "react"
import { cn } from "cn"
import * as RechartsPrimitive from "recharts"

const INITIAL_DIMENSION = { width: 320, height: 200 } as const

export type ChartConfig = Record<string, { color?: string }>

function ChartContainer({
  className,
  children,
  config,
  style,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig
  children: React.ComponentProps<
    typeof RechartsPrimitive.ResponsiveContainer
  >["children"]
}) {
  // Each colour as --color-<key> on the container, for the chart's stroke and fill.
  const colors = Object.fromEntries(
    Object.entries(config)
      .filter(([, item]) => item.color)
      .map(([key, item]) => [`--color-${key}`, item.color])
  )

  return (
    <div
      data-slot="chart"
      style={{ ...colors, ...style } as React.CSSProperties}
      className={cn(
        "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-surface]:outline-hidden",
        className
      )}
      {...props}
    >
      <RechartsPrimitive.ResponsiveContainer initialDimension={INITIAL_DIMENSION}>
        {children}
      </RechartsPrimitive.ResponsiveContainer>
    </div>
  )
}

const ChartTooltip = RechartsPrimitive.Tooltip

/** A value axis' tick text: 11 px semibold in the faint ink (PlaytimeCard's hours, the registrations' counts and months). A `fill`, not a class: recharts writes its own grey inline, which beat the class (3.2:1). */
const chartAxisTick = { fill: "var(--faint)", className: "text-[11px] font-semibold" }

/** A line or area chart's hover cursor: a dashed gold line at half strength. */
const chartLineCursor = { stroke: "var(--primary)", strokeOpacity: 0.5, strokeDasharray: "4 4" }

/** The site's tooltip box (the popover surface, a thin edge, a soft shadow), shared by every chart's tooltip content. */
function ChartTooltipBox({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border border-popup-border bg-popover px-2.5 py-1.5 leading-tight shadow-[0_8px_20px_rgb(0_0_0/0.45)]",
        className
      )}
    >
      {children}
    </div>
  )
}

export { chartAxisTick, ChartContainer, chartLineCursor, ChartTooltip, ChartTooltipBox }
