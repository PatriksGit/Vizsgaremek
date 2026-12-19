/**
 * Regression test (review 2026-12-18, second round, A11-3). The bug it guards against:
 * the transfer's popup is open on this tab as Shopper; in another tab Alex logs in. Back on this tab /auth/me
 * answers Alex, but the page under RequireAccount is not built again: the popup Shopper opened stays, with Shopper's
 * numbers, and its Igen takes Alex's runes.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { RequireAccount } from '@/features/auth/guards'
import { useAccount } from '@/features/auth/queries'
import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const shopper = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const alex = { uuid: '00000000-0000-0000-0000-000000000010', username: 'alex', display_name: 'Alex', registered_at: '2026-01-01T10:00:00Z' }

/** Whose session the browser's cookie holds. */
let session: typeof shopper
let runes: Record<string, number>

/** The frame's account menu names the player. */
const Frame = () => <p>Belépve: {useAccount().data?.display_name}</p>

beforeEach(() => {
  stubBrowserApis()
  document.cookie = 'XSRF-TOKEN=x'
  session = shopper
  runes = { Shopper: 1000, Alex: 5000 }
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: session } }),
    'GET /me/stats': () => ({
      status: 200,
      data: { data: { runes: runes[session.display_name], playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } },
    }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /me/rune-transfers': (config) => {
      runes[session.display_name] -= (JSON.parse(config.data as string) as { amount: number }).amount
      return { status: 201, data: { data: {} } }
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <Frame />
        <RequireAccount>
          <TransferPage />
        </RequireAccount>
      </MemoryRouter>
    </QueryClientProvider>,
  )
})

afterEach(cleanup)

async function openPopup() {
  await screen.findByText(/^1000 rúna$/)
  const box = screen.getByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '300' } })
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  await screen.findByRole('alertdialog')
}

/** Coming back to the tab asks /auth/me again; everything it starts is in. */
async function comeBackToTheTab(name: string) {
  act(() => {
    window.dispatchEvent(new Event('visibilitychange'))
  })
  await waitFor(() => expect(screen.getByText(/^Belépve:/).textContent).toBe(`Belépve: ${name}`))
  await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
}

/** Presses Igen if the popup is still there. */
async function pressYes() {
  const popup = screen.queryByRole('alertdialog')
  if (popup) fireEvent.click(within(popup).getByRole('button', { name: 'Igen' }))
  await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
}

it("the popup Shopper opened does not take Alex's runes", async () => {
  await openPopup()
  session = alex
  await comeBackToTheTab('Alex')
  await pressYes()

  expect(runes).toEqual({ Shopper: 1000, Alex: 5000 })
})

it('back as the same player, the popup is still there and sends', async () => {
  await openPopup()
  await comeBackToTheTab('Shopper')
  await pressYes()

  expect(runes).toEqual({ Shopper: 700, Alex: 5000 })
})
