import { useQuery } from '@tanstack/react-query'

import { NAME_PATTERN } from '@/features/auth/schemas'
import type { Friend, MyStats } from '@/features/home/api'
import { ApiError, http, type Envelope } from '@/lib/api'
import { answered, getData } from '@/lib/resource'

/** GET /api/players/{name}/stats: the same numbers as the overview's, plus the name and the registration day. */
type PlayerProfile = MyStats & { name: string; registered_at: string | null }

/** The backend has no such player (players.not_found). */
export const isMissingPlayer = (error: unknown) => error instanceof ApiError && error.status === 404

/** One more try, except for a player who does not exist or a refusal for asking too often (a retry would spend more). */
const retryUnlessMissing = (failures: number, error: Error) =>
  !isMissingPlayer(error) && !(error instanceof ApiError && error.status === 429) && failures < 1

/** Every minute, until the player turns out not to exist. */
const everyMinuteUnlessMissing = ({ state }: { state: { error: unknown } }) => (isMissingPlayer(state.error) ? false : 60_000)

/**
 * Not on a return to the tab (or the network) once the player turned out not to exist -- why: a query without data that
 * is asked again is pending, its 404 cleared, so "Nincs ilyen játékos" turned into that name's dashboard full of dashes.
 */
const againUnlessMissing = ({ state }: { state: { error: unknown } }) => !isMissingPlayer(state.error)

/** What a profile's two queries share: a well-formed name only, one retry, asked again every minute. */
const profileQuery = (name: string) => ({
  enabled: NAME_PATTERN.test(name),
  retry: retryUnlessMissing,
  staleTime: 60_000,
  refetchInterval: everyMinuteUnlessMissing,
  refetchOnWindowFocus: againUnlessMissing,
  refetchOnReconnect: againUnlessMissing,
  // Back to a missing player (a 404 in the cache): the same; after a 429 or 5xx the numbers are asked again at once.
  retryOnMount: againUnlessMissing,
})

/** Another player's numbers, asked again every minute like the overview's. */
export function usePlayerProfile(name: string) {
  return useQuery({
    queryKey: ['player', name.toLowerCase(), 'stats'],
    queryFn: async () => answered(await http.get<Envelope<PlayerProfile>>(`/players/${encodeURIComponent(name)}/stats`)),
    ...profileQuery(name),
  })
}

/** Another player's friends (GET /api/players/{name}/friends), online ones first. */
export function usePlayerFriends(name: string) {
  return useQuery({
    queryKey: ['player', name.toLowerCase(), 'friends'],
    queryFn: () => getData<Friend[]>(`/players/${encodeURIComponent(name)}/friends`),
    ...profileQuery(name),
  })
}
