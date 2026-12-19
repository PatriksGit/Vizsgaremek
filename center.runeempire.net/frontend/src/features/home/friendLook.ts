import { playerGridColumns } from '@/components/app/interactive'
import { cn } from '@/lib/utils'

/** The friends' grid and row, shared by the list (FriendList) and its loading shape (FriendsCard), so nothing moves between them. */
export const friendGridClass = cn(playerGridColumns, 'gap-x-3 gap-y-0.5 sm:gap-y-3')

/**
 * A friend's row: a plain row on phones, a card from sm. A friend with a
 * profile is a link that lifts on hover (playerCardHover) and lights up while
 * pressed on phones; one without (no website account) stays a plain row.
 */
export const friendRowClass =
  'flex min-h-13 items-center gap-3 rounded-lg max-sm:-mx-2 max-sm:px-2 max-sm:active:bg-raised sm:min-h-0 sm:rounded-xl sm:border sm:border-border sm:bg-sunken sm:px-3 sm:py-2.5'
