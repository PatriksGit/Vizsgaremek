import { useId } from 'react'

import { FitLine } from '@/components/app/FitLine'
import { ImageOr } from '@/components/app/ImageOr'
import { PlayerHead } from '@/components/app/PlayerHead'
import { useAccount } from '@/features/auth/queries'
import { rankColor } from '@/components/app/rankColor'

import type { Rank } from './api'

/**
 * How the rank looks on the player in game: their head, the rank's prefix
 * image (prefixUrl from the database: the ItemsAdder glyph, 7 px tall pixel
 * art, shown three times bigger and crisp), then their name in the rank's
 * colour. Without a prefix image, or with a broken one, just the name.
 *
 * Always ONE line, like in the game (owner, 2026-11-17: a broken line is not
 * pretty): when the box is narrower than the line (a wide prefix and a long
 * name), the whole line shrinks to fit (FitLine: CSS zoom, so its height
 * shrinks too) instead of wrapping. The box keeps its height, so a row's boxes stay alike.
 */
export function RankPreview({ rank }: { rank: Rank }) {
  const { data: account } = useAccount()
  const captionId = useId()

  return (
    <figure
      aria-labelledby={captionId}
      className="flex min-h-16.5 flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 pt-2 pb-2.5"
    >
      {/* Says what the line is (owner, 2026-11-17): the player's own name as the game shows it. */}
      <figcaption id={captionId} className="text-[11px] font-bold tracking-wide text-faint uppercase">
        Játékbeli kinézet
      </figcaption>
      <FitLine className="justify-center" lineClassName="flex items-center gap-2">
        <PlayerHead name={account?.display_name} className="size-6 flex-none" />
        <ImageOr src={rank.prefixUrl} alt={rank.name} className="h-5.25 w-auto flex-none [image-rendering:pixelated]" />
        <span className="text-sm font-bold text-foreground" style={rankColor(rank.color)}>
          {account?.display_name}
        </span>
      </FitLine>
    </figure>
  )
}
