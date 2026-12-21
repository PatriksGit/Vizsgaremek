import { CardTitle, panelLook } from '@/components/app/Panel'
import { Skeleton } from '@/components/ui/skeleton'
import type { ProfileBack } from '@/features/players/links'
import { countFormat } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

import type { Friend } from './api'
import { FriendList } from './FriendList'
import { friendGridClass, friendRowClass } from './friendLook'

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
    <section
      aria-labelledby="friends-title"
      className={cn(panelLook, 'content-in flex flex-col gap-3 p-5 md:gap-4 md:p-6')}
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
    </section>
  )
}

function FriendsSkeleton() {
  return (
    <div aria-busy="true">
      <ul aria-hidden="true" className={friendGridClass}>
        {[24, 18, 28].map((width, index) => (
          <li key={index} className={friendRowClass}>
            <Skeleton className="size-8 rounded-sm" />
            <Skeleton className="h-4" style={{ width: width * 4 }} />
          </li>
        ))}
      </ul>
      <span className="sr-only">A barátok betöltése…</span>
    </div>
  )
}
