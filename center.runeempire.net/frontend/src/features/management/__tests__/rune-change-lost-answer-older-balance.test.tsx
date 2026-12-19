/**
 * Regression test (review 2026-12-19, A22-3). The bug it guards against:
 * a credit is on its way when the manager comes back to the tab, so the page asks the player again and gets the balance
 * from before the change. The credit lands, its answer is lost and the backend stays down: the popup must not give that
 * earlier balance as the present one, beside "Nézd meg az egyenleget ... mielőtt újra próbálod."
 */
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { managementPlayerPage } from '@/features/app/nav'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import { http } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}))

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
  http.defaults.adapter = originalAdapter
})

const STEVE = {
  name: 'Steve',
  uuid: '1a2b3c4d-0000-0000-0000-000000000000',
  email: 'steve@example.com',
  registered_at: '2026-10-11T08:00:00Z',
  registered_ip: '1.2.3.4',
  last_login_at: '2026-11-25T18:30:00Z',
  last_ip: '5.6.7.8',
  two_factor_enabled: true,
  locked: false,
  lock: null,
  protected: false,
  online: true,
  rank: null,
  shop_rank: null,
  punishments: [],
  same_ip_accounts: [],
  unavailable: [],
}

const text = (node: HTMLElement) => node.textContent!.replace(/\s/g, ' ')
const NOW_12500 = `Most ${countFormat.format(12500).replace(/\s/g, ' ')} rúnája van`

/** Credits 500 runes and loses the answer; `comeBack`: the manager returns to the tab while it is on its way. */
async function creditWithLostAnswer(comeBack: boolean) {
  let balance = 12500
  let down = false
  let asks = 0
  let lose: () => void = () => {}
  installFakeBackend({
    'GET /management/players/Steve': (): Reply => {
      asks += 1
      if (down) return { status: 502, data: '' }
      // Each answer carries its own second, like a server's Date header.
      const date = new Date(Date.UTC(2026, 10, 26, 12, 0, asks)).toUTCString()
      return { status: 200, data: { data: { ...STEVE, runes: balance } }, headers: { date } }
    },
    'GET /management/actions': () => ({ status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'POST /management/players/Steve/runes': (config) =>
      new Promise<Reply>((_, reject) => {
        lose = () => {
          balance += 500
          down = true
          reject(new AxiosError('lost', AxiosError.ETIMEDOUT, config))
        }
      }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[managementPlayerPage('Steve')]}>
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { level: 2, name: 'Fiók' })
  fireEvent.click(screen.getByRole('button', { name: 'Rúna módosítása' }))
  const popup = await screen.findByRole('dialog', { name: 'Rúna módosítása' })
  expect(text(popup)).toContain(NOW_12500)
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '500' } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))
  await screen.findByRole('button', { name: 'Jóváírás…' })

  if (comeBack) {
    const before = asks
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await waitFor(() => expect(asks).toBe(before + 1))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  }
  const before = asks
  await act(async () => lose())
  await waitFor(() => expect(text(popup)).toContain('Nem biztos, hogy a módosítás megtörtént.'))
  await waitFor(() => expect(asks).toBeGreaterThan(before))
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  return text(popup)
}

it('repro: a balance asked while the lost change was on its way is not given as the present one', async () => {
  expect(await creditWithLostAnswer(true)).not.toContain(NOW_12500)
})

it('control: without coming back the old balance is marked as old', async () => {
  expect(await creditWithLostAnswer(false)).not.toContain(NOW_12500)
})
