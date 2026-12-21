import { FitLine } from '@/components/app/FitLine'
import { NoData } from '@/components/app/NoData'
import { Skeleton } from '@/components/ui/skeleton'
import { StatTile } from '@/features/management/shared/cards'
import { statTilesClass } from '@/features/management/shared/look'
import { countFormat } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { ManagementOverview } from './overviewApi'

const SECONDS_PER_HOUR = 3600

/**
 * A stat's value: the skeleton while the answer is on its way, the dash when its source could not be read. One line that
 * shrinks -- why: on a 340-375 px phone "1 009 095 738" broke inside its last three digits.
 */
function value(stat: number | null | undefined, format: (n: number) => string = countFormat.format) {
  if (stat === undefined) return <Skeleton className="h-5.5 w-16" />
  return stat === null ? <NoData /> : <FitLine>{format(stat)}</FitLine>
}

/**
 * The row of four server numbers under the overview's top cards: not links, each with its own dash. Four across already
 * from lg (the player page's tiles wait for xl): the row spans the whole grid there, so a tile is still ~195 px at 1024,
 * room for "1 009 095 738".
 */
export function ServerStats({ stats }: { stats: ManagementOverview['stats'] | undefined }) {
  const seconds = stats?.playtime_seconds
  return (
    <section aria-label="Szerver számai" className={cn(statTilesClass, 'lg:grid-cols-4')}>
      {/* The window is the hint, not part of the label: "Aktív játékos (30 nap)" wrapped at 360-390 px and pushed its
          value below the row's other value; not the aside either, where "412 30 nap" would read as one number. */}
      <StatTile label="Aktív játékos" hint="az elmúlt 30 napban">
        {value(stats?.active_last_30_days)}
      </StatTile>
      <StatTile label="Összes játékidő" aside={typeof seconds === 'number' ? 'óra' : undefined}>
        {value(seconds, (s) => countFormat.format(Math.floor(s / SECONDS_PER_HOUR)))}
      </StatTile>
      <StatTile label="Aktív kitiltás">
        {value(stats?.bans_active)}
      </StatTile>
      <StatTile label="Rúna forgalomban">
        {value(stats?.runes_total)}
      </StatTile>
    </section>
  )
}
