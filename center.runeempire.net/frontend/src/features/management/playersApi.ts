import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { AxiosResponse } from 'axios'

import { forgetManagementPresence } from '@/features/management/api'
import { ApiError, http, serverMoment } from '@/lib/api'

import { actionsKey } from './logApi'

/**
 * The players table's search and filters, as the address holds them (?q=&rang=&2fa=&allapot=&oldal=): an empty
 * value is no filter; rang is a LuckPerms group or `default` (Játékos); oldal counts from 1.
 */
export type PlayersFilters = {
  q: string
  rang: string
  twoFactor: '' | 'be' | 'ki'
  allapot: '' | 'online' | 'offline' | 'zarolva'
  oldal: number
}

/**
 * One row of the players table as it comes (snake_case, no mapper): the e-mail is already masked by the backend
 * ("cl•••••@example.com"); a null rank is one LuckPerms could not give.
 */
export type PlayerRow = {
  name: string
  email: string | null
  rank: { group: string; name: string; color: string | null } | null
  two_factor_enabled: boolean
  locked: boolean
  /** In game right now: RuneAuth's accounts.active (a vanished staff member counts as online). */
  online: boolean
  last_login_at: string | null
  registered_at: string | null
}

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

/** A rank as the player's page gets it: the highest rank, or the shop rank the player holds; expires_at null = permanent. */
export type PlayerRank = { group: string; name: string; color: string | null; expires_at: string | null }

/** One LiteBans punishment of the player, newest first; until null = permanent. */
export type PlayerPunishment = {
  kind: 'ban' | 'mute'
  active: boolean
  reason: string
  issued_by: string
  issued_at: string
  until: string | null
}

/**
 * GET /api/management/players/{name}: an account's private details for its page, as they come (snake_case, no
 * mapper). A part the backend could not read is null and named in `unavailable` ('rank' covers both ranks, 'runes',
 * 'punishments'): null there is missing, not none.
 */
export type ManagementPlayer = {
  name: string
  uuid: string
  email: string | null
  registered_at: string | null
  registered_ip: string | null
  last_login_at: string | null
  last_ip: string | null
  two_factor_enabled: boolean
  locked: boolean
  lock: { reason: string | null; locked_by: string; locked_at: string } | null
  /** A manager's account (the own one too): every staff write (e-mail, 2FA, runes) is refused on it. */
  protected: boolean
  /** In game now (RuneAuth's active flag). */
  online: boolean
  rank: PlayerRank | null
  shop_rank: PlayerRank | null
  runes: number | null
  punishments: PlayerPunishment[] | null
  /** Other accounts whose last or registration IP is one of this account's. */
  same_ip_accounts: { name: string }[]
  unavailable: string[]
  /**
   * Not from the body: the server's moment of the answer (its Date header through lib/api serverMoment; the
   * visitor's clock only without the header), epoch ms, so the page says "Ma" on the server's day.
   */
  answeredAt: number
}

/** The player's details as the body holds them (without answeredAt). */
export type ManagementPlayerResponse = Omit<ManagementPlayer, 'answeredAt'>

/**
 * The answer of a player request, with the server's moment of it. A body without the player throws (the GET and a
 * staff action alike fail, and the page shows its own failure line), never a bare `{answeredAt}`.
 */
function playerAnswer(response: AxiosResponse<{ data?: ManagementPlayerResponse }>): ManagementPlayer {
  const player = response.data.data
  if (!player) throw new Error('The player answer has no player.')
  return { ...player, answeredAt: serverMoment(response.headers?.date) }
}

/**
 * Whether the backend takes the text as a search: 2-255 printable ASCII characters (ListManagementPlayersRequest's
 * q), trimmed like the backend trims it. Anything else (an accent, a space inside) answers 422, so it is not asked.
 */
export function searchableText(q: string) {
  return /^[\x21-\x7E]{2,255}$/.test(q.trim())
}

/**
 * The 30-minute management grant can run out while the page is open: a
 * management.sign_in_required answer marks the management check stale, so
 * ManagementPage asks again and forwards to Google. TanStack Query v5 has no
 * onError on useQuery, so every fetcher here goes through handingOff.
 */
export function handOffOnSignInRequired(client: QueryClient, error: unknown) {
  if (error instanceof ApiError && error.code === 'management.sign_in_required') {
    void client.invalidateQueries({ queryKey: ['management', 'me'] })
    forgetManagementPresence(client)
  }
}

export async function handingOff<T>(client: QueryClient, request: () => Promise<T>): Promise<T> {
  try {
    return await request()
  } catch (error) {
    handOffOnSignInRequired(client, error)
    throw error
  }
}

const listKey = ['management', 'players', 'list'] as const
const overviewKey = ['management', 'overview'] as const
const playerKey = (name: string) => ['management', 'player', name.toLowerCase()] as const

type PlayersPage = {
  data: PlayerRow[]
  meta: { page: number; per_page: number; total: number; ranks: { group: string; name: string }[] }
}

/** The query string: only the filters that are set (oldal 1 is the backend's default too). */
function listParams({ q, rang, twoFactor, allapot, oldal }: PlayersFilters) {
  return {
    ...(q && { q }),
    ...(rang && { rang }),
    ...(twoFactor && { '2fa': twoFactor }),
    ...(allapot && { allapot }),
    ...(oldal > 1 && { oldal }),
  }
}

/**
 * GET /api/management/players: one page of the table (25 players by name), every match's count and the Rang filter's
 * options. The page gives q already trimmed, and empty under 2 characters; a text the backend would refuse asks
 * nothing. The previous answer stays while the next loads (keepPreviousData), so the table does not blink.
 */
export function useManagementPlayers(filters: PlayersFilters) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...listKey, filters],
    queryFn: () =>
      handingOff(client, async () => {
        const response = await http.get<PlayersPage>('/management/players', { params: listParams(filters) })
        const { data, meta } = response.data
        return { rows: data, page: meta.page, perPage: meta.per_page, total: meta.total, rankOptions: meta.ranks }
      }),
    enabled: filters.q === '' || searchableText(filters.q),
    placeholderData: keepPreviousData,
    // A refusal (429, a lapsed grant) shows at once; the next change asks again.
    retry: false,
  })
}

/** The player page's account. */
export function useManagementPlayer(name: string) {
  const client = useQueryClient()
  return useQuery({
    queryKey: playerKey(name),
    queryFn: () =>
      handingOff(client, async () => {
        return playerAnswer(await http.get<{ data: ManagementPlayerResponse }>(`/management/players/${name}`))
      }),
    retry: false,
  })
}

/**
 * After a staff action: the player's page shows the answer at once, and the players
 * table (its e-mail and 2FA columns), the Áttekintés (its 2FA warning, its
 * newest actions) and the Napló are asked again.
 */
function useAfterAction(name: string) {
  const client = useQueryClient()
  return (player: ManagementPlayer) => {
    client.setQueryData(playerKey(name), player)
    void client.invalidateQueries({ queryKey: listKey })
    void client.invalidateQueries({ queryKey: overviewKey })
    void client.invalidateQueries({ queryKey: actionsKey })
  }
}

/** PUT /api/management/players/{name}/email. */
export function useChangePlayerEmail(name: string) {
  const client = useQueryClient()
  const onSuccess = useAfterAction(name)
  return useMutation({
    mutationFn: (email: string) =>
      handingOff(client, async () => {
        return playerAnswer(await http.put<{ data: ManagementPlayerResponse }>(`/management/players/${name}/email`, { email }))
      }),
    onSuccess,
  })
}

/**
 * A staff rune change: always relative (the RunePoints contract: never an absolute value), a whole number of runes
 * and the reason that goes into the Napló.
 */
export type RuneChange = { change: 'credit' | 'debit'; amount: number; reason: string }

/**
 * POST /api/management/players/{name}/runes: the answer's `runes` is the new balance. A failure asks the player and
 * the Napló again too: a refusal may come from a balance the game changed since the page loaded, and after a lost
 * answer (a timeout, a dropped connection) the change may have landed, so the tile and Előzmények show what happened
 * before anyone sends it again (a second send would be a second change).
 */
export function useChangePlayerRunes(name: string) {
  const client = useQueryClient()
  const onSuccess = useAfterAction(name)
  return useMutation({
    mutationFn: (change: RuneChange) =>
      handingOff(client, async () => {
        return playerAnswer(await http.post<{ data: ManagementPlayerResponse }>(`/management/players/${name}/runes`, change))
      }),
    onSuccess,
    onError: () => {
      void client.invalidateQueries({ queryKey: playerKey(name) })
      void client.invalidateQueries({ queryKey: actionsKey })
    },
  })
}

/** DELETE /api/management/players/{name}/two-factor. */
export function useDisablePlayerTwoFactor(name: string) {
  const client = useQueryClient()
  const onSuccess = useAfterAction(name)
  return useMutation({
    mutationFn: () =>
      handingOff(client, async () => {
        return playerAnswer(await http.delete<{ data: ManagementPlayerResponse }>(`/management/players/${name}/two-factor`))
      }),
    onSuccess,
  })
}
