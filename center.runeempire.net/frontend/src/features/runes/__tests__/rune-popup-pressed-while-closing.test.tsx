/**
 * Regression test. The bug it guards against: the purchase and the transfer popup fade out for a moment after an answer
 * or Mégse, and their Igen still worked then. A double click on a fast server sent the request twice (two "Megvetted"
 * toasts), and Igen right after Mégse spent the runes of a player who had just said no.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { RanksPage } from '@/features/ranks/RanksPage'
import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }

let runes: number
let requests: number
/** Which request's answer is lost on the way back; 0: none. */
let lostAnswer: number
/** Ends the popup's closing animation. */
let faded: () => void

beforeEach(() => {
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  runes = 1000
  requests = 0
  lostAnswer = 0
  // The backend: a known id answers the write already made, a new one takes the 100 runes.
  const made = new Set<string>()
  const take = (id: string): Reply => {
    requests += 1
    if (!made.has(id)) runes -= 100
    made.add(id)
    return requests === lostAnswer ? { status: 504 } : { status: 201, data: { data: {} } }
  }
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({ status: 200, data: { data: [] } }),
    'GET /ranks': () => ({
      status: 200,
      data: {
        data: [{ group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: null, prefix_url: null, season_ends_at: null, color: null, prices: [{ days: 30, runes: 100 }] }],
      },
    }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /ranks/dragon/purchase': (config) => take((JSON.parse(config.data as string) as { purchase_id: string }).purchase_id),
    'POST /me/rune-transfers': (config) => take((JSON.parse(config.data as string) as { transfer_id: string }).transfer_id),
  })
  // jsdom has no animations, so a popup would be gone at once.
  const fade = new Promise<void>((resolve) => (faded = resolve))
  Element.prototype.getAnimations = vi.fn(() => [{ finished: fade } as unknown as Animation])
})

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'getAnimations')
  act(() => void toast.dismiss())
  cleanup()
})

function open(page: React.ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{page}</MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  )
  return screen.findByText(/^1000 rúna$/, { selector: 'section span' })
}

async function askForTheRank() {
  fireEvent.click(await screen.findByRole('button', { name: /: Dragon, 30 nap$/ }))
}

async function buyARank() {
  await open(<RanksPage />)
  await askForTheRank()
}

async function sendRunes() {
  await open(<TransferPage />)
  const box = screen.getByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '100' } })
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
}

const press = async (name: string) => fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name }))
/** The popup is on its way out: Base UI marks it so. */
const closing = () => waitFor(() => expect(screen.getByRole('alertdialog').hasAttribute('data-closed')).toBe(true))
/** Whatever the last press started is in. */
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))

const popups: [string, () => Promise<void>][] = [
  ['a purchase', buyARank],
  ['a transfer', sendRunes],
]

it.each(popups)('Igen right after Mégse spends nothing: %s', async (_, ask) => {
  await ask()
  await press('Mégse')
  await closing()
  await press('Igen')
  await settled()

  expect(runes).toBe(1000)
})

it.each(popups)('Igen pressed again once the answer is in sends nothing more: %s', async (_, ask) => {
  await ask()
  await press('Igen')
  await closing()
  await press('Igen')
  await settled()

  expect(requests).toBe(1)
  expect(runes).toBe(900)
})

it('a double press whose second answer is lost does not swallow the next purchase', async () => {
  lostAnswer = 2
  await buyARank()
  await press('Igen')
  await closing()
  await press('Igen')
  await settled()
  await act(async () => faded())
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await askForTheRank()
  await press('Igen')
  await settled()

  expect(runes).toBe(800)
})

it.each(popups)('one press sends it once: %s', async (_, ask) => {
  await ask()
  await press('Igen')
  await closing()

  expect(requests).toBe(1)
  expect(runes).toBe(900)
})
