import { faCalendarDays, faCheck, faClock, faHourglassEnd, faHourglassHalf } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { Pill } from '@/components/app/Pill'
import { budapestDay, DAY_MS } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { Rank } from './api'
import { type Ownership, seasonEndText, timeLeft } from './dates'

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
