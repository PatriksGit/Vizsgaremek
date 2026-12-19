import { faCalendarDays, faCheck, faClock, faHourglassEnd, faHourglassHalf } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { type CSSProperties, useId, useState } from 'react'

import { Pill } from '@/components/app/Pill'
import { RuneCoin } from '@/components/app/RuneCoin'
import { budapestDay, countFormat, DAY_MS } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { Rank } from './api'
import { isExtending, type Ownership, seasonEndText, seasonOver, timeLeft } from './dates'
import { discountPercent } from './shop'

/**
 * The rank's animated banner, 5:2 with a small inset. Without a GIF the strip stays, empty (its tint only), so the
 * cards keep their shape: no "the GIF goes here" placeholder for players (review 2026-11-23, ranks-players K3).
 */
export function RankBanner({ rank, className }: { rank: Rank; className?: string }) {
  return (
    <div className={cn('flex aspect-5/2 items-center justify-center', className)}>
      {rank.gifUrl && (
        <img src={rank.gifUrl} alt={`${rank.name} rang animációja`} className="rank-reveal size-full object-contain" />
      )}
    </div>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The card's top: the GIF on a strip tinted with the rank colour, a seasonal rank's tag over its top-left corner. */
export function BannerStrip({ rank, seasonal, className }: { rank: Rank; seasonal: boolean; className: string }) {
  return (
    <div className={cn('relative border-b border-border bg-[color:color-mix(in_oklab,var(--c)_12%,var(--background))]', className)}>
      {seasonal && (
        <Pill tone="gold" className="absolute top-2 left-2 z-1 h-5.5 border border-primary/35 bg-background/85 font-extrabold">
          Szezonális
        </Pill>
      )}
      <RankBanner rank={rank} className="min-h-0" />
    </div>
  )
}

/** A seasonal rank's fixed last date, e.g. "Még vásárolható: 2026.12.26-ig" (the shop's card and the editor's preview). */
export function SeasonDate({ text }: { text: string }) {
  return (
    <span className="text-[13px] font-bold text-balance text-primary">
      {/* Inside the text, so it stays beside the words; a line breaks only between the label and the date. */}
      <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" className="mr-1.5 size-3.5" />
      Még{'\u00a0'}vásárolható: {text.replace(' ', '\u00a0')}
    </span>
  )
}

/**
 * Until when a seasonal rank sells: a fixed date ("Még vásárolható:
 * 2026.12.26-ig"), a ticking countdown only in its last 24 hours, then that it
 * is over. Not a long ticking timer: the players are 13-17, and false urgency
 * is what the Dutch ACM fined Epic for (owner, 2026-11-17).
 */
export function SeasonInfo({ endsAt, now }: { endsAt: string; now: Date }) {
  const left = new Date(endsAt).getTime() - now.getTime()

  if (left <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-muted-foreground">
        <FontAwesomeIcon icon={faHourglassEnd} aria-hidden="true" className="size-3.5" />A vásárlási idő lejárt
      </span>
    )
  }

  if (left < DAY_MS) {
    const { hours, minutes, seconds } = timeLeft(left)
    return (
      <span
        role="timer"
        // The last minute in seconds: "0 óra 0 perc" would say nothing is left (like R2 at exactly 24 hours).
        aria-label={`Még ${hours + minutes > 0 ? `${hours} óra ${minutes} perc` : `${seconds} másodperc`} vásárolható`}
        className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary"
      >
        <FontAwesomeIcon icon={faClock} aria-hidden="true" className="size-3.5" />
        Még {pad(hours)}:{pad(minutes)}:{pad(seconds)}
      </span>
    )
  }

  return <SeasonDate text={seasonEndText(endsAt)} />
}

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
 * vásárolható" in its place; "Örökre a tiéd" for a permanent one. Without `onBuy` (the rank editor's live preview, no
 * season) the switch works and "Megveszem" is disabled.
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
  /** Opens the purchase; left out in the preview. */
  onBuy?: (days: number) => void
}) {
  const options = rank.prices // shortest first (api.ts)
  const [days, setDays] = useState(options[0]?.days ?? 0)
  const name = useId()
  const chosen = options.find((option) => option.days === days) ?? options[0]
  if (ownership?.permanent) return <InsteadOfBuying className="text-ok">Örökre a tiéd</InsteadOfBuying>
  if (now && seasonOver(rank, now)) return <InsteadOfBuying className="text-faint">Már nem vásárolható</InsteadOfBuying>
  if (!chosen) return null
  const owned = ownership !== undefined && isExtending(ownership)
  const verb = owned ? 'Meghosszabbítom' : 'Megveszem'

  return (
    <div className="flex flex-col gap-3">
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
            const off = discountPercent(rank.prices, option.days)
            return (
              <label
                key={option.days}
                // nowrap: "+365 nap" in a third of the card must never break into two lines.
                className="relative flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-extrabold whitespace-nowrap text-soft transition-colors motion-reduce:transition-none select-none hover:text-foreground has-checked:text-(--on-c) has-focus-visible:ring-2 has-focus-visible:ring-primary has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-card max-md:min-h-11"
              >
                <input
                  type="radio"
                  name={name}
                  value={option.days}
                  checked={option.days === chosen.days}
                  onChange={() => setDays(option.days)}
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

      <p className="flex items-center justify-center gap-1.5 text-xl font-extrabold text-foreground tabular-nums">
        <RuneCoin className="size-6" />
        {/* Keyed by the duration: its price arrives as the switch is turned. */}
        <span key={chosen.days} className="value-in">
          {countFormat.format(chosen.runes)} rúna
        </span>
      </p>

      <button
        type="button"
        disabled={!onBuy}
        onClick={() => onBuy?.(chosen.days)}
        // Which rank and how long, for a screen reader: ten "Megveszem" buttons must not sound alike.
        // It starts with the visible text, so a voice command "Megveszem" still finds it.
        aria-label={`${verb}: ${rank.name}, ${chosen.days} nap`}
        className="min-h-12 w-full rounded-xl bg-(--c) px-3 text-[15px] font-extrabold text-(--on-c) transition-[filter,translate] hover:brightness-115 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card active:translate-y-px motion-reduce:active:translate-y-0 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:active:translate-y-0"
      >
        {verb}
      </button>
    </div>
  )
}

/** Until when the player has this rank, and that a bought one is on its way; on the card and in "Mit kapsz?". */
export function OwnedStatus({ ownership: { until, pending } }: { ownership: Ownership }) {
  return (
    <>
      {until && (
        <span className="flex items-center justify-center gap-1.5 text-sm font-bold text-ok">
          <FontAwesomeIcon icon={faCheck} aria-hidden="true" className="size-3.5" />
          Aktív eddig: {budapestDay(until)}
        </span>
      )}
      {pending && (
        <span className="fade-in flex items-center justify-center gap-1.5 text-[13px] font-bold text-soft">
          <FontAwesomeIcon icon={faHourglassHalf} aria-hidden="true" className="size-3.5" />
          Megvetted, hamarosan megkapod
        </span>
      )}
    </>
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
