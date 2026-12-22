/**
 * A transfer's answer is lost, and the player presses Igen again while the device is offline. That second try never
 * leaves the browser, but it says nothing about the first one, which may have been made: the transfer keeps its id, or
 * the next Igen would be a new transfer to the server, and the runes would go twice.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { account } from '@/test/shopper'
import '@/test/toastMock'


let online: boolean
/** The id of every transfer that reached the server. */
let ids: string[]
/** What the server answers to the first one. */
let first: Reply

beforeEach(() => {
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=x'
  online = true
  ids = []
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes: 1000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /me/rune-transfers': (config): Reply => {
      if (!online) throw new AxiosError('Network Error', AxiosError.ERR_NETWORK)
      ids.push((JSON.parse(config.data as string) as { transfer_id: string }).transfer_id)
      return ids.length === 1 ? first : { status: 201, data: { data: {} } }
    },
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const popup = () => screen.findByRole('alertdialog')
const pressYes = async () => fireEvent.click(within(await popup()).getByRole('button', { name: 'Igen' }))
const popupClosed = () => waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

async function askFor300ToSteve() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <TransferPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText(/^1000 rúna$/)
  const box = await screen.findByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '300' } })
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
}

it('a try that never left keeps the id of the one whose answer was lost', async () => {
  first = { status: 504 }
  await askFor300ToSteve()
  await pressYes()
  await screen.findByText(/^Nem kaptunk biztos választ/)

  online = false
  await pressYes()
  // The press has ended: Igen can be pressed again, or (when it counts as a refusal) the popup is gone.
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Igen' })?.getAttribute('aria-disabled')).not.toBe('true'))

  online = true
  if (!screen.queryByRole('alertdialog')) fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  await pressYes()
  await waitFor(() => expect(ids).toHaveLength(2))
  expect(ids[1]).toBe(ids[0])
})

it('control: after a definite refusal the same request is a new transfer', async () => {
  first = { status: 409, data: { message: 'Most nem küldhetsz rúnát.', code: 'runes.not_now' } }
  await askFor300ToSteve()
  await pressYes()
  await popupClosed()

  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  await pressYes()
  await waitFor(() => expect(ids).toHaveLength(2))
  expect(ids[1]).not.toBe(ids[0])
})
