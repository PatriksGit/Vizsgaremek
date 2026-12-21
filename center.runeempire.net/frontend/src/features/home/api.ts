import { useQuery } from '@tanstack/react-query'

import { useAccount } from '@/features/auth/queries'
import { http, type Envelope } from '@/lib/api'
import { answered, getData } from '@/lib/resource'

/** The parts of the stats a plugin may leave out when it cannot be read. */
export type StatPart = 'runes' | 'playtime' | 'streak' | 'rank' | 'punishment'

/** One day of this week's login streak, as GET /api/me/stats sends it. */
export type StreakDayStatus = 'done' | 'missed' | 'pending' | 'future' | 'before'

export type Streak = {
  /** Days in a row, today included once the player logged in. */
  current: number
  best: number
  /** This week, Monday first: seven days. */
  week: StreakDayStatus[]
}

/**
 * GET /api/me/stats: the logged-in player's numbers from the game plugins.
 * Times are UTC ISO 8601. A part whose plugin could not be read is null and
 * named in `unavailable`.
 */
export type MyStats = {
  runes: number | null
  playtime: {
    total_seconds: number
    /** Seconds played on each day of this week, Monday first. */
    week: number[]
  } | null
  streak: Streak | null
  rank: { group: string; name: string; expires_at: string | null; color: string | null } | null
  punishment: {
    /** `lock`: staff locked the account; it has no end and comes before a ban. */
    kind: 'ban' | 'mute' | 'lock'
    until: string | null
    issued_at: string
    issued_by: string
    reason: string
  } | null
  unavailable: StatPart[]
}

/** A friend from RuneFriends, as GET /api/me/friends sends it. */
export type Friend = {
  name: string
  online: boolean
  /** They have a website account, so a profile to open; RuneFriends may know a friend without one. */
  has_profile: boolean
  /** Their LuckPerms rank; null when LuckPerms could not be read. */
  rank: { name: string; color: string | null } | null
}

/** GET /api/discord-widget: Discord's public widget, cut down by the backend. */
export type DiscordWidget = {
  presence_count: number
  instant_invite: string | null
  members: DiscordMember[]
}

export type DiscordMember = {
  username: string
  avatar_url: string | null
  status: string
}

/**
 * The logged-in player's own data under `key`, asked again every minute while the page is open.
 * Keyed by the account, so a new login never shows the previous player's.
 */
export function useMyQuery<T>(key: string, queryFn: () => Promise<T>) {
  const { data: account } = useAccount()

  return useQuery({
    queryKey: [key, account?.uuid],
    queryFn,
    enabled: Boolean(account),
    // One more try, then the cards show a dash instead of loading for long.
    retry: 1,
    staleTime: 60_000,
    refetchInterval: 60_000,
  })
}

/** The overview's numbers. */
export const useMyStats = () => useMyQuery('stats', async () => answered(await http.get<Envelope<MyStats>>('/me/stats')))

/**
 * What a card shows of a query: undefined while it loads (a skeleton), null once it failed (a dash), else its data.
 * Failed = answered without data, not isError: TanStack v5 makes a refetch of a failed query without data pending again, so
 * the dash would flip to a skeleton on every retry (review 2026-11-17).
 */
export function shownData<T>({ data, isFetched }: { data?: T; isFetched: boolean }): T | null | undefined {
  return data ?? (isFetched ? null : undefined)
}

/** One part of the stats, the same way: null also when its plugin could not be read. */
export function statPart<T>(stats: MyStats | null | undefined, part: StatPart, value: (loaded: MyStats) => T | null) {
  if (!stats) return stats
  return stats.unavailable.includes(part) ? null : value(stats)
}

/** The player's runes from the stats: undefined while they load, null when they cannot be read. */
export const useMyBalance = () => statPart(shownData(useMyStats()), 'runes', (stats) => stats.runes)

/** The player's friends (GET /api/me/friends), online ones first. */
export const useMyFriends = () => useMyQuery('friends', () => getData<Friend[]>('/me/friends'))

function fetchDiscordWidget(): Promise<DiscordWidget> {
  return getData<DiscordWidget>('/discord-widget')
}

/**
 * Who is on the Discord, refreshed every minute: as often as the backend asks
 * Discord. No automatic retry: the backend remembers a failure for 15 s (a 503
 * until then); the card's "Újrapróbálás" asks again.
 */
export function useDiscordWidget() {
  return useQuery({
    queryKey: ['discord-widget'],
    queryFn: fetchDiscordWidget,
    refetchInterval: 60_000,
    // Without it every return to the tab would ask again.
    staleTime: 60_000,
    retry: false,
  })
}
