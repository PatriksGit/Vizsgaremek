import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'

import { logPages } from '@/lib/resource'

/**
 * One staff log entry; old_value / new_value are the e-mails of a change, null for 2FA; a rune change has only
 * new_value, the signed amount and the reason ("+500 · Event nyeremény").
 * For the rank actions target.name is the rank's group.
 */
export type ManagementAction = {
  id: number
  action:
    | 'email_changed'
    | 'two_factor_disabled'
    | 'rank_created'
    | 'rank_updated'
    | 'rank_gif_changed'
    | 'rank_prefix_changed'
    | 'rank_deleted'
    | 'runes_changed'
  manager: { name: string; email: string }
  target: { name: string; type: 'player' | 'rank' }
  old_value: string | null
  new_value: string | null
  created_at: string
}

/** The Napló's filters: free text, an action kind, one player's entries (the player page's Előzmények). */
export type ActionsFilters = { q?: string; kind?: string; player?: string }

/** Every Napló query starts with it: a staff action invalidates them all (the Napló, a player's Előzmények). */
export const actionsKey = ['management', 'actions'] as const

/** Only the filters that are set go into the query string. */
function setFilters({ q, kind, player }: ActionsFilters) {
  return { ...(q && { q }), ...(kind && { kind }), ...(player && { player }) }
}

/** GET /api/management/actions: the staff log, newest first, 25 a page by cursor ("Több"). */
export function useManagementActions(filters: ActionsFilters = {}) {
  return useInfiniteQuery({
    queryKey: [...actionsKey, filters],
    ...logPages<ManagementAction>('/management/actions', setFilters(filters)),
    // A new filter keeps the old rows (dimmed) until its answer comes, like the players list: no flash of skeletons.
    placeholderData: keepPreviousData,
    retry: false,
  })
}
