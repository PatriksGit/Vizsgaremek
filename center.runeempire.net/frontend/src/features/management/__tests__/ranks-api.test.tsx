/**
 * The rank editor's API layer: the mapping, the encoded paths, the bodies, the
 * long upload timeout, what a write refreshes and the hand-off.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { InternalAxiosRequestConfig } from 'axios'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  UPLOAD_TIMEOUT_MS,
  useChangeRankImage,
  useCreateRank,
  useDeleteRank,
  useManagementRank,
  useManagementRanks,
  useRemoveRankImage,
  useUpdateRank,
} from '@/features/management/ranksApi'
import { http } from '@/lib/api'
import { queryClient } from '@/queryClient'
import { installFakeBackend } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
afterEach(() => {
  queryClient.clear()
  vi.restoreAllMocks()
  http.defaults.adapter = originalAdapter
})

const WIRE = {
  group: 'vip+.x',
  name: 'Vip',
  details: '# Vip',
  gif_url: '/api/rank-images/a.gif',
  prefix_url: null,
  prices: [
    { days: 30, runes: 100 },
    { days: 90, runes: 250 },
  ],
  season_ends_at: '2026-12-26T23:00:00Z',
  color: '#FFAA00',
  weight: 12,
  season_ends_on: '2026-12-26',
  own_color: '#FFAA00',
  luckperms_color: '#112233',
  holders: 31,
}

const ENCODED = 'vip%2B.x'

/** The hand-off lives in the app's own client (queryClient.ts): its tests pass that one. */
function setup(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return { client, invalidate, wrapper }
}

const text = {
  name: 'Vip',
  details: 'x',
  prices: [
    { days: 30, runes: 300 },
    { days: 180, runes: 1500 },
  ],
  seasonEndsOn: null,
  color: null,
}
const sentPrices = [
  { days: 30, runes: 300 },
  { days: 180, runes: 1500 },
]
const gif = new File(['GIF89a'], 'a.gif', { type: 'image/gif' })
const png = new File(['png'], 'p.png', { type: 'image/png' })

describe('the rank editor API', () => {
  it('maps the list and keeps the weight, the season day, both colours and the holders', async () => {
    installFakeBackend({ 'GET /management/ranks': () => ({ status: 200, data: { data: [WIRE] } }) })
    const { wrapper } = setup()
    const { result } = renderHook(() => useManagementRanks(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.ranks).toEqual([
      {
        group: 'vip+.x',
        name: 'Vip',
        details: '# Vip',
        gifUrl: '/api/rank-images/a.gif',
        prefixUrl: null,
        prices: WIRE.prices,
        seasonEndsAt: '2026-12-26T23:00:00Z',
        color: '#FFAA00',
        weight: 12,
        seasonEndsOn: '2026-12-26',
        ownColor: '#FFAA00',
        luckpermsColor: '#112233',
        holders: 31,
      },
    ])
  })

  it('encodes the group in every path', async () => {
    const calls = installFakeBackend({
      [`GET /management/ranks/${ENCODED}`]: () => ({ status: 200, data: { data: WIRE } }),
      [`PUT /management/ranks/${ENCODED}`]: () => ({ status: 200, data: { data: WIRE } }),
      [`POST /management/ranks/${ENCODED}/gif`]: () => ({ status: 200, data: { data: WIRE } }),
      [`POST /management/ranks/${ENCODED}/prefix`]: () => ({ status: 200, data: { data: WIRE } }),
      [`DELETE /management/ranks/${ENCODED}/prefix`]: () => ({ status: 200, data: { data: WIRE } }),
      [`DELETE /management/ranks/${ENCODED}/gif`]: () => ({ status: 200, data: { data: WIRE } }),
      [`DELETE /management/ranks/${ENCODED}`]: () => ({ status: 204 }),
    })
    const { wrapper } = setup()
    const get = renderHook(() => useManagementRank('vip+.x'), { wrapper })
    await waitFor(() => expect(get.result.current.isSuccess).toBe(true))
    const update = renderHook(() => useUpdateRank('vip+.x'), { wrapper })
    const changeGif = renderHook(() => useChangeRankImage('vip+.x', 'gif'), { wrapper })
    const changePrefix = renderHook(() => useChangeRankImage('vip+.x', 'prefix'), { wrapper })
    const removePrefix = renderHook(() => useRemoveRankImage('vip+.x', 'prefix'), { wrapper })
    const removeGif = renderHook(() => useRemoveRankImage('vip+.x', 'gif'), { wrapper })
    const remove = renderHook(() => useDeleteRank('vip+.x'), { wrapper })
    await act(async () => {
      await update.result.current.mutateAsync(text)
      await changeGif.result.current.mutateAsync(gif)
      await changePrefix.result.current.mutateAsync(png)
      await removePrefix.result.current.mutateAsync()
      await removeGif.result.current.mutateAsync()
      await remove.result.current.mutateAsync()
    })
    expect(calls.filter((call) => call.includes('/management/ranks/'))).toEqual([
      `GET /management/ranks/${ENCODED}`,
      `PUT /management/ranks/${ENCODED}`,
      `POST /management/ranks/${ENCODED}/gif`,
      `POST /management/ranks/${ENCODED}/prefix`,
      `DELETE /management/ranks/${ENCODED}/prefix`,
      `DELETE /management/ranks/${ENCODED}/gif`,
      `DELETE /management/ranks/${ENCODED}`,
    ])
  })

  it('removing the GIF answers the rank and does what every write does', async () => {
    installFakeBackend({
      [`DELETE /management/ranks/${ENCODED}/gif`]: () => ({ status: 200, data: { data: { ...WIRE, gif_url: null } } }),
    })
    const { client, invalidate, wrapper } = setup()
    const { result } = renderHook(() => useRemoveRankImage('vip+.x', 'gif'), { wrapper })
    let answer: { gifUrl: string | null } | undefined
    await act(async () => {
      answer = await result.current.mutateAsync()
    })
    expect(answer?.gifUrl).toBeNull()
    // Its own query gets the answer at once; the shop, the list and the Napló are asked again.
    expect(client.getQueryData<{ gifUrl: string | null }>(['management', 'rank', 'vip+.x'])?.gifUrl).toBeNull()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['ranks'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'ranks'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
  })

  it('sends the text as the backend names it', async () => {
    let sent: unknown
    installFakeBackend({
      [`PUT /management/ranks/${ENCODED}`]: (config) => {
        sent = JSON.parse(config.data as string)
        return { status: 200, data: { data: WIRE } }
      },
    })
    const { wrapper } = setup()
    const { result } = renderHook(() => useUpdateRank('vip+.x'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ ...text, seasonEndsOn: '2026-12-26' })
    })
    // The PUT always carries `color` (the backend refuses a body without it): null = LuckPerms' own.
    expect(sent).toEqual({ name: 'Vip', details: 'x', prices: sentPrices, season_ends_on: '2026-12-26', color: null })

    await act(async () => {
      await result.current.mutateAsync({ ...text, color: '#112233' })
    })
    expect(sent).toEqual({ name: 'Vip', details: 'x', prices: sentPrices, season_ends_on: null, color: '#112233' })
    expect(sent).not.toHaveProperty('price_30')
  })

  it('create sends multipart with the files', async () => {
    const configs: InternalAxiosRequestConfig[] = []
    installFakeBackend({
      'POST /management/ranks': (config) => {
        configs.push(config)
        return { status: 201, data: { data: WIRE } }
      },
    })
    const { wrapper } = setup()
    const { result } = renderHook(() => useCreateRank(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ ...text, group: 'vip', gif, prefix: null })
      await result.current.mutateAsync({ ...text, group: 'vip', gif, prefix: png, seasonEndsOn: '2026-12-26', color: '#112233' })
    })
    const [first, second] = configs.map((config) => {
      expect(config.data instanceof FormData).toBe(true)
      return config.data as FormData
    })
    expect(first.get('group')).toBe('vip')
    expect(first.get('name')).toBe('Vip')
    expect(first.get('details')).toBe('x')
    // The rows in form order, as Laravel reads a list from multipart.
    expect(first.get('prices[0][days]')).toBe('30')
    expect(first.get('prices[0][runes]')).toBe('300')
    expect(first.get('prices[1][days]')).toBe('180')
    expect(first.get('prices[1][runes]')).toBe('1500')
    expect(first.has('prices[2][days]')).toBe(false)
    expect(first.has('price_30')).toBe(false)
    expect(first.get('season_ends_on')).toBe('')
    expect(first.get('gif')).toBeInstanceOf(File)
    expect(first.has('prefix')).toBe(false)
    // No colour of its own is sent empty (LuckPerms' own), an own colour as its hex.
    expect(first.get('color')).toBe('')
    expect(second.get('color')).toBe('#112233')
    expect(second.get('season_ends_on')).toBe('2026-12-26')
    expect(second.get('prefix')).toBeInstanceOf(File)
  })

  it('create leaves the GIF out when there is none', async () => {
    let sent: FormData | undefined
    installFakeBackend({
      'POST /management/ranks': (config) => {
        sent = config.data as FormData
        return { status: 201, data: { data: { ...WIRE, gif_url: null } } }
      },
    })
    const { wrapper } = setup()
    const { result } = renderHook(() => useCreateRank(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ ...text, group: 'vip', gif: null, prefix: png })
    })
    // A rank may have no GIF (owner, 2026-12-03): no empty `gif` part, the backend's field is optional.
    expect(sent?.has('gif')).toBe(false)
    expect(sent?.get('prefix')).toBeInstanceOf(File)
  })

  it('uploads get the long timeout', async () => {
    const timeouts: Record<string, number | undefined> = {}
    const reply = (name: string) => (config: InternalAxiosRequestConfig) => {
      timeouts[name] = config.timeout
      return { status: 200, data: { data: WIRE } }
    }
    installFakeBackend({
      'POST /management/ranks': reply('create'),
      [`POST /management/ranks/${ENCODED}/gif`]: reply('gif'),
      [`POST /management/ranks/${ENCODED}/prefix`]: reply('prefix'),
      [`PUT /management/ranks/${ENCODED}`]: reply('update'),
      [`DELETE /management/ranks/${ENCODED}/prefix`]: reply('removePrefix'),
      [`DELETE /management/ranks/${ENCODED}/gif`]: reply('removeGif'),
      [`DELETE /management/ranks/${ENCODED}`]: reply('delete'),
    })
    const { wrapper } = setup()
    const create = renderHook(() => useCreateRank(), { wrapper })
    const changeGif = renderHook(() => useChangeRankImage('vip+.x', 'gif'), { wrapper })
    const changePrefix = renderHook(() => useChangeRankImage('vip+.x', 'prefix'), { wrapper })
    const update = renderHook(() => useUpdateRank('vip+.x'), { wrapper })
    const removePrefix = renderHook(() => useRemoveRankImage('vip+.x', 'prefix'), { wrapper })
    const removeGif = renderHook(() => useRemoveRankImage('vip+.x', 'gif'), { wrapper })
    const remove = renderHook(() => useDeleteRank('vip+.x'), { wrapper })
    await act(async () => {
      await create.result.current.mutateAsync({ ...text, group: 'vip', gif, prefix: null })
      await changeGif.result.current.mutateAsync(gif)
      await changePrefix.result.current.mutateAsync(png)
      await update.result.current.mutateAsync(text)
      await removePrefix.result.current.mutateAsync()
      await removeGif.result.current.mutateAsync()
      await remove.result.current.mutateAsync()
    })
    expect(UPLOAD_TIMEOUT_MS).toBe(120_000)
    expect(timeouts).toEqual({
      create: 120_000,
      gif: 120_000,
      prefix: 120_000,
      update: 15_000,
      removePrefix: 15_000,
      removeGif: 15_000,
      delete: 15_000,
    })
  })

  it('a write refreshes the shop, the list and the Napló', async () => {
    installFakeBackend({ [`PUT /management/ranks/${ENCODED}`]: () => ({ status: 200, data: { data: { ...WIRE, name: 'Neu' } } }) })
    const { client, invalidate, wrapper } = setup()
    const { result } = renderHook(() => useUpdateRank('vip+.x'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync(text)
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['ranks'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'ranks'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
    expect(client.getQueryData<{ name: string }>(['management', 'rank', 'vip+.x'])?.name).toBe('Neu')
  })

  it('a delete marks the rank stale and asks nothing more about it', async () => {
    const calls = installFakeBackend({
      [`GET /management/ranks/${ENCODED}`]: () => ({ status: 200, data: { data: WIRE } }),
      [`DELETE /management/ranks/${ENCODED}`]: () => ({ status: 204 }),
    })
    const { client, invalidate, wrapper } = setup()
    const rank = renderHook(() => useManagementRank('vip+.x'), { wrapper })
    await waitFor(() => expect(rank.result.current.isSuccess).toBe(true))
    const remove = renderHook(() => useDeleteRank('vip+.x'), { wrapper })
    await act(async () => {
      await remove.result.current.mutateAsync()
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'rank', 'vip+.x'], refetchType: 'none' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['ranks'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'ranks'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
    expect(client.getQueryData(['management', 'rank', 'vip+.x'])).toBeDefined()
    expect(calls.filter((call) => call === `GET /management/ranks/${ENCODED}`)).toHaveLength(1)
  })

  it('a lapsed grant on an upload hands off', async () => {
    installFakeBackend({
      [`POST /management/ranks/${ENCODED}/gif`]: () => ({
        status: 403,
        data: { message: 'Jelentkezz be újra a managementbe.', code: 'management.sign_in_required' },
      }),
    })
    const { invalidate, wrapper } = setup(queryClient)
    const { result } = renderHook(() => useChangeRankImage('vip+.x', 'gif'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync(gif).catch(() => {})
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'me'] })
  })
})
