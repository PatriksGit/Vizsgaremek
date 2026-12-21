import { useIsMutating, useMutation, useQuery, useQueryClient, type MutationKey, type QueryClient } from '@tanstack/react-query'

import { actionsKey } from '@/features/management/log/logApi'
import { toRank, type Rank, type RankPrice, type RankResponse } from '@/features/ranks/api'
import { ApiError, http, serverMoment, type Envelope } from '@/lib/api'
import { deleteData, getData, postData, putData } from '@/lib/resource'

/** A rank as the editor sees it: the shop's fields plus its LuckPerms weight and the last season day. */
export type ManagementRank = Rank & {
  weight: number | null
  /** The last day it sells, as YYYY-MM-DD, straight into the date field (no date arithmetic in the browser). */
  seasonEndsOn: string | null
  /** The colour the manager set on the rank itself; `color` (the one that shows) is this, else LuckPerms' own. */
  ownColor: string | null
  luckpermsColor: string | null
  /** How many players hold the rank now; null when it cannot be counted. */
  holders: number | null
}

/**
 * What the form edits on an existing rank. `prices`: the durations in FORM order (the backend sorts them; its
 * `prices.N.*` errors name row N). `color`: the rank's own #RRGGBB, or null for LuckPerms' own colour.
 */
export type RankText = {
  name: string
  details: string
  prices: RankPrice[]
  seasonEndsOn: string | null
  color: string | null
}

/** What the create form sends: the text, the group and the images (both optional: a rank may have no GIF). */
type NewRank = RankText & { group: string; gif: File | null; prefix: File | null }

type ManagementRankResponse = RankResponse & {
  weight: number | null
  season_ends_on: string | null
  own_color: string | null
  luckperms_color: string | null
  holders: number | null
}

/** Uploads may be slow on a bad connection: longer than the app's 15 s. */
export const UPLOAD_TIMEOUT_MS = 120_000

function toManagementRank(rank: ManagementRankResponse): ManagementRank {
  return {
    ...toRank(rank),
    weight: rank.weight,
    seasonEndsOn: rank.season_ends_on,
    ownColor: rank.own_color,
    luckpermsColor: rank.luckperms_color,
    holders: rank.holders,
  }
}

const listKey = ['management', 'ranks'] as const
const openRankKey = ['management', 'rank'] as const
const rankKey = (group: string) => [...openRankKey, group] as const
const uploadConfig = { timeout: UPLOAD_TIMEOUT_MS }
const path = (group: string) => `/management/ranks/${encodeURIComponent(group)}`

/** GET /api/management/ranks: every rank, in shop order. */
export function useManagementRanks() {
  return useQuery({
    queryKey: listKey,
    // With the server's moment of the answer: whether a season is over goes by the server's clock, not the manager's.
    queryFn: async () => {
      const response = await http.get<Envelope<ManagementRankResponse[]>>('/management/ranks')
      return { ranks: response.data.data.map(toManagementRank), answeredAt: serverMoment(response.headers?.date) }
    },
    retry: false,
  })
}

/** GET /api/management/ranks/{rank}: one rank for its edit page. */
export function useManagementRank(group: string) {
  return useQuery({
    queryKey: rankKey(group),
    queryFn: async () => {
      return toManagementRank(await getData<ManagementRankResponse>(path(group)))
    },
    retry: false,
  })
}

/** After any write the shop, the list and the Napló are asked again. */
function refreshAfterWrite(client: QueryClient) {
  void client.invalidateQueries({ queryKey: ['ranks'] })
  void client.invalidateQueries({ queryKey: listKey })
  void client.invalidateQueries({ queryKey: actionsKey })
}

/**
 * One write that answers the rank (all but the delete): `send` makes the request. Its own query gets the answer at once,
 * then the shop, the list and the Napló are asked again. `mutationKey`: so a page can see the write is still on its way.
 */
function useRankWrite<Input = void>(send: (input: Input) => Promise<ManagementRankResponse>, mutationKey?: MutationKey) {
  const client = useQueryClient()
  return useMutation({
    mutationKey,
    mutationFn: async (input: Input) => toManagementRank(await send(input)),
    onMutate: () => Date.now(),
    onSuccess: async (rank, _input, sentAt) => {
      // A rank request that left before this write would put the old rank back over the answer.
      await client.cancelQueries({ queryKey: rankKey(rank.group) })
      const answeredAt = client.getQueryState(rankKey(rank.group))?.dataUpdatedAt ?? 0
      client.setQueryData(rankKey(rank.group), rank)
      refreshAfterWrite(client)
      // Another write (a GIF, a prefix, Mentés) answered since this one was sent: this answer may be the older one.
      if (answeredAt > sentAt) void client.invalidateQueries({ queryKey: rankKey(rank.group) })
    },
    // A lost answer (a timeout, a 5xx) may have been a write: ask what is stored. Awaited, so the write counts as on its
    // way until then (the page opened again meanwhile waits for it, Elvetés too).
    onError: (error) => {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) return
      refreshAfterWrite(client)
      return client.invalidateQueries({ queryKey: openRankKey })
    },
  })
}

function textBody(rank: RankText) {
  return {
    name: rank.name,
    details: rank.details,
    prices: rank.prices,
    season_ends_on: rank.seasonEndsOn,
    // Always present: the backend refuses a PUT without the key (null = LuckPerms' own colour).
    color: rank.color,
  }
}

/** POST /api/management/ranks (multipart). A null season or colour is sent empty, a null GIF or prefix is left out. */
export const useCreateRank = () =>
  useRankWrite((rank: NewRank) => {
    const form = new FormData()
    form.append('group', rank.group)
    form.append('name', rank.name)
    form.append('details', rank.details)
    // A list in multipart, as Laravel reads it: prices[0][days], prices[0][runes], ...
    rank.prices.forEach((option, index) => {
      // Multipart cannot carry null: the backend reads an empty value as it (a permanent rank).
      form.append(`prices[${index}][days]`, option.days === null ? '' : String(option.days))
      form.append(`prices[${index}][runes]`, String(option.runes))
    })
    form.append('season_ends_on', rank.seasonEndsOn ?? '')
    form.append('color', rank.color ?? '')
    if (rank.gif) form.append('gif', rank.gif)
    if (rank.prefix) form.append('prefix', rank.prefix)
    return postData<ManagementRankResponse>('/management/ranks', form, uploadConfig)
  })

/** PUT /api/management/ranks/{rank}: the text, the prices, the season and the colour (a full replace). */
export const useUpdateRank = (group: string) =>
  useRankWrite((rank: RankText) => putData<ManagementRankResponse>(path(group), textBody(rank)), rankKey(group))

/** Whether a save of this rank's text is on its way, also one whose page was left. */
export const useRankSaving = (group: string) => useIsMutating({ mutationKey: rankKey(group) }) > 0

/** Which of a rank's two images: the banner GIF or the in-game prefix. */
export type RankImagePart = 'gif' | 'prefix'

/** POST /api/management/ranks/{rank}/gif or /prefix (multipart): a new image, answered with the rank. */
export const useChangeRankImage = (group: string, part: RankImagePart) =>
  useRankWrite((file: File) => {
    const form = new FormData()
    form.append(part, file)
    return postData<ManagementRankResponse>(`${path(group)}/${part}`, form, uploadConfig)
  })

/** DELETE /api/management/ranks/{rank}/gif or /prefix (a rank may have no GIF, owner 2026-12-03): the rank without it. */
export const useRemoveRankImage = (group: string, part: RankImagePart) =>
  useRankWrite(() => deleteData<ManagementRankResponse>(`${path(group)}/${part}`))

/**
 * DELETE /api/management/ranks/{rank}. The rank's own query is only marked stale, never removed -- why: the edit page
 * is still mounted when the delete answers, and a removed query is rebuilt by its observer, which would ask for the
 * deleted rank again.
 */
export function useDeleteRank(group: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await http.delete(path(group))
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: rankKey(group), refetchType: 'none' })
      refreshAfterWrite(client)
    },
  })
}
