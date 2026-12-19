/**
 * "Örök rang" in the rank editor (owner, 2026-12-19): ticked, there are no days to type, only one price; unticked, the
 * typed durations are back. The create form is multipart, where a null is an empty value.
 */
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementNewRankPage } from '@/features/management/ManagementNewRankPage'
import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Handler } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  focusManager.setFocused(undefined)
  http.defaults.adapter = originalAdapter
})

type Price = { days: number | null; runes: number }
const RANK = {
  group: 'archmage', name: 'Archmage', details: 'Repülés', gif_url: null, prefix_url: null, prices: [{ days: 30, runes: 500 }] as Price[],
  season_ends_at: null, color: null, weight: 20, season_ends_on: null, own_color: null, luckperms_color: null, holders: 3,
}
const PRICE = 'Az örök rang ára rúnában'

function renderAt(path: string, routes: Record<string, Handler>) {
  installFakeBackend(routes)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="management/gazdasag/uj-rang" element={<ManagementNewRankPage />} />
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const renderNew = (post: Handler) =>
  renderAt('/management/gazdasag/uj-rang', { 'POST /management/ranks': post, 'GET /management/ranks/vip': () => ({ status: 200, data: { data: RANK } }) })

/** The edit page over a stored rank that a test (another manager) can change; the bodies that were saved. */
function renderStored(prices: Price[]) {
  const server = { rank: { ...RANK, prices }, saved: [] as Price[][] }
  renderAt('/management/gazdasag/rangok/archmage', {
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: server.rank } }),
    'PUT /management/ranks/archmage': (config) => {
      const body = JSON.parse(config.data as string) as { prices: Price[] }
      server.saved.push(body.prices)
      server.rank = { ...server.rank, prices: body.prices }
      return { status: 200, data: { data: server.rank } }
    },
  })
  return server
}

const box = () => screen.findByRole('checkbox', { name: 'Örök rang' })
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))

function fillNew() {
  type('Név', 'Vip')
  type('LuckPerms csoport', 'vip')
  type('Leírás', 'Repülés')
}

it('creates a rank with one price and no days', async () => {
  let body: FormData | undefined
  renderNew((config) => {
    body = config.data as FormData
    return { status: 201, data: { data: { ...RANK, group: 'vip', prices: [{ days: null, runes: 5000 }] } } }
  })
  fillNew()
  fireEvent.click(await box())
  expect(screen.queryByLabelText('1. időtartam napja')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Időtartam' })).toBeNull()
  type(PRICE, '5000')

  fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang létrehozva.'))
  expect(body?.get('prices[0][days]')).toBe('')
  expect(body?.get('prices[0][runes]')).toBe('5000')
  expect(body?.has('prices[1][days]')).toBe(false)
})

it('names a missing price and a refused one under the price, and sends nothing without one', async () => {
  const post = vi.fn(() => ({ status: 422, data: { code: 'validation', message: 'x', errors: { 'prices.0.runes': ['A szerver sora.'] } } }))
  renderNew(post)
  fillNew()
  fireEvent.click(await box())
  const create = () => fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))

  create()
  expect(await screen.findByText('Ár megadása kötelező.')).toBeTruthy()
  expect(post).not.toHaveBeenCalled()

  type(PRICE, '5000')
  create()
  expect(await screen.findByText('A szerver sora.')).toBeTruthy()
  expect(screen.getByLabelText(PRICE).getAttribute('aria-invalid')).toBe('true')
})

it('brings the typed durations back when the box is unticked', async () => {
  renderStored([{ days: 30, runes: 500 }])
  fireEvent.click(await box())
  fireEvent.click(await box())

  expect(value('1. időtartam napja')).toBe('30')
  expect(value('1. időtartam ára rúnában')).toBe('500')
})

it('opens a stored permanent rank ticked, and can make it timed again', async () => {
  const server = renderStored([{ days: null, runes: 5000 }])
  expect((await box()).getAttribute('aria-checked')).toBe('true')
  expect(value(PRICE)).toBe('5000')

  fireEvent.click(await box())
  type('1. időtartam ára rúnában', '1000')
  type('2. időtartam ára rúnában', '2600')
  save()

  await waitFor(() => expect(server.saved).toEqual([[{ days: 30, runes: 1000 }, { days: 90, runes: 2600 }]]))
})

it('shows Örökre in the preview', async () => {
  renderStored([{ days: null, runes: 5000 }])
  await box()
  fireEvent.click(screen.getByRole('button', { name: 'Előnézet' }))

  const preview = await screen.findByRole('dialog')
  expect(within(preview).getByText('Örökre')).toBeTruthy()
  expect(within(preview).getByText(/^5000 rúna$/)).toBeTruthy()
})

it('a price typed here is saved even if another manager made the rank permanent meanwhile', async () => {
  const server = renderStored([{ days: 30, runes: 500 }])
  await box()
  server.rank = { ...server.rank, name: 'Archmage II', prices: [{ days: null, runes: 9000 }] }
  act(() => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await screen.findByRole('heading', { name: 'Archmage II' })

  type('1. időtartam ára rúnában', '700')
  save()

  await waitFor(() => expect(server.saved).toEqual([[{ days: 30, runes: 700 }]]))
})

it("a price typed under a box that was unticked again does not write back over another manager's new price", async () => {
  const server = renderStored([{ days: 30, runes: 500 }])
  fireEvent.click(await box())
  type(PRICE, '5000')
  fireEvent.click(await box())
  server.rank = { ...server.rank, name: 'Archmage II', prices: [{ days: 30, runes: 900 }] }
  act(() => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await screen.findByRole('heading', { name: 'Archmage II' })

  type('Leírás', 'Repülés és teleport')
  save()

  await waitFor(() => expect(server.saved).toEqual([[{ days: 30, runes: 900 }]]))
})
