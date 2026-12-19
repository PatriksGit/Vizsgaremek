import { faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link } from 'react-router'

import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { managementPlayerPage } from '@/features/app/nav'
import { budapestDayAndTime, dateOrDash } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { rowLinkClass, stretchedLinkClass } from './look'
import { None } from './None'
import type { PlayerRow } from './playersApi'
import { RankMark } from './RankMark'
import { Dot, Tag } from './Tag'

/** The players as a list of cards (phones and tablets); `stale` and `loading` as in PlayersTable. */
export function PlayersCompactList({ rows, loading, stale }: { rows: PlayerRow[]; loading: boolean; stale: boolean }) {
  return (
    <ul className={cn('transition-opacity', stale && 'opacity-70')}>
      {rows.map((player) => (
        <PlayerCard key={player.name} player={player} />
      ))}
      {loading && <SkeletonCards />}
    </ul>
  )
}

/** A tag in a phone card: it may wrap inside the card instead of running over the chevron at a large text size. */
const cardTagClass = 'max-w-full whitespace-normal wrap-anywhere'

/**
 * One phone card: the head, the name (and Online), the tags on a line of their own, the e-mail, the last login; the whole
 * card is the one link, so the name needs no 44 px of its own. The tags never share the name's line -- why: a rank image
 * has no width until it loads, so the line wrapped again and the list jumped (layout shift 0.16 at 390 px).
 */
function PlayerCard({ player }: { player: PlayerRow }) {
  // The default group is everyone's: no tag for it.
  const rank = player.rank?.group === 'default' ? null : player.rank
  return (
    <li className="group fade-in relative flex min-h-19 items-center gap-3 border-t border-border py-2.5 pr-3 pl-5 text-[13px] text-muted-foreground first:border-t-0">
      <PlayerHead name={player.name} className="size-9 shrink-0 rounded-md" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.75">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link to={managementPlayerPage(player.name)} className={cn(rowLinkClass, 'text-[15px] max-md:min-h-0', stretchedLinkClass)}>
            <span className="wrap-anywhere">{player.name}</span>
          </Link>
          {player.online && (
            <span className="inline-flex items-center gap-1.5 text-soft">
              <Dot tone="ok" />
              Online
            </span>
          )}
        </div>
        {(rank || player.locked) && (
          <div className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1">
            {player.locked && <Tag tone="danger" className={cardTagClass}>Zárolva</Tag>}
            {rank && <RankMark rank={rank} className="max-w-full" tagClassName={cardTagClass} />}
          </div>
        )}
        <span className="wrap-anywhere">{player.email ?? <None />}</span>
        <span>{player.last_login_at ? `Utolsó belépés: ${dateOrDash(player.last_login_at, budapestDayAndTime)}` : 'Még nem lépett be'}</span>
      </div>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" className="size-3.5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
    </li>
  )
}

function SkeletonCards() {
  return [0, 1, 2, 3, 4].map((row) => (
    <li key={row} aria-hidden="true" className="flex min-h-19 items-center gap-3 border-t border-border py-2.5 pr-3 pl-5 first:border-t-0">
      <Skeleton className="size-9 shrink-0 rounded-md" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-36" />
      </div>
    </li>
  ))
}
