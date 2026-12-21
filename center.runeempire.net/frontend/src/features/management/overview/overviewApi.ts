import { useQuery } from '@tanstack/react-query'

import type { ManagementAction } from '@/features/management/log/logApi'
import { http, type Envelope } from '@/lib/api'
import { answered } from '@/lib/resource'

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

export const overviewKey = ['management', 'overview'] as const

/** The Áttekintés' one answer; asked once per arrival, no retry (a failure shows at once). */
export function useManagementOverview() {
  return useQuery({
    queryKey: overviewKey,
    queryFn: async () => answered(await http.get<Envelope<ManagementOverview>>('/management/overview')),
    retry: false,
  })
}
