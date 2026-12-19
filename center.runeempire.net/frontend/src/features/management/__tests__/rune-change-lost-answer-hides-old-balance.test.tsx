/**
 * Regression test (review 2026-12-18, second round, A12-1). The bug it guards against:
 * a rune change whose answer is lost says "Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.", and the page
 * asks the player again. When that ask fails too (the backend is still down), the popup goes on saying "Most 12 500
 * rúnája van", the balance from BEFORE the change, as if it were the answer to "nézd meg": the manager credits again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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

const DOWN: Reply = { status: 502, data: '' }
const text = (node: HTMLElement) => node.textContent!.replace(/\s/g, ' ')
const runes = (amount: number) => countFormat.format(amount).replace(/\s/g, ' ')

/** Credits 500 runes; the change lands, its answer is lost. `downAfter`: the backend does not answer after it either. */
async function creditWithLostAnswer(downAfter: boolean) {
  let balance = 12500
  let down = false
  let asksAfter = 0
  const answered = (reply: Reply): Reply => {
    if (balance !== 12500) asksAfter += 1
    return down ? DOWN : reply
  }
  installFakeBackend({
    'GET /management/players/Steve': () => answered({ status: 200, data: { data: { ...STEVE, runes: balance } } }),
    'GET /management/actions': () => (down ? DOWN : { status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
    'POST /management/players/Steve/runes': (config) => {
      balance += 500
      down = downAfter
      throw new AxiosError('lost', AxiosError.ETIMEDOUT, config)
    },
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
  expect(text(popup)).toContain(`Most ${runes(12500)} rúnája van`)
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '500' } })
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Indok' }), { target: { value: 'Event' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Jóváírás' }))
  await waitFor(() => expect(text(popup)).toContain('Nem biztos, hogy a módosítás megtörtént.'))
  await waitFor(() => expect(asksAfter).toBeGreaterThan(0))
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  return { popup, balance }
}

it('the balance from before the lost change is not given as the present one', async () => {
  const { popup, balance } = await creditWithLostAnswer(true)
  expect(balance).toBe(13000)
  expect(text(popup)).not.toContain(`Most ${runes(12500)} rúnája van`)
})

it('when the page can ask again, the popup shows the real balance', async () => {
  const { popup, balance } = await creditWithLostAnswer(false)
  expect(balance).toBe(13000)
  expect(text(popup)).toContain(`Most ${runes(13000)} rúnája van`)
})
