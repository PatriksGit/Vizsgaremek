import { useState } from 'react'

import { RuneCoin } from '@/components/app/RuneCoin'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { Rank } from './api'
import { durationText } from './dates'
import { DurationSwitch } from './DurationSwitch'
import { hasBuyButton, isExtending, isForGood, type Ownership } from './ownership'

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

/** In place of the buy button: a seasonal rank's time is over, or the player has the rank for good. */
function InsteadOfBuying({ className, children }: { className: string; children: string }) {
  return (
    // No aria-disabled: on a span (no role) it means nothing to a screen reader; the text says it (review 2026-11-24 RK-K4).
    <span className={cn('flex min-h-12 w-full items-center justify-center rounded-xl border border-line bg-sunken text-[15px] font-bold', className)}>
      {children}
    </span>
  )
}
