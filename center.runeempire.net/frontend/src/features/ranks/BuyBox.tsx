import { useId, useState, type CSSProperties } from 'react'

import { Pill } from '@/components/app/Pill'
import { RuneCoin } from '@/components/app/RuneCoin'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { Rank, RankPrice } from './api'
import { durationText, hasBuyButton, isExtending, isForGood, type Ownership } from './dates'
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

/**
 * How a rank is bought (owner, 2026-11-17; any number of durations since
 * 2026-12-04): a switch of the rank's 1-4 durations ("N nap", radio buttons, so
 * arrow keys work), the chosen duration's price ("N rúna"), a small
 * real-discount badge on every longer duration (computed from the prices
 * against the shortest one), then one full-width "Megveszem"
 * ("Meghosszabbítom" when it adds to a rank they have) in the rank colour (--c / --on-c from
 * accentVars on an ancestor). The shortest duration is chosen first; nothing
 * is pushed. Once a seasonal rank's time is over (against `now`), "Már nem
 * vásárolható" in its place; "Örökre a tiéd" for a timed rank they have for good. Without `onBuy` (the rank editor's
 * live preview, no season) the switch works and "Megveszem" is disabled.
 *
 * A permanent rank (owner, 2026-12-19) says "Örökre" where the switch is. Once it is the player's, or bought and on its
 * way, the button stays, grey and switched off: "Örökre a tiéd" / "Már megvetted".
 */
export function BuyBox({
  rank,
  ownership,
  now,
  onBuy,
}: {
  rank: Rank
  /** What the player has of it; left out in the preview. */
  ownership?: Ownership
  now?: Date
  /** Opens the purchase (null days: for good); left out in the preview. */
  onBuy?: (days: number | null) => void
}) {
  const [days, setDays] = useState(rank.prices[0]?.days ?? null) // shortest first (api.ts)
  const chosen = rank.prices.find((option) => option.days === days) ?? rank.prices[0]
  const taken = ownership && isForGood(ownership) ? (ownership.permanent ? 'Örökre a tiéd' : 'Már megvetted') : null
  if (ownership && now && !hasBuyButton(rank, ownership, now)) {
    return <InsteadOfBuying className={taken ? 'text-ok' : 'text-faint'}>{taken ?? 'Már nem vásárolható'}</InsteadOfBuying>
  }
  if (!chosen) return null
  const owned = chosen.days !== null && ownership !== undefined && isExtending(ownership)
  const verb = owned ? 'Meghosszabbítom' : 'Megveszem'

  return (
    <div className="flex flex-col gap-3">
      {chosen.days === null ? (
        // As tall as the one-row switch, so the prices and buttons of a row of cards stay in line.
        <p className="flex min-h-12.5 items-center justify-center rounded-xl border border-line bg-sunken text-sm font-extrabold text-foreground max-md:min-h-13.5">
          Örökre
        </p>
      ) : (
        <DurationSwitch prices={rank.prices} chosen={chosen} owned={owned} onChoose={setDays} />
      )}

      <p className="flex items-center justify-center gap-1.5 text-xl font-extrabold text-foreground tabular-nums">
        <RuneCoin className="size-6" />
        {/* Keyed by the duration: its price arrives as the switch is turned. */}
        <span key={chosen.days} className="value-in">
          {countFormat.format(chosen.runes)} rúna
        </span>
      </p>

      <button
        type="button"
        disabled={!onBuy || taken !== null}
        onClick={() => onBuy?.(chosen.days)}
        // Which rank and how long, for a screen reader: ten "Megveszem" buttons must not sound alike.
        // It starts with the visible text, so a voice command "Megveszem" still finds it.
        aria-label={taken ? `${taken}: ${rank.name}` : `${verb}: ${rank.name}, ${durationText(chosen.days)}`}
        className={cn(
          'min-h-12 w-full rounded-xl px-3 text-[15px] font-extrabold transition-[filter,translate] hover:brightness-115 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card active:translate-y-px motion-reduce:active:translate-y-0 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:active:translate-y-0',
          taken ? 'border border-line bg-raised text-muted-foreground' : 'bg-(--c) text-(--on-c)',
        )}
      >
        {taken ?? verb}
      </button>
    </div>
  )
}

/** The switch of a timed rank's 1-4 durations: radio buttons, so the arrow keys work. */
function DurationSwitch({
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
                  {` -${off}%`}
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

/** In place of the buy button: a seasonal rank's time is over, or the player has the rank for good. */
function InsteadOfBuying({ className, children }: { className: string; children: string }) {
  return (
    // No aria-disabled: on a span (no role) it means nothing to a screen reader; the text says it (review 2026-11-24 RK-K4).
    <span className={cn('flex min-h-12 w-full items-center justify-center rounded-xl border border-line bg-sunken text-[15px] font-bold', className)}>
      {children}
    </span>
  )
}
