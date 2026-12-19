/**
 * Regression test from the frontend review of 2026-12-04 (A2-2); the bug it guards against:
 * the rank form counts a name's (and the details') length in UTF-16 units, the backend (Laravel max:64 =
 * mb_strlen) in characters. A 40-character name with emoji (80 units) is refused in the browser with "Név legfeljebb
 * 64 karakter lehet." although the backend takes it: the rank cannot be saved at all.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  http.defaults.adapter = originalAdapter
})

const ARCHMAGE = {
  group: 'archmage',
  name: 'Archmage',
  details: '## Globális\n- Repülés',
  gif_url: null,
  prefix_url: null,
  prices: [
    { days: 30, runes: 500 },
    { days: 90, runes: 1300 },
  ],
  season_ends_at: null,
  color: '#9B7BFF',
  weight: 20,
  season_ends_on: null,
  own_color: null,
  luckperms_color: '#9B7BFF',
  holders: 3,
}
const ACCOUNT = {
  uuid: '00000000-0000-0000-0000-000000000042',
  username: 'tester',
  display_name: 'Tester',
  email: null,
  two_factor_enabled: false,
  can_manage: true,
  registered_at: null,
}

function renderPage() {
  const sent: Array<{ name: string }> = []
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: ARCHMAGE } }),
    'PUT /management/ranks/archmage': (config): Reply => {
      const body = JSON.parse(config.data as string) as { name: string }
      sent.push(body)
      // The backend's own rule: Laravel's max:64 counts characters (mb_strlen).
      if ([...body.name].length > 64) {
        return { status: 422, data: { message: 'x', errors: { name: ['Név legfeljebb 64 karakter lehet.'] } } }
      }
      return { status: 200, data: { data: { ...ARCHMAGE, name: body.name } } }
    },
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/management/gazdasag/rangok/archmage']}>
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return sent
}

async function saveName(name: string) {
  const sent = renderPage()
  fireEvent.change(await screen.findByLabelText('Név'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: /^Mentés/ }))
  await waitFor(() => expect(sent.length > 0 || screen.queryByText('Név legfeljebb 64 karakter lehet.') !== null).toBe(true))
  return sent
}

it('repro: a 40-character name with emoji is saved', async () => {
  // 40 characters as the backend counts them (40 emoji = 80 UTF-16 units).
  const name = '🔥'.repeat(40)
  const sent = await saveName(name)

  // The harm: the browser refuses a name the backend accepts, so the rank cannot be saved.
  expect(screen.queryByText('Név legfeljebb 64 karakter lehet.')).toBeNull()
  expect(sent).toEqual([expect.objectContaining({ name })])
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
})

it('control: the same path without the trigger', async () => {
  // 40 plain letters: the same character count, one UTF-16 unit each.
  const name = 'A'.repeat(40)
  const sent = await saveName(name)

  expect(sent).toEqual([expect.objectContaining({ name })])
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
})
