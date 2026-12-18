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
import { matchOnly, TABLET } from '@/test/media'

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
  online: false,
  last_login_at: null,
  registered_at: '2026-11-22T10:00:00Z',
}

const PATRIK: PlayerRow = {
  name: 'PatrikT',
  email: 'pa•••••@example.com',
  rank: { group: 'caster', name: 'Caster', color: '#A13FD6' },
  two_factor_enabled: true,
  locked: true,
  online: true,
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
  online: false,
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

function renderPage(handler: Handler, path = '/management/jatekosok', extra: Record<string, Handler> = {}) {
  requests.length = 0
  installFakeBackend({
    'GET /management/players': (config: InternalAxiosRequestConfig) => {
      requests.push({ ...config.params })
      return handler(config)
    },
    ...extra,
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
  // The default group is plain muted text, not a tag.
  expect(within(claude).getByText('Játékos').className).toContain('text-muted-foreground')
  expect(within(claude).getByText('Ki')).toBeTruthy()
  // Állapot is in game or not (accounts.active); a lock is a tag beside it.
  expect(within(claude).getByText('Offline')).toBeTruthy()
  expect(within(claude).queryByText('Zárolva')).toBeNull()
  expect(within(claude).getByText('Még nem lépett be')).toBeTruthy()
  expect(within(claude).getByText('2026. nov. 22.')).toBeTruthy()

  const patrik = rowOf('PatrikT')
  expect(within(patrik).getByText('Caster').style.color).toBe('rgb(161, 63, 214)')
  expect(within(patrik).getByText('Be')).toBeTruthy()
  expect(within(patrik).getByText('Online')).toBeTruthy()
  expect(within(patrik).getByText('Zárolva')).toBeTruthy()
  expect(within(patrik).getByText('2026. nov. 26. 10:31')).toBeTruthy()
  expect(within(patrik).getByText('2026. júl. 10.')).toBeTruthy()

  // No address and no registration date: the account has none. No rank: LuckPerms could not be read.
  const cells = within(rowOf('Fresh'))
    .getAllByRole('cell')
    .map((cell) => cell.textContent)
  expect(cells[1]).toBe('— (nincs)')
  expect(cells[2]).toBe('— (most nem érhető el)')
  expect(cells[6]).toBe('— (nincs)')
})

it('the search box stops at 255 characters and has no autocomplete or spellcheck', async () => {
  renderPage(() => page([PATRIK]))
  await screen.findByRole('link', { name: 'PatrikT' })

  // jsdom's fireEvent.change ignores maxLength, so the box's attributes are asserted.
  expect(box().maxLength).toBe(255)
  expect(box().getAttribute('autocomplete')).toBe('off')
  expect(box().getAttribute('spellcheck')).toBe('false')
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
    ['Állapot', 'online', '?q=pat&allapot=online', { q: 'pat', allapot: 'online' }],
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

  // A search is set: the empty state, with the footer under it.
  expect(await screen.findByText('Nincs találat')).toBeTruthy()
  expect(screen.getByText('Erre a keresésre és szűrésre egy játékos sem illik.')).toBeTruthy()
  expect(screen.getByText('0 játékos')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Következő' })).toBeNull()
})

it('no player at all without a search or filter says Még nincs játékos, with no Szűrők törlése', async () => {
  renderPage(() => page([], { total: 0 }))

  expect(await screen.findByText('Még nincs játékos')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Szűrők törlése' })).toBeNull()
  expect(screen.getByText('0 játékos')).toBeTruthy()
})

it('Szűrők törlése clears the search and the filters', async () => {
  renderPage(() => page([], { total: 0 }), '/management/jatekosok?q=zz&rang=caster&2fa=ki&allapot=zarolva')

  fireEvent.click(await screen.findByRole('button', { name: 'Szűrők törlése' }))

  await waitFor(() => expect(address()).toBe(''))
  await waitFor(() => expect(box().value).toBe(''))
  expect(select('Rang').value).toBe('')
  expect(select('2FA').value).toBe('')
  expect(select('Állapot').value).toBe('')
})

it('the selects carry their label in every option, as the canvas draws them', async () => {
  renderPage(() => page([PATRIK]))
  await screen.findByRole('link', { name: 'PatrikT' })

  const texts = (name: string) => Array.from(select(name).options).map((option) => option.textContent)
  expect(texts('Rang')).toEqual(['Rang: mind', 'Rang: Játékos', 'Rang: Caster', 'Rang: Manager'])
  expect(texts('2FA')).toEqual(['2FA: mind', '2FA: Bekapcsolva', '2FA: Kikapcsolva'])
  expect(texts('Állapot')).toEqual(['Állapot: mind', 'Állapot: Online', 'Állapot: Offline', 'Állapot: Zárolva'])
})

it('the footer counts the players', async () => {
  renderPage(() => page([CLAUDE, PATRIK, FRESH]))

  expect(await screen.findByText('3 játékos')).toBeTruthy()
})

it('the page buttons show only when there is more than one page', async () => {
  renderPage(() => page(players(16)))
  await screen.findByRole('link', { name: 'Player0001' })
  expect(screen.getByText('16 játékos')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Következő' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Előző' })).toBeNull()
  cleanup()

  renderPage(paged(players(60)))
  await screen.findByRole('link', { name: 'Player0001' })
  expect(screen.getByText('60 játékos')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Következő' }))
  await screen.findByRole('link', { name: 'Player0026' })
  expect(address()).toBe('?oldal=2')
  expect(screen.getByRole('button', { name: 'Előző' })).toBeTruthy()
})

it('renders one tree: one link per player, a table only on the desktop', async () => {
  renderPage(() => page([CLAUDE, PATRIK]))
  await screen.findByRole('link', { name: 'PatrikT' })
  expect(screen.getAllByRole('link', { name: /^(ClaudeTeszt|PatrikT)$/ })).toHaveLength(2)
  expect(screen.getByRole('table')).toBeTruthy()
  cleanup()

  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({
    matches: query === '(max-width: 767px)',
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  try {
    renderPage(() => page([CLAUDE, PATRIK]))
    await screen.findByRole('link', { name: 'PatrikT' })
    expect(screen.getAllByRole('link', { name: /^(ClaudeTeszt|PatrikT)$/ })).toHaveLength(2)
    expect(screen.queryByRole('table')).toBeNull()
  } finally {
    window.matchMedia = original
  }
})

it('a tablet (below lg) gets the card list, with the full filter labels', async () => {
  const restore = matchOnly(TABLET)
  try {
    renderPage(() => page([CLAUDE, PATRIK]))
    await screen.findByRole('link', { name: 'PatrikT' })
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('link', { name: 'PatrikT' }).closest('li')).toBeTruthy()
    // Only a phone shortens the "mind" options.
    expect(Array.from(select('Rang').options)[0].textContent).toBe('Rang: mind')
  } finally {
    restore()
  }
})

/** The shop's list (GET /ranks) with a prefix image for the caster group. */
const SHOP_WITH_CASTER: Record<string, Handler> = {
  'GET /ranks': () => ({
    status: 200,
    data: {
      data: [
        {
          group: 'caster',
          name: 'Caster',
          details: '',
          gif_url: null,
          prefix_url: '/rank_icons/caster.png',
          prices: [],
          season_ends_at: null,
          color: null,
        },
      ],
    },
  }),
}

it('the table shows a rank as its prefix image, the default group as Játékos and no rank as the dash', async () => {
  renderPage(() => page([CLAUDE, PATRIK, FRESH]), '/management/jatekosok', SHOP_WITH_CASTER)

  await screen.findByRole('link', { name: 'PatrikT' })
  const image = await within(rowOf('PatrikT')).findByRole('img', { name: 'Caster' })
  expect(image.getAttribute('src')).toBe('/rank_icons/caster.png')
  expect(within(rowOf('ClaudeTeszt')).getByText('Játékos')).toBeTruthy()
  expect(within(rowOf('ClaudeTeszt')).queryByRole('img')).toBeNull()
  expect(within(rowOf('Fresh')).queryByRole('img')).toBeNull()
})

it('the phone card shows a rank as its prefix image, none for the default group', async () => {
  const restore = matchOnly(TABLET)
  try {
    renderPage(() => page([CLAUDE, PATRIK]), '/management/jatekosok', SHOP_WITH_CASTER)
    await screen.findByRole('link', { name: 'PatrikT' })

    const patrik = screen.getByRole('link', { name: 'PatrikT' }).closest('li')!
    expect(await within(patrik).findByRole('img', { name: 'Caster' })).toBeTruthy()
    const claude = screen.getByRole('link', { name: 'ClaudeTeszt' }).closest('li')!
    expect(within(claude).queryByRole('img')).toBeNull()
    expect(within(claude).queryByText('Játékos')).toBeNull()
  } finally {
    restore()
  }
})

it('the phone card shows the name, rank, masked e-mail and last login', async () => {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({
    matches: query === '(max-width: 767px)',
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  try {
    renderPage(() => page([CLAUDE, PATRIK]))
    await screen.findByRole('link', { name: 'PatrikT' })

    const patrik = screen.getByRole('link', { name: 'PatrikT' }).closest('li')!
    expect(within(patrik).getByText('Caster')).toBeTruthy()
    expect(within(patrik).getByText('Zárolva')).toBeTruthy()
    expect(within(patrik).getByText('Online')).toBeTruthy()
    expect(within(patrik).getByText('pa•••••@example.com')).toBeTruthy()
    expect(within(patrik).getByText('Utolsó belépés: 2026. nov. 26. 10:31')).toBeTruthy()
    expect(within(patrik).queryByText('Be')).toBeNull()

    // The default rank is not shown on the card; no login reads "Még nem lépett be".
    const claude = screen.getByRole('link', { name: 'ClaudeTeszt' }).closest('li')!
    expect(within(claude).queryByText('Játékos')).toBeNull()
    expect(within(claude).getByText('Még nem lépett be')).toBeTruthy()
    // Offline is the card's quiet default: only an online player gets the dot.
    expect(within(claude).queryByText('Offline')).toBeNull()

    // The three "mind" options read short below md.
    expect(Array.from(select('Rang').options)[0].textContent).toBe('Rang')
    expect(Array.from(select('2FA').options)[0].textContent).toBe('2FA')
    expect(Array.from(select('Állapot').options)[0].textContent).toBe('Állapot')
  } finally {
    window.matchMedia = original
  }
})

it('shows the failure', async () => {
  renderPage(() => ({ status: 429, data: { message: 'Túl sok kérés, várj egy kicsit.', code: 'too_many_requests' } }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('Nem sikerült betölteni a játékosokat.')
  expect(alert.textContent).not.toContain('később')
  expect(screen.getByRole('button', { name: 'Újrapróbálás' })).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
})

it('Újrapróbálás asks again: disabled while the retry runs, the list once it answers', async () => {
  let answer: (reply: Reply) => void = () => {}
  let calls = 0
  renderPage(() => {
    calls += 1
    if (calls === 1) return { status: 500, data: { message: 'Váratlan hiba történt, próbáld újra később.' } }
    return new Promise<Reply>((resolve) => (answer = resolve))
  })

  const retry = await screen.findByRole('button', { name: 'Újrapróbálás' })
  fireEvent.click(retry)
  await waitFor(() => expect(requests.length).toBe(2))
  expect(screen.getByRole('button', { name: 'Újrapróbálás' }).getAttribute('aria-disabled')).toBe('true')

  answer(page([CLAUDE]))
  expect(await screen.findByRole('link', { name: 'ClaudeTeszt' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('shows skeleton rows while the first answer is on its way', async () => {
  renderPage(() => new Promise<Reply>(() => {}))

  await waitFor(() => expect(requests.length).toBe(1))
  expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(3)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText('Még nincs játékos')).toBeNull()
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
