/**
 * The Management players table (owner, 2026-12-01, artboard Players): one search box, the Rang / 2FA / Állapot
 * filters and a table of 25 players a page, everything held in the address (?q=&rang=&2fa=&allapot=&oldal=).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { InternalAxiosRequestConfig } from 'axios'
import { Link, MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ManagementPlayersPage } from '@/features/management/ManagementPlayersPage'
import type { PlayerRow } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const RANKS = [
  { group: 'caster', name: 'Caster' },
  { group: 'manager', name: 'Manager' },
]

const CLAUDE: PlayerRow = {
  name: 'ClaudeTeszt',
  email: 'cl•••••@example.com',
  rank: { group: 'default', name: 'Játékos', color: null },
  two_factor_enabled: false,
  locked: false,
  last_login_at: null,
  registered_at: '2026-11-22T10:00:00Z',
}

const PATRIK: PlayerRow = {
  name: 'PatrikT',
  email: 'pa•••••@example.com',
  rank: { group: 'caster', name: 'Caster', color: '#A13FD6' },
  two_factor_enabled: true,
  locked: true,
  // 09:31 UTC in November is 10:31 in Budapest.
  last_login_at: '2026-11-26T09:31:00Z',
  registered_at: '2026-07-10T08:00:00Z',
}

const FRESH: PlayerRow = {
  name: 'Fresh',
  email: null,
  rank: null,
  two_factor_enabled: false,
  locked: false,
  last_login_at: null,
  registered_at: null,
}

/** One page of the table as the backend answers it. */
type Meta = { page: number; per_page: number; total: number; ranks: typeof RANKS }

function page(rows: PlayerRow[], meta: Partial<Meta> = {}): Reply {
  return { status: 200, data: { data: rows, meta: { page: 1, per_page: 25, total: rows.length, ranks: RANKS, ...meta } } }
}

/** `count` made-up players, by name, as a long list the fake pages through. */
function players(count: number): PlayerRow[] {
  return Array.from({ length: count }, (_, index) => ({ ...CLAUDE, name: `Player${String(index + 1).padStart(4, '0')}` }))
}

/** A fake that pages `all` 25 at a time by the request's oldal, like the backend. */
function paged(all: PlayerRow[]): Handler {
  return (config) => {
    const number = Number(config.params?.oldal ?? 1)
    return page(all.slice((number - 1) * 25, number * 25), { page: number, total: all.length })
  }
}

const requests: Record<string, unknown>[] = []

function renderPage(handler: Handler, path = '/management/jatekosok') {
  requests.length = 0
  installFakeBackend({
    'GET /management/players': (config: InternalAxiosRequestConfig) => {
      requests.push({ ...config.params })
      return handler(config)
    },
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <ManagementPlayersPage />
        <AddressProbe />
        <Link to="/management/jatekosok">Játékosok menü</Link>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}

/** What the address holds, for the tests of the table kept in it. */
function AddressProbe() {
  return <output data-testid="address">{useLocation().search}</output>
}

const address = () => screen.getByTestId('address').textContent
const box = () => screen.getByRole('searchbox', { name: 'Keresés' }) as HTMLInputElement
const select = (name: string) => screen.getByRole('combobox', { name }) as HTMLSelectElement
const rowOf = (name: string) => screen.getByRole('link', { name }).closest('tr')!
const pause = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

it('lists the players with masked e-mail, rank tag, 2FA and state', async () => {
  renderPage(() => page([CLAUDE, PATRIK, FRESH]))

  await screen.findByRole('link', { name: 'PatrikT' })
  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    'Játékos',
    'E-mail',
    'Rang',
    '2FA',
    'Állapot',
    'Utolsó belépés',
    'Regisztrált',
  ])

  const claude = rowOf('ClaudeTeszt')
  expect(within(claude).getByText('cl•••••@example.com')).toBeTruthy()
  expect(within(claude).getByText('Játékos')).toBeTruthy()
  expect(within(claude).getByText('Ki')).toBeTruthy()
  expect(within(claude).getByText('Aktív')).toBeTruthy()
  expect(within(claude).getByText('még nem lépett be')).toBeTruthy()
  expect(within(claude).getByText('2026.11.22.')).toBeTruthy()

  const patrik = rowOf('PatrikT')
  expect(within(patrik).getByText('Caster').style.color).toBe('rgb(161, 63, 214)')
  expect(within(patrik).getByText('Be')).toBeTruthy()
  expect(within(patrik).getByText('Zárolva')).toBeTruthy()
  expect(within(patrik).getByText(/10:31/)).toBeTruthy()
  expect(within(patrik).getByText('2026.07.10.')).toBeTruthy()

  // No address and no registration date: the account has none. No rank: LuckPerms could not be read.
  const cells = within(rowOf('Fresh'))
    .getAllByRole('cell')
    .map((cell) => cell.textContent)
  expect(cells[1]).toBe('— (nincs)')
  expect(cells[2]).toBe('— (most nem érhető el)')
  expect(cells[6]).toBe('— (nincs)')
})

it("a row links to the player's page", async () => {
  renderPage(() => page([PATRIK]))

  const link = await screen.findByRole('link', { name: 'PatrikT' })
  expect(link.getAttribute('href')).toBe('/management/jatekosok/PatrikT')
})

it('the search waits for a pause and writes the address', async () => {
  renderPage(() => page([PATRIK]), '/management/jatekosok?oldal=2')
  await screen.findByRole('link', { name: 'PatrikT' })

  fireEvent.change(box(), { target: { value: 'p' } })
  fireEvent.change(box(), { target: { value: 'pa' } })
  fireEvent.change(box(), { target: { value: 'pat' } })
  // Nothing asked while the typing goes on.
  expect(requests.some((params) => 'q' in params)).toBe(false)

  // The text is a new search: the page goes.
  await waitFor(() => expect(address()).toBe('?q=pat'))
  await waitFor(() => expect(requests.at(-1)).toEqual({ q: 'pat' }))
  expect(requests.filter((params) => 'q' in params)).toEqual([{ q: 'pat' }])
})

it('one letter asks without q', async () => {
  renderPage(() => page([PATRIK]))
  await screen.findByRole('link', { name: 'PatrikT' })

  fireEvent.change(box(), { target: { value: 'p' } })

  await waitFor(() => expect(address()).toBe('?q=p'))
  await pause(50)
  expect(requests.every((params) => !('q' in params))).toBe(true)
  expect(screen.getByRole('link', { name: 'PatrikT' })).toBeTruthy()
})

it('an accented text asks nothing and says why', async () => {
  renderPage(() => page([PATRIK]))
  await screen.findByRole('link', { name: 'PatrikT' })
  const asked = requests.length

  fireEvent.change(box(), { target: { value: 'pátrik' } })

  expect(await screen.findByText('Csak ékezet nélküli betűk, számok és jelek kereshetők.')).toBeTruthy()
  await waitFor(() => expect(address()).toBe('?q=p%C3%A1trik'))
  await pause(300)
  expect(requests.length).toBe(asked)
})

describe('each filter writes the address and resets the page', () => {
  it.each([
    ['Rang', 'caster', '?q=pat&rang=caster', { q: 'pat', rang: 'caster' }],
    ['2FA', 'ki', '?q=pat&2fa=ki', { q: 'pat', '2fa': 'ki' }],
    ['Állapot', 'zarolva', '?q=pat&allapot=zarolva', { q: 'pat', allapot: 'zarolva' }],
  ])('%s', async (label, value, written, asked) => {
    renderPage(() => page([PATRIK], { page: 3, total: 80 }), '/management/jatekosok?q=pat&oldal=3')
    // The Rang options come with the answer: a value without its option is ignored.
    await screen.findByRole('link', { name: 'PatrikT' })

    fireEvent.change(select(label), { target: { value } })

    await waitFor(() => expect(address()).toBe(written))
    expect(select(label).value).toBe(value)
    await waitFor(() => expect(requests.at(-1)).toEqual(asked))
  })
})

it('a filter picked while the text waits keeps both', async () => {
  renderPage(() => page([PATRIK]))
  await screen.findByRole('link', { name: 'PatrikT' })

  fireEvent.change(box(), { target: { value: 'pat' } })
  fireEvent.change(select('2FA'), { target: { value: 'be' } })

  await waitFor(() => expect(address()).toBe('?q=pat&2fa=be'))
  await waitFor(() => expect(requests.at(-1)).toEqual({ q: 'pat', '2fa': 'be' }))
})

it('the filters and the page come from the address', async () => {
  renderPage(() => page([PATRIK], { page: 2, total: 30 }), '/management/jatekosok?rang=caster&2fa=ki&oldal=2')

  await screen.findByRole('link', { name: 'PatrikT' })
  expect(requests[0]).toEqual({ rang: 'caster', '2fa': 'ki', oldal: 2 })
  expect(select('Rang').value).toBe('caster')
  expect(select('2FA').value).toBe('ki')
  expect(select('Állapot').value).toBe('')
})

it('an unknown value in the address reads as mind and an odd page as the first', async () => {
  renderPage(() => page([PATRIK]), '/management/jatekosok?2fa=talan&allapot=x&oldal=abc')

  await screen.findByRole('link', { name: 'PatrikT' })
  expect(requests[0]).toEqual({})
  expect(select('2FA').value).toBe('')
  expect(select('Állapot').value).toBe('')
})

it('a rank nobody holds any more stays chosen', async () => {
  let answer: (reply: Reply) => void = () => {}
  renderPage(() => new Promise<Reply>((resolve) => (answer = resolve)), '/management/jatekosok?rang=oldrank')

  // Before the answer, too: never "Rang: mind" over a filtered list.
  await waitFor(() => expect(requests.length).toBe(1))
  expect(select('Rang').value).toBe('oldrank')

  await act(async () => answer(page([], { ranks: RANKS })))
  expect(select('Rang').value).toBe('oldrank')
  expect(requests[0]).toEqual({ rang: 'oldrank' })
})

it('Következő and Előző move the page and are disabled at the ends', async () => {
  const all = players(60)
  // While `hold` is on, an answer waits until the test lets it go (release).
  let hold = false
  const pending: (() => void)[] = []
  const pagedAll = paged(all)
  renderPage((config) =>
    hold ? new Promise<Reply>((resolve) => pending.push(() => resolve(pagedAll(config) as Reply))) : pagedAll(config),
  )
  const release = () => act(async () => pending.shift()?.())
  const previous = () => screen.getByRole('button', { name: 'Előző' }) as HTMLButtonElement
  const next = () => screen.getByRole('button', { name: 'Következő' }) as HTMLButtonElement

  await screen.findByRole('link', { name: 'Player0001' })
  expect(previous().disabled).toBe(true)
  expect(next().disabled).toBe(false)

  // While page 2 loads, page 1 stays on screen (no skeleton over the kept rows).
  hold = true
  fireEvent.click(next())
  await waitFor(() => expect(address()).toBe('?oldal=2'))
  expect(screen.getByRole('link', { name: 'Player0001' })).toBeTruthy()
  hold = false
  await release()

  await screen.findByRole('link', { name: 'Player0026' })
  expect(requests.at(-1)).toEqual({ oldal: 2 })
  expect(previous().disabled).toBe(false)
  expect(next().disabled).toBe(false)

  fireEvent.click(next())
  await screen.findByRole('link', { name: 'Player0051' })
  expect(address()).toBe('?oldal=3')
  expect(next().disabled).toBe(true)
  expect(previous().disabled).toBe(false)

  fireEvent.click(previous())
  await screen.findByRole('link', { name: 'Player0026' })
  fireEvent.click(previous())
  await screen.findByRole('link', { name: 'Player0001' })
  // The first page is the address without oldal.
  expect(address()).toBe('')
})

it('shows the range and the total', async () => {
  renderPage(() => page(players(25), { page: 2, total: 1284 }), '/management/jatekosok?oldal=2')

  // countFormat groups the digits only from five: 1284, not "1 284".
  expect(await screen.findByText('26–50 / 1284')).toBeTruthy()
})

it('a page past the end moves to the last page', async () => {
  renderPage(paged(players(60)), '/management/jatekosok?2fa=ki&oldal=99')

  await screen.findByRole('link', { name: 'Player0051' })
  expect(address()).toBe('?2fa=ki&oldal=3')
  expect(requests.map((params) => params.oldal)).toEqual([99, 3])
})

it('a kept answer of another filter never moves the page by its total', async () => {
  // Page 99 answers empty at once (60 players: the last page is 3); every later request stays on its way.
  renderPage(
    (config) => (config.params?.oldal === 99 ? page([], { page: 99, total: 60 }) : new Promise<Reply>(() => {})),
    '/management/jatekosok?2fa=ki&oldal=99',
  )
  await waitFor(() => expect(address()).toBe('?2fa=ki&oldal=3'))

  // A new filter while page 3 loads: the kept page-99 answer (empty, 60 in all) belongs to the old filter.
  fireEvent.change(select('2FA'), { target: { value: 'be' } })

  await waitFor(() => expect(requests.at(-1)).toEqual({ '2fa': 'be' }))
  await pause(50)
  expect(address()).toBe('?2fa=be')
  expect(requests).not.toContainEqual({ '2fa': 'be', oldal: 3 })
})

it('no match says Nincs találat', async () => {
  renderPage(() => page([], { total: 0 }), '/management/jatekosok?q=zz')

  expect(await screen.findByText('Nincs találat.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Következő' })).toBeNull()
})

it('shows the failure', async () => {
  renderPage(() => ({ status: 429, data: { message: 'Túl sok kérés, várj egy kicsit.', code: 'too_many_requests' } }))

  expect((await screen.findByRole('alert')).textContent).toBe('Túl sok kérés, várj egy kicsit.')
  expect(screen.queryByRole('table')).toBeNull()
})

it('shows skeleton rows while the first answer is on its way', async () => {
  renderPage(() => new Promise<Reply>(() => {}))

  await waitFor(() => expect(requests.length).toBe(1))
  expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(3)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText('Nincs találat.')).toBeNull()
})

it('the box follows an address change it did not write', async () => {
  renderPage(() => page([PATRIK]), '/management/jatekosok?q=pat')
  await screen.findByRole('link', { name: 'PatrikT' })
  expect(box().value).toBe('pat')

  fireEvent.click(screen.getByRole('link', { name: 'Játékosok menü' }))

  await waitFor(() => expect(box().value).toBe(''))
  await pause(300)
  expect(address()).toBe('')
})

it('never shows a full e-mail address', async () => {
  renderPage(() => page([CLAUDE, PATRIK, FRESH]))

  await screen.findByRole('link', { name: 'PatrikT' })
  expect(document.body.textContent).not.toMatch(/[a-z0-9]{3,}@/)
})
