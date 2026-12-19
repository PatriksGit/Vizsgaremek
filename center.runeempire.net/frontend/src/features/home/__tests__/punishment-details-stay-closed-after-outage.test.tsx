/**
 * Regression test (review 2026-12-19, A26-1). The bug it guards against:
 * the punishment details a player tapped open open again by themselves. While LiteBans cannot be read for one refresh
 * the card shows a dash, and when the same mute comes back its details pop up without a touch. Entry: the overview
 * (HomePage) with the API faked; the 60 s refreshes are run with refetchQueries.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { HomePage } from '@/features/home/HomePage'
import { stubBrowserApis } from '@/test/fakeBackend'

const getMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return { ...original, http: { get: getMock } }
})
vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const account = { uuid: '00000000-0000-0000-0000-0000000000a6', username: 'muted', display_name: 'Muted', registered_at: '2026-01-01T10:00:00Z' }
const mute = { kind: 'mute', until: '2026-12-25T10:00:00Z', issued_at: '2026-12-10T10:00:00Z', issued_by: 'Mod', reason: 'Spam a chaten' }

let readable = true

beforeEach(() => {
  stubBrowserApis()
  readable = true
  getMock.mockImplementation(async (url: string) => {
    if (url === '/auth/me') return { data: { data: account } }
    if (url === '/me/friends') return { data: { data: [] } }
    if (url === '/discord-widget') throw new Error('no discord in this test')
    if (url === '/me/stats') {
      return {
        data: {
          data: {
            runes: 0,
            playtime: { total_seconds: 0, week: [0, 0, 0, 0, 0, 0, 0] },
            streak: { current: 0, best: 0, week: ['missed', 'missed', 'missed', 'missed', 'missed', 'missed', 'pending'] },
            rank: { group: 'default', name: 'Játékos', expires_at: null, color: null },
            punishment: readable ? mute : null,
            unavailable: readable ? [] : ['punishment'],
          },
        },
      }
    }
    throw new Error(`unexpected GET ${url}`)
  })
})

afterEach(cleanup)

const trigger = () => screen.findByRole('button', { name: /Némítva eddig/ })

/** One refresh without LiteBans, then one with it again; whether the details are open after them, untouched since. */
async function openAfterOutage(tapFirst: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <HomePage />
    </QueryClientProvider>,
  )
  const button = await trigger()
  if (tapFirst) {
    fireEvent(button, Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType: 'touch' }))
    fireEvent.click(button)
    expect(await screen.findByText('Spam a chaten')).toBeTruthy()
  }

  readable = false
  await act(() => client.refetchQueries({ queryKey: ['stats'] }))
  await waitFor(() => expect(screen.queryByRole('button', { name: /Némítva eddig/ })).toBeNull())
  await waitFor(() => expect(screen.queryByText('Spam a chaten')).toBeNull())

  readable = true
  await act(() => client.refetchQueries({ queryKey: ['stats'] }))
  await trigger()
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)))
  return screen.queryByText('Spam a chaten') !== null
}

it('repro: details tapped open before LiteBans went away stay closed when it is back', async () => {
  expect(await openAfterOutage(true)).toBe(false)
}, 15_000)

it('control: never tapped, the details stay closed', async () => {
  expect(await openAfterOutage(false)).toBe(false)
}, 15_000)
