/**
 * The staff tools' API layer: what the players table's search may send, the hand-off when the 30-minute management
 * grant ran out meanwhile, and what a staff action asks again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { accountQueryKey } from '@/features/auth/queries'
import {
  searchableText,
  useChangePlayerEmail,
  useChangePlayerRunes,
  useDisablePlayerTwoFactor,
  useManagementPlayer,
  useManagementPlayers,
  type PlayersFilters,
} from '@/features/management/playersApi'
import { useManagementActions } from '@/features/management/logApi'
import { useManagementOverview } from '@/features/management/overviewApi'
import { http } from '@/lib/api'
import { queryClient } from '@/queryClient'
import { installFakeBackend } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
afterEach(() => {
  queryClient.clear()
  vi.restoreAllMocks()
  http.defaults.adapter = originalAdapter
})

const SIGN_IN_REQUIRED = {
  status: 403,
  data: { message: 'Jelentkezz be újra a managementbe.', code: 'management.sign_in_required' },
}

const NO_FILTERS: PlayersFilters = { q: '', rang: '', twoFactor: '', allapot: '', oldal: 1 }

/** The hand-off lives in the app's own client (queryClient.ts): its tests pass that one. */
function setup(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return { invalidate, wrapper }
}

describe('searchableText', () => {
  it('takes 2-255 printable ASCII characters, trimmed', () => {
    expect(searchableText('St')).toBe(true)
    expect(searchableText(' Steve@Ex ')).toBe(true)
    expect(searchableText('85.66.')).toBe(true)
    expect(searchableText(' s ')).toBe(false)
    expect(searchableText('pátrik')).toBe(false)
    expect(searchableText('a'.repeat(256))).toBe(false)
  })
})

describe('useManagementPlayers', () => {
  it('sends only the filters that are set and reads data and meta', async () => {
    const asked: unknown[] = []
    installFakeBackend({
      'GET /management/players': (config) => {
        asked.push(config.params)
        return {
          status: 200,
          data: {
            data: [],
            meta: { page: 2, per_page: 25, total: 30, ranks: [{ group: 'caster', name: 'Caster' }] },
          },
        }
      },
    })
    const { wrapper } = setup()

    const { result } = renderHook(() => useManagementPlayers({ ...NO_FILTERS, rang: 'default', twoFactor: 'be', oldal: 2 }), {
      wrapper,
    })

    await waitFor(() => expect(result.current.data).toBeTruthy())
    expect(asked).toEqual([{ rang: 'default', '2fa': 'be', oldal: 2 }])
    expect(result.current.data).toEqual({
      rows: [],
      page: 2,
      perPage: 25,
      total: 30,
      rankOptions: [{ group: 'caster', name: 'Caster' }],
    })
  })
})

describe('the hand-off to the Google sign-in', () => {
  it('a write refused with management.sign_in_required marks the management check stale', async () => {
    installFakeBackend({ 'PUT /management/players/Steve/email': () => SIGN_IN_REQUIRED })
    const { invalidate, wrapper } = setup(queryClient)
    const { result } = renderHook(() => useChangePlayerEmail('Steve'), { wrapper })

    await act(async () => {
      await result.current.mutateAsync('new@example.com').catch(() => {})
    })

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'me'] })
  })

  it('a write refused after the account was checked again meanwhile (a return to the tab) does it too', async () => {
    let answer!: () => void
    installFakeBackend({ 'PUT /management/players/Steve/email': () => new Promise((resolve) => (answer = () => resolve(SIGN_IN_REQUIRED))) })
    const { invalidate, wrapper } = setup(queryClient)
    const { result } = renderHook(() => useChangePlayerEmail('Steve'), { wrapper })

    await act(async () => {
      const write = result.current.mutateAsync('new@example.com').catch(() => {})
      await vi.waitFor(() => expect(answer).toBeDefined())
      queryClient.setQueryData(accountQueryKey, null, { updatedAt: Date.now() + 1_000 })
      answer()
      await write
    })

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'me'] })
  })

  it('a read refused the same way does it too, any other error does not', async () => {
    installFakeBackend({
      'GET /management/players/Steve': () => SIGN_IN_REQUIRED,
      'GET /management/players/Alex': () => ({ status: 404, data: { message: 'Nincs ilyen játékos.', code: 'players.not_found' } }),
    })
    const { invalidate, wrapper } = setup(queryClient)

    const steve = renderHook(() => useManagementPlayer('Steve'), { wrapper })
    await waitFor(() => expect(steve.result.current.isError).toBe(true))
    expect(invalidate).toHaveBeenCalledTimes(1)

    const alex = renderHook(() => useManagementPlayer('Alex'), { wrapper })
    await waitFor(() => expect(alex.result.current.isError).toBe(true))
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('the players table refused that way does it too', async () => {
    installFakeBackend({ 'GET /management/players': () => SIGN_IN_REQUIRED })
    const { invalidate, wrapper } = setup(queryClient)

    const { result } = renderHook(() => useManagementPlayers(NO_FILTERS), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'me'] })
  })
})

it('after a staff action the players table, the Áttekintés and the Napló are asked again', async () => {
  const player = {
    name: 'Steve',
    uuid: 'u-steve',
    email: 'new@example.com',
    registered_at: null,
    registered_ip: null,
    last_login_at: null,
    last_ip: null,
    two_factor_enabled: false,
    locked: false,
    lock: null,
    protected: false,
    recent_actions: [],
  }
  installFakeBackend({ 'PUT /management/players/Steve/email': () => ({ status: 200, data: { data: player } }) })
  const { invalidate, wrapper } = setup(queryClient)
  const { result } = renderHook(() => useChangePlayerEmail('Steve'), { wrapper })

  await act(async () => {
    await result.current.mutateAsync('new@example.com')
  })

  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'players', 'list'] })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'overview'] })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
})

describe('useChangePlayerRunes', () => {
  const PLAYER = { name: 'Steve', uuid: 'u-steve', email: 'steve@example.com', protected: false, runes: 13000 }
  const DATE = 'Thu, 03 Dec 2026 10:00:00 GMT'

  it("posts the change to the player's runes like the e-mail change, and its answer becomes the page", async () => {
    let body: unknown
    const calls = installFakeBackend({
      'GET /management/players/Steve': () => ({ status: 200, data: { data: { ...PLAYER, runes: 12500 } }, headers: { date: DATE } }),
      'POST /management/players/Steve/runes': (config) => {
        body = JSON.parse(config.data as string)
        return { status: 200, data: { data: PLAYER }, headers: { date: DATE } }
      },
    })
    const { invalidate, wrapper } = setup()
    const page = renderHook(() => useManagementPlayer('Steve'), { wrapper })
    await waitFor(() => expect(page.result.current.data?.runes).toBe(12500))

    const change = renderHook(() => useChangePlayerRunes('Steve'), { wrapper })
    await act(async () => {
      await change.result.current.mutateAsync({ change: 'credit', amount: 500, reason: 'Event nyeremény' })
    })

    expect(calls).toContain('POST /management/players/Steve/runes')
    expect(body).toEqual({ change: 'credit', amount: 500, reason: 'Event nyeremény' })
    await waitFor(() => expect(page.result.current.data).toEqual({ ...PLAYER, answeredAt: Date.parse(DATE) }))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'players', 'list'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'overview'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
  })

  it('a change refused with management.sign_in_required marks the management check stale', async () => {
    installFakeBackend({ 'POST /management/players/Steve/runes': () => SIGN_IN_REQUIRED })
    const { invalidate, wrapper } = setup(queryClient)
    const { result } = renderHook(() => useChangePlayerRunes('Steve'), { wrapper })

    await act(async () => {
      await result.current.mutateAsync({ change: 'debit', amount: 500, reason: 'Event nyeremény' }).catch(() => {})
    })

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'me'] })
  })
})

// Task 20: the pages decide "Ma" on the server's clock, so the Áttekintés and the Napló carry the answer's Date header.
describe('answeredAt', () => {
  const DATE = 'Thu, 03 Dec 2026 10:00:00 GMT'
  const OVERVIEW = {
    players: { total: 16, new_last_7_days: 0, by_month: [] },
    online: 0,
    stats: { active_last_30_days: 0, playtime_seconds: 0, bans_active: 0, runes_total: 0 },
    recent_actions: [],
  }

  it("the Áttekintés carries the server's moment of its answer", async () => {
    installFakeBackend({ 'GET /management/overview': () => ({ status: 200, data: { data: OVERVIEW }, headers: { date: DATE } }) })
    const { result } = renderHook(() => useManagementOverview(), { wrapper: setup().wrapper })

    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.data).toEqual({ ...OVERVIEW, answeredAt: Date.parse(DATE) })
  })

  it("each Napló page carries the server's moment of its answer", async () => {
    const page = { data: [], meta: { next_cursor: null } }
    installFakeBackend({ 'GET /management/actions': () => ({ status: 200, data: page, headers: { date: DATE } }) })
    const { result } = renderHook(() => useManagementActions(), { wrapper: setup().wrapper })

    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.data?.pages).toEqual([{ ...page, answeredAt: Date.parse(DATE) }])
  })

  it("the player's page and both staff actions carry the server's moment of their answer", async () => {
    const player = { name: 'Steve', uuid: 'u-steve', email: 'new@example.com', protected: false }
    const LATER = 'Thu, 03 Dec 2026 10:05:00 GMT'
    installFakeBackend({
      'GET /management/players/Steve': () => ({ status: 200, data: { data: player }, headers: { date: DATE } }),
      'PUT /management/players/Steve/email': () => ({ status: 200, data: { data: player }, headers: { date: LATER } }),
      'DELETE /management/players/Steve/two-factor': () => ({ status: 200, data: { data: player }, headers: { date: LATER } }),
    })
    const { wrapper } = setup()

    const page = renderHook(() => useManagementPlayer('Steve'), { wrapper })
    await waitFor(() => expect(page.result.current.data).toBeDefined())
    expect(page.result.current.data).toEqual({ ...player, answeredAt: Date.parse(DATE) })

    // A staff action's answer becomes the page's answer, its own moment with it.
    const change = renderHook(() => useChangePlayerEmail('Steve'), { wrapper })
    await act(async () => {
      expect(await change.result.current.mutateAsync('new@example.com')).toEqual({ ...player, answeredAt: Date.parse(LATER) })
    })
    await waitFor(() => expect(page.result.current.data?.answeredAt).toBe(Date.parse(LATER)))

    const off = renderHook(() => useDisablePlayerTwoFactor('Steve'), { wrapper })
    await act(async () => {
      expect((await off.result.current.mutateAsync()).answeredAt).toBe(Date.parse(LATER))
    })
  })

  it('a body without the overview or the player fails, never a bare answeredAt (a staff action too)', async () => {
    installFakeBackend({
      'GET /management/overview': () => ({ status: 200, data: {}, headers: { date: DATE } }),
      'GET /management/players/Steve': () => ({ status: 200, data: {}, headers: { date: DATE } }),
    })
    const { wrapper } = setup()

    const overview = renderHook(() => useManagementOverview(), { wrapper })
    const player = renderHook(() => useManagementPlayer('Steve'), { wrapper })
    await waitFor(() => expect(overview.result.current.isError).toBe(true))
    await waitFor(() => expect(player.result.current.isError).toBe(true))
    expect(overview.result.current.data).toBeUndefined()
    expect(player.result.current.data).toBeUndefined()

    // A staff action answered without the player fails too (it does not put a bare answeredAt into the page).
    installFakeBackend({ 'PUT /management/players/Steve/email': () => ({ status: 200, data: {}, headers: { date: DATE } }) })
    const change = renderHook(() => useChangePlayerEmail('Steve'), { wrapper })
    await act(async () => {
      await expect(change.result.current.mutateAsync('new@example.com')).rejects.toThrow()
    })
  })

  it("without a Date header it is the visitor's clock", async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-03T09:00:00Z') })
    try {
      installFakeBackend({ 'GET /management/overview': () => ({ status: 200, data: { data: OVERVIEW } }) })
      const { result } = renderHook(() => useManagementOverview(), { wrapper: setup().wrapper })

      await waitFor(() => expect(result.current.data).toBeDefined())
      expect(result.current.data?.answeredAt).toBe(Date.parse('2026-12-03T09:00:00Z'))
    } finally {
      vi.useRealTimers()
    }
  })
})
