/**
 * Átutalás (/runak/atutalas, POST /api/me/rune-transfers): only a player picked from the list can get runes, the popup
 * asks first, and an unanswered transfer is sent again as the same one.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { TransferPage } from '@/features/runes/TransferPage'
import { watchErrorToast } from '@/test/errorToast'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }

type Body = { recipient: string; amount: number; transfer_id: string }

let sent: Body[]
let reply: (body: Body) => Reply | Promise<Reply>
let players: string[]
let searches: string[]
let runes: number

beforeEach(() => {
  stubBrowserApis()
  document.cookie = 'XSRF-TOKEN=x'
  sent = []
  searches = []
  players = ['Steve', 'Steven', 'Shopper']
  runes = 1000
  reply = ({ recipient, amount }) => ({ status: 201, data: { data: { recipient, amount } } })
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({
      status: 200,
      data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } },
    }),
    'GET /players': (config) => {
      const { q } = config.params as { q: string }
      searches.push(q)
      const hits = players.filter((name) => name.toLowerCase().startsWith(q.toLowerCase()))
      return { status: 200, data: { data: hits.slice(0, 30).map((name) => ({ name })), meta: { more: Math.max(0, hits.length - 30) } } }
    },
    'POST /me/rune-transfers': (config) => {
      const body = JSON.parse(config.data as string) as Body
      sent.push(body)
      return reply(body)
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <MemoryRouter>
        <TransferPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
})

afterEach(cleanup)

const MAY_HAVE_GONE = /^Nem kaptunk biztos választ/
const plain = (element: Element | null) => element?.textContent?.replace(/\s/g, ' ')
const box = () => screen.getByRole('combobox', { name: 'Kinek küldesz?' })
const amountBox = () => screen.getByRole('textbox', { name: 'Mennyit?' })
const type = (text: string) => {
  fireEvent.focus(box())
  // With the inputType a keyboard sends: without one Base UI takes it for the browser's autofill and opens no list.
  fireEvent.input(box(), { target: { value: text }, inputType: 'insertText' })
}
const write = (amount: string) => fireEvent.change(amountBox(), { target: { value: amount } })
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
const yes = () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Igen' }))

async function pick(name: string) {
  type(name.slice(0, 3))
  fireEvent.click(await screen.findByRole('option', { name }))
  await screen.findByRole('button', { name: `${name} a címzett. Másik játékos választása` })
}

async function askFor(name: string, amount: string) {
  await screen.findByText(/1000 rúna/)
  await pick(name)
  write(amount)
  submit()
  return screen.findByRole('alertdialog')
}

it('lists the matching players from the second letter, without the player themselves', async () => {
  type('s')
  expect(await screen.findByText('Írj be legalább 2 betűt a névből.')).toBeTruthy()

  type('st')
  expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['Steve', 'Steven'])
  expect(searches).toEqual(['st'])
  expect(screen.getByText('2 találat')).toBeTruthy()

  type('shopper')
  expect(await screen.findByText('Magadnak nem küldhetsz rúnát.')).toBeTruthy()
  type('nobody')
  expect(await screen.findByText('Nincs ilyen regisztrált játékos.')).toBeTruthy()
})

it('shows at most six cards and says how many more there are', async () => {
  players = Array.from({ length: 35 }, (_, index) => `Steve_${index}`)
  type('steve')

  expect(await screen.findAllByRole('option')).toHaveLength(6)
  expect(screen.getByText('Több mint 6 találat')).toBeTruthy()
  expect(screen.getByText('Még 29 játékos – írj be többet a névből')).toBeTruthy()
})

it('sends to the picked player after the popup, then starts over', async () => {
  const popup = await askFor('Steve', '1 000')

  expect(plain(popup)).toContain('Biztosan elküldöd?1000 rúnaCímzett:SteveUtána 0 rúnád marad.')
  expect(sent).toEqual([])

  yes()
  expect(plain(await screen.findByText(/^Elküldtél/))).toBe('Elküldtél 1000 rúnát neki: Steve.')
  expect(screen.getByRole('link', { name: 'Megnézem a Naplóban' }).getAttribute('href')).toBe('/runak/naplo')
  expect(sent).toEqual([{ recipient: 'Steve', amount: 1000, transfer_id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string }])
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect((box() as HTMLInputElement).value).toBe('')
  expect((amountBox() as HTMLInputElement).value).toBe('')

  // The line stays until the form is used again.
  write('5')
  expect(screen.queryByText(/^Elküldtél/)).toBeNull()
})

it('after a success the focus is on its line, also when the X was used before', async () => {
  await screen.findByText(/1000 rúna/)
  await pick('Steven')
  fireEvent.click(screen.getByRole('button', { name: /Másik játékos választása/ }))
  await askFor('Steve', '100')
  yes()

  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await waitFor(() => expect(plain(document.activeElement)).toContain('Elküldtél 100 rúnát neki: Steve.'))
})

it('the popup itself takes the focus, so the Enter that opened it cannot press Igen', async () => {
  const popup = await askFor('Steve', '100')

  await waitFor(() => expect(document.activeElement).toBe(popup))
})

it('a typed name that was not picked sends nothing', async () => {
  type('Steve')
  await screen.findByRole('option', { name: 'Steve' })
  fireEvent.keyDown(box(), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
  expect((box() as HTMLInputElement).value).toBe('Steve')
  write('5')
  submit()

  expect(screen.getByText('Válassz egy játékost a listából.')).toBeTruthy()
  expect(document.activeElement).toBe(box())
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

it('the picked player can be changed', async () => {
  await pick('Steve')
  expect(document.activeElement).toBe(amountBox())

  fireEvent.click(screen.getByRole('button', { name: /Másik játékos választása/ }))
  expect(document.activeElement).toBe(box())
  await pick('Steven')
})

it.each([
  ['', 'Írd be, hány rúnát küldesz.'],
  ['0', 'Egész számot írj be, legalább 1-et.'],
  ['-5', 'Egész számot írj be, legalább 1-et.'],
  ['1,5', 'Egész számot írj be, legalább 1-et.'],
  ['1001', 'Legfeljebb 1000 rúnát küldhetsz.'],
  ['9999999999', 'Legfeljebb 1000 rúnát küldhetsz.'],
])('an amount of "%s" is refused on the page', async (amount, message) => {
  await screen.findByText(/1000 rúna/)
  await pick('Steve')
  write(amount)
  submit()

  expect(plain(screen.getByRole('alert'))).toBe(message)
  expect(document.activeElement).toBe(amountBox())
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(sent).toEqual([])
})

it('with no runes it says so', async () => {
  runes = 0
  await screen.findByText(/^0 rúna$/)
  await pick('Steve')
  write('5')
  submit()

  expect(screen.getByText('Nincs rúnád, amit elküldhetnél.')).toBeTruthy()
})

it('a recipient the backend refuses is marked, and takes the focus', async () => {
  reply = () => ({ status: 404, data: { code: 'players.not_found', message: 'Nincs ilyen játékos.' } })
  await askFor('Steve', '100')
  yes()

  const error = await screen.findByText('Nincs ilyen játékos.')
  const picked = await screen.findByRole('button', { name: /Másik játékos választása/ })
  expect(picked.getAttribute('aria-describedby')).toBe(error.id)
  await waitFor(() => expect(document.activeElement).toBe(picked))
})

it.each([
  ['runes.not_enough', 409, 'Nincs ennyi rúnád.', 'under the amount'],
  ['runes.transfer_busy', 409, 'A rúnák most foglaltak.', 'in a toast'],
  ['too_many_requests', 429, 'Túl sok kérés.', 'in a toast'],
])('a refusal (%s) closes the popup, says why, and the next try is a new transfer', async (code, status, message, where) => {
  const errorToast = watchErrorToast()
  reply = () => ({ status, data: { code, message } })
  await askFor('Steve', '500')
  yes()

  if (where === 'in a toast') expect(await errorToast()).toBe(message)
  else expect((await screen.findByText(message)).getAttribute('role')).toBe('alert')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  submit()
  await screen.findByRole('alertdialog')
  yes()
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[1].transfer_id).not.toBe(sent[0].transfer_id)
})

it('an unknown outcome is sent again as the same transfer, also after Mégse', async () => {
  reply = () => ({ status: 500, data: { code: 'server_error', message: 'x' } })
  await askFor('Steve', '800')
  yes()
  expect(await screen.findByText(MAY_HAVE_GONE)).toBeTruthy()

  // Neither says how the first one ended.
  for (const answer of [{ status: 409, data: { code: 'runes.transfer_busy', message: 'x' } }, { status: 429, data: { code: 'too_many_requests', message: 'x' } }]) {
    reply = () => answer
    const before = sent.length
    yes()
    await waitFor(() => expect(sent).toHaveLength(before + 1))
    expect(await screen.findByText(MAY_HAVE_GONE)).toBeTruthy()
  }

  // It had gone through: the balance is too small for a second one, but this is not a second one.
  runes = 200
  fireEvent.click(screen.getByRole('button', { name: 'Mégse' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  submit()
  await screen.findByRole('alertdialog')
  reply = ({ recipient, amount }) => ({ status: 201, data: { data: { recipient, amount } } })
  yes()

  expect(await screen.findByText(/^Elküldtél 800 rúnát neki: Steve\. Összesen egyszer küldtük el\.$/)).toBeTruthy()
  expect(screen.queryByText(/Lehet, hogy elment/)).toBeNull()
  expect(new Set(sent.map((body) => body.transfer_id)).size).toBe(1)
})

it('after Mégse the form keeps saying that an unanswered transfer may have gone', async () => {
  reply = () => ({ status: 500, data: { code: 'server_error', message: 'x' } })
  await askFor('Steve', '800')
  yes()
  await screen.findByText(MAY_HAVE_GONE)
  expect(screen.getByText('Nem tudjuk, sikerült-e')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Mégse' }))

  expect(plain(await screen.findByText(/^Lehet, hogy elment/))).toBe('Lehet, hogy elment: 800 rúna neki: Steve.')
  expect(screen.getByRole('link', { name: 'Megnyitom a Naplót' })).toBeTruthy()

  // Neither an edit nor another transfer's success is an answer to it.
  reply = ({ recipient, amount }) => ({ status: 201, data: { data: { recipient, amount } } })
  write('100')
  submit()
  await screen.findByRole('alertdialog')
  yes()
  await screen.findByText(/^Elküldtél/)
  expect(await screen.findByText(/^Lehet, hogy elment/)).toBeTruthy()
  expect(sent[1].transfer_id).not.toBe(sent[0].transfer_id)
})

it('the same transfer asked for again after a success is a new one', async () => {
  await askFor('Steve', '100')
  yes()
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await askFor('Steve', '100')
  yes()

  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[1].transfer_id).not.toBe(sent[0].transfer_id)
})

it('a double click sends one request, and the popup stays until the answer', async () => {
  let finish: (answer: Reply) => void = () => {}
  reply = () => new Promise((resolve) => (finish = resolve))
  const popup = await askFor('Steve', '100')
  const button = within(popup).getByRole('button', { name: 'Igen' })
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() => expect(sent).toHaveLength(1))
  fireEvent.keyDown(popup, { key: 'Escape' })
  expect(screen.getByRole('alertdialog')).toBeTruthy()

  finish({ status: 201, data: { data: {} } })
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(sent).toHaveLength(1)
})
