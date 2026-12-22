/**
 * Regression test. The bug it guards against:
 * the player logs out and in as another account in a second tab, and comes back to this one within a minute.
 * This tab keeps the first account's name and balance (useAccount's staleTime), while its transfer is paid by the second.
 * A tab switch fires `visibilitychange`; a click back from a window beside this one only `focus` (this one was visible
 * all along).
 */
import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it } from 'vitest'

import { useAccount } from '@/features/auth/queries'
import { TransferPage } from '@/features/runes/TransferPage'
import { queryClient } from '@/queryClient'
import { installFakeBackend } from '@/test/fakeBackend'
import { settle } from '@/test/settle'

type Name = 'Alice' | 'Bob'
let session: Name
let runes: Record<Name, number>

const account = (name: Name) => ({ uuid: `u-${name}`, username: name.toLowerCase(), display_name: name, registered_at: null })

function Who() {
  return <p>{`Belépve: ${useAccount().data?.display_name}`}</p>
}

beforeEach(async () => {
  document.cookie = 'XSRF-TOKEN=x'
  session = 'Alice'
  runes = { Alice: 1000, Bob: 5000 }
  queryClient.clear()
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account(session) } }),
    'GET /me/stats': () => ({
      status: 200,
      data: { data: { runes: runes[session], playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } },
    }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /me/rune-transfers': (config) => {
      const { amount, recipient } = JSON.parse(config.data as string) as { amount: number; recipient: string }
      runes[session] -= amount
      return { status: 201, data: { data: { recipient, amount } } }
    },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Who />
        <TransferPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText(/1000 rúna/)
})

/** What the browser fires on each way back to this page. */
const WAYS_BACK: [string, () => Event][] = [
  ['from another tab', () => new Event('visibilitychange')],
  ['from a window beside it', () => new FocusEvent('focus')],
]

async function comeBack(event: Event) {
  fireEvent(window, event)
  // Every answer of the fake backend is in by then.
  await settle(100)
}

/** Sends 100 runes to Steve; answers who the page said was paying, and from what balance it counted. */
async function send() {
  const box = screen.getByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'Ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '100' } })
  const shown = screen.getByText(/^Belépve/).textContent
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Igen' }))
  await waitFor(() => expect(runes.Alice + runes.Bob).toBe(5900))
  return shown
}

it.each(WAYS_BACK)('back %s, the account shown on the page is the one that pays', async (_way, event) => {
  session = 'Bob'
  await comeBack(event())

  const shown = await send()
  const paid = runes.Bob === 4900 ? 'Bob' : 'Alice'
  expect(`Belépve: ${paid}`).toBe(shown)
})

it.each(WAYS_BACK)('back %s with no other login meanwhile, the shown account pays', async (_way, event) => {
  await comeBack(event())

  const shown = await send()
  const paid = runes.Bob === 4900 ? 'Bob' : 'Alice'
  expect(`Belépve: ${paid}`).toBe(shown)
})
