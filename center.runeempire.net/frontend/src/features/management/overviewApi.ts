import { useQuery, useQueryClient } from '@tanstack/react-query'

import { http, serverMoment } from '@/lib/api'

import { handingOff, type ManagementAction } from './playersApi'

/**
 * GET /api/management/overview as it comes (snake_case, no mapper): a null number is a stat whose source could
 * not be read (the page shows the dash in that place only).
 */
export type ManagementOverview = {
  players: { total: number; new_last_7_days: number; by_month: { month: string; new: number; total: number }[] }
  online: number
  stats: {
    active_last_30_days: number | null
    playtime_seconds: number | null
    bans_active: number | null
    runes_total: number | null
  }
  recent_actions: ManagementAction[]
  /**
   * Players by country (aggregates only): every stored code with its account count (count desc, code asc; [] when none),
   * the accounts without a known country, and the last 30 days' registrations with their most common country (null
   * when none of them has one).
   */
  countries: {
    known: { code: string; count: number }[]
    unknown: number
    last_30_days: { registrations: number; top: string | null }
  }
}

/**
 * The answer and the server's moment of it (its Date header through lib/api serverMoment; the visitor's clock only
 * without the header), so the page says "Ma" on the server's day, like the overview's StatsAnswer.
 */
export type ManagementOverviewAnswer = ManagementOverview & { answeredAt: number }

/** The Áttekintés' one answer; asked once per arrival, no retry (a failure shows at once). */
export function useManagementOverview() {
  const client = useQueryClient()
  return useQuery({
    queryKey: ['management', 'overview'],
    queryFn: () =>
      handingOff(client, async (): Promise<ManagementOverviewAnswer> => {
        const response = await http.get<{ data?: ManagementOverview }>('/management/overview')
        const overview = response.data.data
        // A body without the overview fails the query, never a bare `{answeredAt}`.
        if (!overview) throw new Error('The overview answer has no overview.')
        return { ...overview, answeredAt: serverMoment(response.headers?.date) }
      }),
    retry: false,
  })
}
