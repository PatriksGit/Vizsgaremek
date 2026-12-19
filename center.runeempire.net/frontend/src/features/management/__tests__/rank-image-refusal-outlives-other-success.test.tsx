/**
 * Regression test (review 2026-12-19, A24-7). The bug it guards against:
 * the manager uploads a GIF and a prefix together and leaves the page. The GIF is refused and a toast says so; the
 * prefix, sent before that toast, then succeeds, and its success takes the toast away at once.
 */
import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { queryClient } from '@/queryClient'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

// jsdom has no canvas: the prefix needs no trim here.
vi.mock('../trimTransparent', () => ({ trimmedPng: async (file: File) => file }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  toast.dismiss()
  queryClient.clear()
  http.defaults.adapter = originalAdapter
})

const RANK = {
  group: 'archmage', name: 'Archmage', details: 'Repülés', gif_url: null, prefix_url: null, prices: [{ days: 30, runes: 500 }],
  season_ends_at: null, color: null, weight: 20, season_ends_on: null, own_color: null, luckperms_color: null, holders: 3,
}
const REFUSED = 'A GIF nem olvasható.'
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** In short steps: React shows nothing new inside one act(). */
async function wait(ms: number) {
  for (let passed = 0; passed < ms; passed += 50) await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
}

/** Both uploads leave, then the page; the GIF is refused, then the prefix answers when `prefixAnswers`. */
async function leaveMidUpload(prefixAnswers: boolean) {
  const release: Record<string, (reply: Reply) => void> = {}
  const held = (part: string) => () => new Promise<Reply>((resolve) => (release[part] = resolve))
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'POST /management/ranks/archmage/gif': held('gif'),
    'POST /management/ranks/archmage/prefix': held('prefix'),
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/archmage']}>
        <Link to="/mashol">Máshova</Link>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
          <Route path="mashol" element={<h1>Máshol</h1>} />
        </Routes>
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  )
  fireEvent.change(await screen.findByLabelText('GIF fájl'), {
    target: { files: [new File([new Uint8Array(9)], 'new.gif', { type: 'image/gif' })] },
  })
  fireEvent.change(screen.getByLabelText('Prefix kép fájl'), {
    target: { files: [new File([new Uint8Array(PNG_SIGNATURE)], 'new.png', { type: 'image/png' })] },
  })
  await waitFor(() => expect(Object.keys(release)).toHaveLength(2))
  fireEvent.click(screen.getByRole('link', { name: 'Máshova' }))
  await screen.findByRole('heading', { name: 'Máshol' })

  await act(async () => release.gif({ status: 422, data: { message: REFUSED, errors: { gif: [REFUSED] } } }))
  await screen.findByText(REFUSED)
  await wait(100)
  if (prefixAnswers) {
    await act(async () => release.prefix({ status: 200, data: { data: { ...RANK, prefix_url: '/new.png' } } }))
    await screen.findByText('Prefix kép lecserélve.')
  }
  // Far less than the toast's eight seconds.
  await wait(700)
  return screen.queryByText(REFUSED)
}

it('repro: the refusal of one image stays on screen when the other image is stored after it', async () => {
  expect(await leaveMidUpload(true)).not.toBeNull()
})

it('control: the refusal stays on screen while the other image is still on its way', async () => {
  expect(await leaveMidUpload(false)).not.toBeNull()
})
