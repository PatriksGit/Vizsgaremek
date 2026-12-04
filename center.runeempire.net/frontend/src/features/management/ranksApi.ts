import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { toRank, type Rank, type RankPrice, type RankResponse } from '@/features/ranks/api'
import { http } from '@/lib/api'
import { deleteData, getData, postData, putData } from '@/lib/resource'

import { handingOff } from './playersApi'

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
export type NewRank = RankText & { group: string; gif: File | null; prefix: File | null }

type ManagementRankResponse = RankResponse & {
  weight: number | null
  season_ends_on: string | null
  own_color: string | null
  luckperms_color: string | null
  holders: number | null
}

/** The limits and texts the backend answers with, repeated so the form can refuse before the upload. */
export const GIF_MAX_BYTES = 5 * 1024 * 1024
export const PREFIX_MAX_BYTES = 64 * 1024
/** Uploads may be slow on a bad connection: longer than the app's 15 s. */
export const UPLOAD_TIMEOUT_MS = 120_000
export const GIF_NOT_GIF = 'A banner csak GIF fájl lehet.'
export const GIF_TOO_BIG = 'A GIF legfeljebb 5 MB lehet.'
export const PREFIX_NOT_PNG = 'A prefix kép csak PNG fájl lehet.'
export const PREFIX_TOO_BIG = 'A prefix kép legfeljebb 64 KB lehet.'
export const PREFIX_EMPTY = 'A kép teljesen átlátszó, nincs mit feltölteni.'
export const PREFIX_UNREADABLE = 'A képet nem sikerült beolvasni.'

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
const rankKey = (group: string) => ['management', 'rank', group] as const
const uploadConfig = { timeout: UPLOAD_TIMEOUT_MS }
const path = (group: string) => `/management/ranks/${encodeURIComponent(group)}`

/** GET /api/management/ranks: every rank, in shop order. */
export function useManagementRanks() {
  const client = useQueryClient()
  return useQuery({
    queryKey: listKey,
    queryFn: () =>
      handingOff(client, async () => {
        const ranks = await getData<ManagementRankResponse[]>('/management/ranks')
        return ranks.map(toManagementRank)
      }),
    retry: false,
  })
}

/** GET /api/management/ranks/{rank}: one rank for its edit page. */
export function useManagementRank(group: string) {
  const client = useQueryClient()
  return useQuery({
    queryKey: rankKey(group),
    queryFn: () =>
      handingOff(client, async () => {
        return toManagementRank(await getData<ManagementRankResponse>(path(group)))
      }),
    retry: false,
  })
}

/** After any write the shop, the list and the Napló are asked again. */
function refreshAfterWrite(client: ReturnType<typeof useQueryClient>) {
  void client.invalidateQueries({ queryKey: ['ranks'] })
  void client.invalidateQueries({ queryKey: listKey })
  void client.invalidateQueries({ queryKey: ['management', 'actions'] })
}

/** After a write that answers the rank: its own query gets the answer at once. */
function useAfterSave() {
  const client = useQueryClient()
  return (rank: ManagementRank) => {
    client.setQueryData(rankKey(rank.group), rank)
    refreshAfterWrite(client)
  }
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
export function useCreateRank() {
  const client = useQueryClient()
  const onSuccess = useAfterSave()
  return useMutation({
    mutationFn: (rank: NewRank) =>
      handingOff(client, async () => {
        const form = new FormData()
        form.append('group', rank.group)
        form.append('name', rank.name)
        form.append('details', rank.details)
        // A list in multipart, as Laravel reads it: prices[0][days], prices[0][runes], ...
        rank.prices.forEach((option, index) => {
          form.append(`prices[${index}][days]`, String(option.days))
          form.append(`prices[${index}][runes]`, String(option.runes))
        })
        form.append('season_ends_on', rank.seasonEndsOn ?? '')
        form.append('color', rank.color ?? '')
        if (rank.gif) form.append('gif', rank.gif)
        if (rank.prefix) form.append('prefix', rank.prefix)
        return toManagementRank(await postData<ManagementRankResponse>('/management/ranks', form, uploadConfig))
      }),
    onSuccess,
    retry: false,
  })
}

/** PUT /api/management/ranks/{rank}: the text, the prices, the season and the colour (a full replace). */
export function useUpdateRank(group: string) {
  const client = useQueryClient()
  const onSuccess = useAfterSave()
  return useMutation({
    mutationFn: (rank: RankText) =>
      handingOff(client, async () => {
        return toManagementRank(await putData<ManagementRankResponse>(path(group), textBody(rank)))
      }),
    onSuccess,
    retry: false,
  })
}

/** Which of a rank's two images: the banner GIF or the in-game prefix. */
export type RankImagePart = 'gif' | 'prefix'

/** POST /api/management/ranks/{rank}/gif or /prefix (multipart): a new image, answered with the rank. */
export function useChangeRankImage(group: string, part: RankImagePart) {
  const client = useQueryClient()
  const onSuccess = useAfterSave()
  return useMutation({
    mutationFn: (file: File) =>
      handingOff(client, async () => {
        const form = new FormData()
        form.append(part, file)
        return toManagementRank(await postData<ManagementRankResponse>(`${path(group)}/${part}`, form, uploadConfig))
      }),
    onSuccess,
    retry: false,
  })
}

/**
 * DELETE /api/management/ranks/{rank}/gif or /prefix (a rank may have no GIF, owner 2026-12-03); the answer is the
 * rank without it, the same after-write steps as an upload.
 */
export function useRemoveRankImage(group: string, part: RankImagePart) {
  const client = useQueryClient()
  const onSuccess = useAfterSave()
  return useMutation({
    mutationFn: () =>
      handingOff(client, async () => {
        return toManagementRank(await deleteData<ManagementRankResponse>(`${path(group)}/${part}`))
      }),
    onSuccess,
    retry: false,
  })
}

/**
 * DELETE /api/management/ranks/{rank}. The rank's own query is only marked stale, never removed -- why: the edit page
 * is still mounted when the delete answers, and a removed query is rebuilt by its observer, which would ask for the
 * deleted rank again.
 */
export function useDeleteRank(group: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () =>
      handingOff(client, async () => {
        await http.delete(path(group))
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: rankKey(group), refetchType: 'none' })
      refreshAfterWrite(client)
    },
    retry: false,
  })
}
