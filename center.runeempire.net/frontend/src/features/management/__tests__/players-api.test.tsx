/**
 * The staff tools' API layer: what the players table's search may send, the hand-off when the 30-minute management
 * grant ran out meanwhile, and what a staff action asks again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  searchableText,
  useChangePlayerEmail,
  useManagementPlayer,
  useManagementPlayers,
  type PlayersFilters,
} from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
afterEach(() => {
  http.defaults.adapter = originalAdapter
})

const SIGN_IN_REQUIRED = {
  status: 403,
  data: { message: 'Jelentkezz be újra a managementbe.', code: 'management.sign_in_required' },
}

const NO_FILTERS: PlayersFilters = { q: '', rang: '', twoFactor: '', allapot: '', oldal: 1 }

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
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
    const { invalidate, wrapper } = setup()
    const { result } = renderHook(() => useChangePlayerEmail('Steve'), { wrapper })

    await act(async () => {
      await result.current.mutateAsync('new@example.com').catch(() => {})
    })

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'me'] })
  })

  it('a read refused the same way does it too, any other error does not', async () => {
    installFakeBackend({
      'GET /management/players/Steve': () => SIGN_IN_REQUIRED,
      'GET /management/players/Alex': () => ({ status: 404, data: { message: 'Nincs ilyen játékos.', code: 'players.not_found' } }),
    })
    const { invalidate, wrapper } = setup()

    const steve = renderHook(() => useManagementPlayer('Steve'), { wrapper })
    await waitFor(() => expect(steve.result.current.isError).toBe(true))
    expect(invalidate).toHaveBeenCalledTimes(1)

    const alex = renderHook(() => useManagementPlayer('Alex'), { wrapper })
    await waitFor(() => expect(alex.result.current.isError).toBe(true))
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('the players table refused that way does it too', async () => {
    installFakeBackend({ 'GET /management/players': () => SIGN_IN_REQUIRED })
    const { invalidate, wrapper } = setup()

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
  const { invalidate, wrapper } = setup()
  const { result } = renderHook(() => useChangePlayerEmail('Steve'), { wrapper })

  await act(async () => {
    await result.current.mutateAsync('new@example.com')
  })

  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'players', 'list'] })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'overview'] })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['management', 'actions'] })
})
