/**
 * Regression test (review 2026-12-18, A7-3). The bug it guards against:
 * leaving the rank page while a GIF is being removed: the late "Visszavonás" is still offered, and pressing it
 * puts the old GIF over a newer one picked meanwhile (the recorded rule: leaving the page withdraws the offer).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

type Toast = { text: string; id?: string; action?: { label: string; onClick: () => void } }
/** The toasts on the screen, as sonner keeps them: an id shows once, dismiss takes it away. */
const toasts = vi.hoisted(() => ({ up: [] as Toast[] }))
vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: {
    success: (text: string, options: Omit<Toast, 'text'> = {}) => {
      toasts.up = [...toasts.up.filter(({ id }) => id === undefined || id !== options.id), { text, ...options }]
    },
    error: () => {},
    dismiss: (id: string) => {
      toasts.up = toasts.up.filter((toast) => toast.id !== id)
    },
  },
}))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  toasts.up = []
  vi.unstubAllGlobals()
  http.defaults.adapter = originalAdapter
})

const RANK = {
  group: 'archmage',
  name: 'Archmage',
  details: 'Repülés',
  gif_url: '/old.gif' as string | null,
  prefix_url: null,
  prices: [{ days: 30, runes: 500 }],
  season_ends_at: null,
  color: null,
  weight: 20,
  season_ends_on: null,
  own_color: null,
  luckperms_color: null,
  holders: 3,
}

/** Removes the GIF, leaves, comes back, uploads a new one, presses "Visszavonás" if it is up; answers the stored file. */
async function storedGif(leaveDuringRemoval: boolean) {
  let stored = RANK
  let release: () => void = () => {}
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    headers: new Headers({ 'content-type': 'image/gif' }),
    blob: async () => new Blob([new Uint8Array(7)]),
  }))
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'DELETE /management/ranks/archmage/gif': () => {
      stored = { ...RANK, gif_url: null }
      const reply = { status: 200, data: { data: stored } }
      return new Promise<Reply>((resolve) => (release = () => resolve(reply)))
    },
    'POST /management/ranks/archmage/gif': (config) => {
      stored = { ...RANK, gif_url: `/${((config.data as FormData).get('gif') as File).name}` }
      return { status: 200, data: { data: stored } }
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/archmage']}>
        <Link to="/management/gazdasag/rangok/archmage">Szerkesztés</Link>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
          <Route path="management/gazdasag" element={<h1>Rangok listája</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const texts = () => toasts.up.map(({ text }) => text)
  fireEvent.click(await screen.findByRole('button', { name: 'Eltávolítás: GIF' }))
  await waitFor(() => expect(stored.gif_url).toBeNull())
  if (!leaveDuringRemoval) {
    await act(async () => release())
    await waitFor(() => expect(texts()).toContain('GIF eltávolítva.'))
  }
  fireEvent.click(screen.getByRole('link', { name: 'Gazdaság' }))
  await screen.findByRole('heading', { name: 'Rangok listája' })
  await act(async () => release())
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

  fireEvent.click(screen.getByRole('link', { name: 'Szerkesztés' }))
  await screen.findByRole('button', { name: 'GIF kiválasztása' })
  fireEvent.change(screen.getByLabelText('GIF fájl'), {
    target: { files: [new File([new Uint8Array(9)], 'new.gif', { type: 'image/gif' })] },
  })
  await waitFor(() => expect(texts()).toContain('GIF lecserélve.'))

  const undo = toasts.up.find(({ action }) => action?.label === 'Visszavonás')
  await act(async () => undo?.action?.onClick())
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  return stored.gif_url
}

it('no undo is left to put the old GIF over the new one', async () => {
  expect(await storedGif(true)).toBe('/new.gif')
})

it('leaving after the removal answered withdraws the undo', async () => {
  expect(await storedGif(false)).toBe('/new.gif')
})
