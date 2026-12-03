import { useQuery, useQueryClient } from '@tanstack/react-query'

import { http } from '@/lib/api'

import { handingOff, type ManagementAction } from './playersApi'

/**
 * GET /api/management/overview as it comes (snake_case, no mapper): a null number is a count LuckPerms could not
 * give (the page shows the dash).
 */
export type ManagementOverview = {
  players: { total: number; new_last_7_days: number }
  online: number
  ranks: {
    in_shop: number
    holders_total: number | null
    items: { group: string; name: string; color: string | null; holders: number | null }[]
  }
  /** The names of the managers whose account has no 2FA. */
  managers_without_two_factor: string[]
  recent_actions: ManagementAction[]
}

/** The Áttekintés' one answer; asked once per arrival, no retry (a failure shows at once). */
export function useManagementOverview() {
  const client = useQueryClient()
  return useQuery({
    queryKey: ['management', 'overview'],
    queryFn: () => handingOff(client, async () => (await http.get<{ data: ManagementOverview }>('/management/overview')).data.data),
    retry: false,
  })
}
