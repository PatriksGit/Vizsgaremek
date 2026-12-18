import { keepPreviousData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query'

import { http, serverMoment } from '@/lib/api'

import { handingOff, type ManagementAction } from './playersApi'

/** The Napló's filters: free text, an action kind, one player's entries (the player page's Előzmények). */
export type ActionsFilters = { q?: string; kind?: string; player?: string }

/** Every Napló query starts with it: a staff action invalidates them all (the Napló, a player's Előzmények). */
export const actionsKey = ['management', 'actions'] as const

/**
 * One page as it comes, plus the server's moment of it (its Date header through lib/api serverMoment; the visitor's
 * clock only without the header): the Napló says "Ma" on the server's day.
 */
export type ActionsPage = { data: ManagementAction[]; meta: { next_cursor: string | null }; answeredAt: number }

/** The query string: only the filters that are set, then the next page's cursor. */
function actionsParams({ q, kind, player }: ActionsFilters, cursor: string | null) {
  return {
    ...(q && { q }),
    ...(kind && { kind }),
    ...(player && { player }),
    ...(cursor && { cursor }),
  }
}

/** GET /api/management/actions: the staff log, newest first, 25 a page by cursor ("Több"). */
export function useManagementActions(filters: ActionsFilters = {}) {
  const client = useQueryClient()
  return useInfiniteQuery({
    queryKey: [...actionsKey, filters],
    queryFn: ({ pageParam }) =>
      handingOff(client, async (): Promise<ActionsPage> => {
        const response = await http.get<Omit<ActionsPage, 'answeredAt'>>('/management/actions', {
          params: actionsParams(filters, pageParam),
        })
        return { ...response.data, answeredAt: serverMoment(response.headers?.date) }
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    // A new filter keeps the old rows (dimmed) until its answer comes, like the players list: no flash of skeletons.
    placeholderData: keepPreviousData,
    retry: false,
  })
}
