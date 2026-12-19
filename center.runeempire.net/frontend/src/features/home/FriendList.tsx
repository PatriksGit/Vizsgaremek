import { Link } from 'react-router'

import { playerCardHover, playerHeadGrow } from '@/components/app/interactive'
import { Pill } from '@/components/app/Pill'
import { PlayerHead } from '@/components/app/PlayerHead'
import { rankColor } from '@/components/app/rankColor'
import { type ProfileBack, profilePath } from '@/features/players/links'
import { cn } from '@/lib/utils'

import type { Friend } from './api'
import { friendGridClass, friendRowClass } from './friendLook'

/**
 * The friends as a grid, the online ones first (the server's order, like /fr in game). Each friend with a profile opens it;
 * `back` is where that profile's back link leads.
 */
export function FriendList({ friends, back }: { friends: Friend[]; back: ProfileBack }) {
  return (
    <ul className={friendGridClass}>
      {friends.map((friend) => (
        <li key={friend.name}>
          {friend.has_profile ? (
            <Link to={profilePath(friend.name)} state={{ back }} className={cn(friendRowClass, playerCardHover)}>
              <FriendRow friend={friend} />
            </Link>
          ) : (
            <div className={friendRowClass}>
              <FriendRow friend={friend} />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

/** The head with a green dot while online, the name and the small rank label in the rank's colour, when it has one. */
function FriendRow({ friend }: { friend: Friend }) {
  return (
    <>
      {/* grid: an inline head sits on the text's baseline, which made the card taller and dropped the dot below it. */}
      <span className="relative grid shrink-0">
        <PlayerHead name={friend.name} className={cn('size-8 rounded-sm', friend.has_profile && playerHeadGrow)} />
        <span
          aria-hidden="true"
          className={cn(
            'absolute -right-0.75 -bottom-0.75 size-3 rounded-full border-2 border-card sm:border-sunken',
            friend.online ? 'bg-ok' : 'bg-sunken shadow-[inset_0_0_0_2px_var(--danger)]',
          )}
        />
      </span>
      {/* The titles: a long name or rank is cut on a narrow card. */}
      <span title={friend.name} className="min-w-0 truncate font-bold text-foreground" style={rankColor(friend.rank?.color ?? null)}>
        {friend.name}
      </span>
      {friend.rank && (
        <Pill
          title={friend.rank.name}
          tone={friend.rank.color ? undefined : 'neutral'}
          // Gives way long before the name does, but never to nothing.
          className={cn('ml-auto block min-w-14 shrink-99 truncate px-2 py-0.5 text-center', !friend.rank.color && 'bg-foreground/8')}
          style={
            friend.rank.color
              ? { color: friend.rank.color, backgroundColor: `color-mix(in srgb, ${friend.rank.color} 14%, transparent)` }
              : undefined
          }
        >
          {friend.rank.name}
        </Pill>
      )}
      <span className="sr-only">{friend.online ? 'Online' : 'Offline'}</span>
    </>
  )
}
