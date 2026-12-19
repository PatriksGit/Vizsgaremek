import { type CSSProperties, useId } from 'react'

import { Pill } from '@/components/app/Pill'
import { cn } from '@/lib/utils'

import type { RankPrice } from './api'
import { discountPercent } from './shop'

/**
 * The duration switch's columns by the number of options (1-4, owner 2026-12-04): one column each up to three, two by
 * two for four, so every "N nap" and its discount pill keep their room on the shop's ~300 px card. Four options get a
 * wider row gap: a second-row pill sits 8 px above its option and would cover the bottom of the one above it (seen in
 * Chrome, 2026-12-04). Whole class names, never built from the number: Tailwind only generates classes written out.
 */
const SWITCH_COLUMNS: Record<number, string> = {
  1: 'grid-cols-1 gap-y-1',
  2: 'grid-cols-2 gap-y-1',
  3: 'grid-cols-3 gap-y-1',
  4: 'grid-cols-2 gap-y-3',
}

/** The chosen option's place in the switch: the same columns, gaps and 0.25rem padding as SWITCH_COLUMNS. */
function highlightPlace(index: number, count: number): CSSProperties {
  const columns = count === 4 ? 2 : count
  const rows = Math.ceil(count / columns)
  return {
    width: `calc((100% - 0.5rem - ${columns - 1} * 0.25rem) / ${columns})`,
    height: `calc((100% - 0.5rem - ${rows - 1} * 0.75rem) / ${rows})`,
    translate: `calc(${index % columns} * (100% + 0.25rem)) calc(${Math.floor(index / columns)} * (100% + 0.75rem))`,
  }
}

/** The switch of a timed rank's 1-4 durations: radio buttons, so the arrow keys work. */
export function DurationSwitch({
  prices: options,
  chosen,
  owned,
  onChoose,
}: {
  prices: RankPrice[]
  chosen: RankPrice
  /** The days add to a rank they have: "+30 nap". */
  owned: boolean
  onChoose: (days: number | null) => void
}) {
  const name = useId()

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Időtartam</legend>
      <div
        className={cn(
          'relative grid gap-x-1 rounded-xl border border-line bg-sunken p-1',
          SWITCH_COLUMNS[options.length] ?? SWITCH_COLUMNS[4],
        )}
      >
        {/* One highlight that slides to the chosen option, like the login card's tabs. */}
        <span
          aria-hidden="true"
          style={highlightPlace(options.indexOf(chosen), options.length)}
          className="absolute top-1 left-1 rounded-lg bg-(--c) transition-[translate] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
        />
        {options.map((option) => {
          const off = discountPercent(options, option.days)
          return (
            <label
              key={option.days}
              // nowrap: "+365 nap" in a third of the card must never break into two lines.
              className="relative flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-extrabold whitespace-nowrap text-soft transition-colors motion-reduce:transition-none select-none hover:text-foreground has-checked:text-(--on-c) has-focus-visible:ring-2 has-focus-visible:ring-primary has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-card max-md:min-h-11"
            >
              <input
                type="radio"
                name={name}
                value={option.days ?? ''}
                checked={option.days === chosen.days}
                onChange={() => onChoose(option.days)}
                className="sr-only"
              />
              {owned ? '+' : ''}
              {option.days} nap
              {off > 0 && (
                <Pill className="absolute -top-2 -right-1 bg-ok px-1.5 py-px text-[10px] leading-tight font-extrabold text-background">
                  {` −${off}%`}
                  <span className="sr-only"> kedvezmény</span>
                </Pill>
              )}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
