import { Link } from 'react-router'

import { playerCardHover, playerGridColumns, playerHeadGrow } from '@/components/app/interactive'
import { CardTitle, Panel } from '@/components/app/Panel'
import { Pill } from '@/components/app/Pill'
import { PlayerHead } from '@/components/app/PlayerHead'
import { rankColor } from '@/components/app/rankColor'
import { Skeleton } from '@/components/ui/skeleton'
import { type ProfileBack, profilePath } from '@/features/players/links'
import { countFormat } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

import type { Friend } from './api'

/** The friends' grid and row, shared by the list and its skeleton, so nothing moves between them. */
const gridClass = cn(playerGridColumns, 'gap-x-3 gap-y-0.5 sm:gap-y-3')

/** A friend's row: a plain row on phones, a card from sm. */
const rowClass =
  'flex min-h-13 items-center gap-3 rounded-lg @max-[14rem]:flex-wrap @max-[14rem]:gap-y-0 @max-[14rem]:py-1 max-sm:-mx-2 max-sm:px-2 sm:min-h-0 sm:rounded-xl sm:border sm:border-border sm:bg-sunken sm:px-3 sm:py-2.5'

/**
 * The player's friends from the game, with how many are online. While the list loads, shimmering rows; a dash when it could
 * not be loaded. The title and the empty line speak to the player on the overview, about the player on another player's
 * profile. `back` is where a friend's profile, opened from here, leads back to.
 */
export function FriendsCard({
  friends,
  title,
  emptyText,
  back,
}: {
  friends?: Friend[] | null
  /** From wording.ts: "Barátaid" on the overview, "Barátai" on a profile; so is the empty line. */
  title: string
  emptyText: string
  back: ProfileBack
}) {
  const online = friends?.filter((friend) => friend.online).length ?? 0

  return (
    <Panel
      as="section"
      aria-labelledby="friends-title"
      className="content-in flex flex-col gap-3 p-5 md:gap-4 md:p-6"
      style={enterAfter(1060)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle id="friends-title">{title}</CardTitle>
        {friends ? (
          <span className="flex items-center gap-2 text-xs text-muted-foreground md:text-[0.8125rem]">
            {online > 0 && <span aria-hidden="true" className="ping size-2 rounded-full bg-ok" />}
            <span>
              <strong className="text-foreground">{countFormat.format(online)}</strong> online
              <span className="max-md:hidden">
                {' · '}
                <strong className="text-foreground">{countFormat.format(friends.length)}</strong> barát
              </span>
            </span>
          </span>
        ) : friends === null ? (
          <span className="text-xs text-muted-foreground md:text-[0.8125rem]">{NO_DATA}</span>
        ) : (
          <Skeleton className="h-4 w-28" />
        )}
      </div>

      {friends === null ? (
        <p className="text-2xl font-extrabold text-muted-foreground">
          {NO_DATA}
          <span className="sr-only"> A barátlista most nem érhető el.</span>
        </p>
      ) : friends === undefined ? (
        <FriendsSkeleton />
      ) : friends.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <FriendList friends={friends} back={back} />
      )}
    </Panel>
  )
}

/**
 * The friends as a grid, the online ones first (the server's order, like /fr in game). A friend with a profile is a link that
 * lifts on hover and lights up while pressed on phones; one without (no website account) stays a plain row.
 */
function FriendList({ friends, back }: { friends: Friend[]; back: ProfileBack }) {
  return (
    <ul className={gridClass}>
      {friends.map((friend) => (
        // A container: in a row narrowed by large browser text the rank goes under the name instead of over it (FriendRow).
        <li key={friend.name} className="@container">
          {friend.has_profile ? (
            <Link to={profilePath(friend.name)} state={{ back }} className={cn(rowClass, playerCardHover, 'max-sm:active:bg-raised')}>
              <FriendRow friend={friend} />
            </Link>
          ) : (
            <div className={rowClass}>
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
      <span
        title={friend.name}
        // On a narrow row it fills the line beside the head, so the rank goes to the next one.
        className="min-w-0 truncate font-bold text-foreground @max-[14rem]:basis-[calc(100%-2.75rem)]"
        style={rankColor(friend.rank?.color ?? null)}
      >
        {friend.name}
      </span>
      {friend.rank && (
        <Pill
          title={friend.rank.name}
          tone={friend.rank.color ? undefined : 'neutral'}
          // Gives way long before the name does, but never to nothing.
          className={cn('ml-auto block min-w-14 shrink-99 truncate px-2 py-0.5 text-center @max-[14rem]:ml-11', !friend.rank.color && 'bg-foreground/8')}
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

function FriendsSkeleton() {
  return (
    <div aria-busy="true">
      <ul aria-hidden="true" className={gridClass}>
        {[24, 18, 28].map((width, index) => (
          <li key={index} className={rowClass}>
            <Skeleton className="size-8 rounded-sm" />
            <Skeleton className="h-4" style={{ width: width * 4 }} />
          </li>
        ))}
      </ul>
      <span className="sr-only">A barátok betöltése…</span>
    </div>
  )
}
