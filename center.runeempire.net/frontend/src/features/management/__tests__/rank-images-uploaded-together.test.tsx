/**
 * Regression test (review 2026-12-18, second round, A17-4). The bug it guards against:
 * the GIF and the prefix upload at the same time. The GIF's answer, written before the prefix was stored,
 * arrives last and takes the stored prefix off the page. Ten forced rounds.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))
// jsdom has no canvas: the prefix needs no trim here.
vi.mock('../trimTransparent', () => ({ trimmedPng: async (file: File) => file }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  http.defaults.adapter = originalAdapter
})

const RANK = {
  group: 'archmage',
  name: 'Archmage',
  details: 'Repülés',
  gif_url: null as string | null,
  prefix_url: null as string | null,
  prices: [{ days: 30, runes: 500 }],
  season_ends_at: null,
  color: null,
  weight: 20,
  season_ends_on: null,
  own_color: null,
  luckperms_color: null,
  holders: 3,
}
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Both images uploaded at once; answers whether the page shows both stored images at the end. */
async function bothShown(gifAnswersLast: boolean) {
  let stored = RANK
  const release: Record<string, () => void> = {}
  // The write happens when the request arrives; its answer holds the rank as it was then, and waits.
  const upload = (part: 'gif' | 'prefix', url: string) => () => {
    stored = { ...stored, [`${part}_url`]: url }
    const reply = { status: 200, data: { data: stored } }
    return new Promise<Reply>((resolve) => (release[part] = () => resolve(reply)))
  }
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'POST /management/ranks/archmage/gif': upload('gif', '/new.gif'),
    'POST /management/ranks/archmage/prefix': upload('prefix', '/new.png'),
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
  fireEvent.change(await screen.findByLabelText('GIF fájl'), {
    target: { files: [new File([new Uint8Array(9)], 'new.gif', { type: 'image/gif' })] },
  })
  await waitFor(() => expect(release.gif).toBeDefined())
  fireEvent.change(screen.getByLabelText('Prefix kép fájl'), {
    target: { files: [new File([new Uint8Array(PNG_SIGNATURE)], 'new.png', { type: 'image/png' })] },
  })
  await waitFor(() => expect(release.prefix).toBeDefined())
  for (const part of gifAnswersLast ? ['prefix', 'gif'] : ['gif', 'prefix']) {
    await act(async () => release[part]())
    const text = part === 'gif' ? 'GIF lecserélve.' : 'Prefix kép lecserélve.'
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith(text))
  }
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(stored).toMatchObject({ gif_url: '/new.gif', prefix_url: '/new.png' })
  const shown = screen.queryByAltText('Archmage GIF') !== null && screen.queryByAltText('Archmage prefix kép') !== null
  cleanup()
  vi.clearAllMocks()
  return shown
}

async function tenRounds(gifAnswersLast: boolean) {
  let good = 0
  for (let round = 0; round < 10; round += 1) if (await bothShown(gifAnswersLast)) good += 1
  return good
}

it('the GIF answering last does not take the new prefix off the page', async () => {
  expect(await tenRounds(true)).toBe(10)
}, 20_000)

it('the prefix answering last shows both too', async () => {
  expect(await tenRounds(false)).toBe(10)
}, 20_000)
