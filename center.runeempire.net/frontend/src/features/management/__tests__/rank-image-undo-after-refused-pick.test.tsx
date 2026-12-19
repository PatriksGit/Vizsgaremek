/**
 * Regression test (review 2026-12-18, A7-4). The bug it guards against:
 * after a GIF is removed, a picked file the browser refuses (no request at all) takes the "Visszavonás" away, so
 * the removed GIF cannot be put back any more.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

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

/** Removes the GIF, maybe picks a PNG by mistake, then presses "Visszavonás" if it is up; answers the stored address. */
async function storedGif(wrongPick: boolean) {
  let stored = RANK
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    headers: new Headers({ 'content-type': 'image/gif' }),
    blob: async () => new Blob([new Uint8Array(7)]),
  }))
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'DELETE /management/ranks/archmage/gif': () => {
      stored = { ...RANK, gif_url: null }
      return { status: 200, data: { data: stored } }
    },
    'POST /management/ranks/archmage/gif': () => {
      stored = { ...RANK, gif_url: '/restored.gif' }
      return { status: 200, data: { data: stored } }
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/archmage']}>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Eltávolítás: GIF' }))
  await screen.findByRole('button', { name: 'GIF kiválasztása' })
  await waitFor(() => expect(toasts.up.map(({ text }) => text)).toContain('GIF eltávolítva.'))

  if (wrongPick) {
    fireEvent.change(screen.getByLabelText('GIF fájl'), {
      target: { files: [new File([new Uint8Array(9)], 'banner.png', { type: 'image/png' })] },
    })
    await screen.findByText('A banner csak GIF fájl lehet.')
  }
  const undo = toasts.up.find(({ action }) => action?.label === 'Visszavonás')
  await act(async () => undo?.action?.onClick())
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  return stored.gif_url
}

it('a refused pick leaves the undo of the removed GIF in place', async () => {
  expect(await storedGif(true)).toBe('/restored.gif')
})

it('without the refused pick the undo puts the GIF back', async () => {
  expect(await storedGif(false)).toBe('/restored.gif')
})
