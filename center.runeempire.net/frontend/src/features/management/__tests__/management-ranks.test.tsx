/**
 * The Gazdaság page's rank list (artboards Rangok, RangokSzezon, MobilRangok): the shop's ranks as a table in the API's
 * order, each row with the rank, its group, weight, every price option (one line each, every discounted one with its
 * own real discount), when it sells, how many hold it and a link to its own page, plus the empty and failed states.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { ManagementRanksPage } from '@/features/management/ManagementRanksPage'
import { http } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'
import { matchOnly, TABLET } from '@/test/media'

const originalAdapter = http.defaults.adapter
let originalMatchMedia: typeof window.matchMedia
beforeAll(() => {
  stubBrowserApis()
  originalMatchMedia = window.matchMedia
})
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
  window.matchMedia = originalMatchMedia
})

/** jsdom applies no media rule: a phone is a matchMedia that answers "matches" (useIsMobile's query). */
function stubPhone() {
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const prices = (p30: number, p90: number) => [
  { days: 30, runes: p30 },
  { days: 90, runes: p90 },
]

function wire(group: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    group,
    name,
    details: '',
    gif_url: null,
    prefix_url: null,
    prices: prices(1000, 2600),
    season_ends_at: null,
    color: '#5FBF7A',
    weight: 10,
    season_ends_on: null,
    own_color: '#5FBF7A',
    luckperms_color: null,
    holders: 31,
    ...extra,
  }
}

function renderPage(list: Handler) {
  installFakeBackend({ 'GET /management/ranks': list })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/management/gazdasag']}>
        <Routes>
          <Route path="management/gazdasag" element={<ManagementRanksPage />} />
          <Route path="*" element={<h1>Oldal</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}

const ok = (...ranks: unknown[]) => () => ({ status: 200, data: { data: ranks } })

/** The body rows of the table (the header row is left out). */
async function bodyRows() {
  await screen.findByRole('table')
  await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(1))
  return screen.getAllByRole('row').slice(1)
}

const cellsOf = (row: HTMLElement) => within(row).getAllByRole('cell')

/** The price lines of a row or a card, as read ("N nap · X rúna", the last one with its tag). */
const priceLines = (element: HTMLElement) =>
  within(within(element).getByRole('list', { name: 'Árak' }))
    .getAllByRole('listitem')
    .map((line) => line.textContent)

/** 7 / 30 / 365 days: the 365-day option is 42% cheaper a day than the 7-day one, the 30-day one 22%. */
const threePrices = [
  { days: 7, runes: 300 },
  { days: 30, runes: 1000 },
  { days: 365, runes: 9000 },
]
const threeLines = [
  `7 nap · ${countFormat.format(300)} rúna`,
  `30 nap · ${countFormat.format(1000)} rúna−22%`,
  `365 nap · ${countFormat.format(9000)} rúna−42%`,
]

it('lists every rank in the given order with group, weight, prices and holders', async () => {
  renderPage(
    ok(
      wire('zed', 'Zed', { weight: 12, holders: 5 }),
      wire('alpha', 'Alpha', { weight: 10, holders: 1284 }),
      wire('mid', 'Mid', { weight: 11, holders: 0, prices: prices(10000, 26000) }),
    ),
  )

  const rows = await bodyRows()
  // The group sits in mono beside the rank (the canvas has no LuckPerms column of its own).
  expect(rows.map((row) => within(row).getByText(/^(zed|alpha|mid)$/).textContent)).toEqual(['zed', 'alpha', 'mid'])
  expect(rows.map((row) => within(row).getByText(/^(Zed|Alpha|Mid)$/).textContent)).toEqual(['Zed', 'Alpha', 'Mid'])
  const zed = cellsOf(rows[0])
  expect(zed[1].textContent).toBe('12')
  expect(priceLines(zed[2])).toEqual(['30 nap · 1000 rúna', '90 nap · 2600 rúna−13%'])
  expect(zed[4].textContent).toBe('5')
  expect(cellsOf(rows[1])[4].textContent).toBe('1284')
  expect(priceLines(cellsOf(rows[2])[2])[0]).toBe(`30 nap · ${countFormat.format(10000)} rúna`)
  expect(cellsOf(rows[2])[4].textContent).toBe('0')
  // One "Árak" column for any number of options; the last header is the pencil's (sr-only).
  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    'Rang',
    'Súly',
    'Árak',
    'Kapható',
    'Aktív játékos',
    'Szerkesztés',
  ])
})

it('shows the prefix image when a rank has one and a plate with its name otherwise', async () => {
  renderPage(ok(wire('a', 'Alpha', { prefix_url: '/rank_icons/a.png' }), wire('b', 'Beta')))

  const [first, second] = await bodyRows()
  const image = within(first).getByRole('img', { name: 'Alpha' })
  expect(image.getAttribute('src')).toBe('/rank_icons/a.png')
  expect(image.className).toContain('pixelated')
  expect(within(second).queryByRole('img')).toBeNull()
  expect(within(second).getByText('Beta').className).toContain('uppercase')
})

it('shows the real discount on a discounted price and none without one', async () => {
  renderPage(ok(wire('a', 'A', { prices: prices(1000, 2600) }), wire('b', 'B', { prices: prices(1000, 3000) })))

  const [first, second] = await bodyRows()
  expect(priceLines(cellsOf(first)[2])).toEqual(['30 nap · 1000 rúna', '90 nap · 2600 rúna−13%'])
  expect(priceLines(cellsOf(second)[2])).toEqual(['30 nap · 1000 rúna', '90 nap · 3000 rúna'])
  // The real minus sign (U+2212), as the green tag.
  const badge = within(first).getByText('−13%')
  expect(badge.textContent?.charCodeAt(0)).toBe(0x2212)
  expect(badge.className).toContain('text-ok')
})

it('lists every option of a rank, one line each, each discounted one with its own discount tag', async () => {
  renderPage(ok(wire('a', 'A', { prices: threePrices })))

  const [row] = await bodyRows()
  expect(priceLines(cellsOf(row)[2])).toEqual(threeLines)
  expect(within(row).getByText('−42%').className).toContain('text-ok')
  // Both longer options carry their own tag (the middle one's 22% too), the 7-day line none.
  expect(within(row).getByText('−22%').className).toContain('text-ok')
  // The number bold in the foreground colour, as before.
  expect(within(row).getByText(countFormat.format(9000)).tagName).toBe('B')
})

it('a rank sold for one duration only shows one line and no tag', async () => {
  renderPage(ok(wire('a', 'A', { prices: [{ days: 30, runes: 1000 }] })))

  const [row] = await bodyRows()
  expect(priceLines(cellsOf(row)[2])).toEqual(['30 nap · 1000 rúna'])
  expect(within(row).queryByText(/%$/)).toBeNull()
})

it('a year-round rank says Egész évben, a seasonal one its last day, an ended one Lejárt', async () => {
  renderPage(
    ok(
      wire('year', 'Year'),
      wire('season', 'Season', { season_ends_at: '2037-12-26T23:00:00Z', season_ends_on: '2037-12-26' }),
      wire('ended', 'Ended', { season_ends_at: '2020-01-01T23:00:00Z', season_ends_on: '2020-01-01' }),
    ),
  )

  const rows = await bodyRows()
  // The canvas's format ("2037. dec. 26-ig"), not the shop's "2037.12.26-ig".
  expect(rows.map((row) => cellsOf(row)[3].textContent)).toEqual(['Egész évben', '2037. dec. 26-ig', 'Lejárt'])
})

it('a seasonal rank shows its last day as a gold tag, an ended one Lejárt in danger', async () => {
  renderPage(
    ok(
      wire('season', 'Season', { season_ends_at: '2037-12-30T23:00:00Z', season_ends_on: '2037-12-30' }),
      wire('ended', 'Ended', { season_ends_at: '2020-01-01T23:00:00Z', season_ends_on: '2020-01-01' }),
      wire('year', 'Year'),
    ),
  )

  const [season, ended, year] = await bodyRows()
  const tag = within(season).getByText('2037. dec. 30-ig')
  expect(tag.className).toContain('text-primary')
  expect(tag.className).toContain('border-primary/30')
  expect(within(ended).getByText('Lejárt').className).toContain('text-danger')
  expect(within(year).getByText('Egész évben').className).not.toContain('text-primary')
})

it('writes a price as a bold number in the foreground colour and the active players by their count', async () => {
  renderPage(ok(wire('a', 'A', { holders: 0 }), wire('b', 'B', { holders: 4 })))

  const [zero, some] = await bodyRows()
  const number = within(cellsOf(zero)[2]).getByText('1000')
  expect(number.tagName).toBe('B')
  expect(number.className).toContain('text-foreground')
  expect(number.parentElement?.className).toContain('text-muted-foreground')
  expect(within(zero).getByText('0').className).toContain('text-muted-foreground')
  const four = within(some).getByText('4')
  expect(four.className).toContain('text-foreground')
  expect(four.className).toContain('font-bold')
})

it('the footer counts the ranks', async () => {
  renderPage(ok(wire('a', 'A'), wire('b', 'B'), wire('c', 'C')))

  await bodyRows()
  expect(screen.getByText('3 rang a boltban')).toBeTruthy()
})

it('renders one tree: the table on desktop with one pencil link per rank', async () => {
  renderPage(ok(wire('a', 'Alpha'), wire('b', 'Beta')))

  const rows = await bodyRows()
  expect(screen.getAllByRole('table')).toHaveLength(1)
  expect(screen.getAllByRole('link', { name: /^Szerkesztés:/ })).toHaveLength(2)
  for (const [index, name] of ['Alpha', 'Beta'].entries()) {
    expect(within(rows[index]).getAllByRole('link')).toHaveLength(1)
    expect(within(rows[index]).getByRole('link', { name: `Szerkesztés: ${name}` })).toBeTruthy()
  }
})

it('renders one tree: one card per rank on a phone, no table, one pencil link each', async () => {
  stubPhone()
  renderPage(
    ok(
      wire('caster', 'Caster', { weight: 10, holders: 0 }),
      wire('season', 'Season', { season_ends_at: '2037-12-30T23:00:00Z', season_ends_on: '2037-12-30' }),
    ),
  )

  const caster = (await screen.findByRole('link', { name: 'Szerkesztés: Caster' })).closest('div.relative') as HTMLElement
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getAllByRole('link', { name: /^Szerkesztés:/ })).toHaveLength(2)
  expect(within(caster).getAllByRole('link')).toHaveLength(1)
  expect(within(caster).getByText('caster')).toBeTruthy()
  // The same price lines as the table's, one per option; the sale line has its own dots.
  expect(priceLines(caster)).toEqual(['30 nap · 1000 rúna', '90 nap · 2600 rúna−13%'])
  expect(caster.textContent).toContain('Egész évben · 0 aktív játékos · súly 10')
  expect(screen.getByText('2037. dec. 30-ig').className).toContain('text-primary')
  expect(screen.getByText('2 rang a boltban')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Új rang' }).className).toContain('max-md:w-full')
})

it('a tablet (below lg) gets the cards too, no table', async () => {
  matchOnly(TABLET)
  renderPage(ok(wire('a', 'Alpha'), wire('b', 'Beta')))

  await screen.findByRole('link', { name: 'Szerkesztés: Alpha' })
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getAllByRole('link', { name: /^Szerkesztés:/ })).toHaveLength(2)
})

it('a phone card lists every option of a rank, each discounted one with its own discount tag', async () => {
  stubPhone()
  renderPage(ok(wire('a', 'Alpha', { prices: threePrices })))

  const card = (await screen.findByRole('link', { name: 'Szerkesztés: Alpha' })).closest('div.relative') as HTMLElement
  expect(priceLines(card)).toEqual(threeLines)
  expect(within(card).getByText('−42%').className).toContain('text-ok')
  expect(within(card).getByText('−22%').className).toContain('text-ok')
})

it('links each row to its encoded page', async () => {
  renderPage(ok(wire('vip+.x', 'Vip')))

  const [row] = await bodyRows()
  expect(within(row).getByRole('link', { name: 'Szerkesztés: Vip' }).getAttribute('href')).toBe('/management/gazdasag/rangok/vip%2B.x')
})

it('Új rang leads to the create page', async () => {
  renderPage(ok())

  expect((await screen.findByRole('link', { name: 'Új rang' })).getAttribute('href')).toBe('/management/gazdasag/uj-rang')
  expect(screen.getByRole('heading', { level: 1, name: 'Gazdaság' })).toBeTruthy()
  expect(document.title).toBe('Gazdaság | Management | RuneEmpire')
  expect(screen.getByRole('heading', { name: 'Rangok' })).toBeTruthy()
})

it('a rank without a weight or holders shows the dash', async () => {
  renderPage(ok(wire('a', 'A', { weight: null, holders: null })))

  const [row] = await bodyRows()
  const cells = cellsOf(row)
  expect(cells[1].textContent).toContain('—')
  expect(cells[1].textContent).toContain('(nincs)')
  expect(cells[4].textContent).toContain('—')
  expect(cells[4].textContent).toContain('(most nem érhető el)')
})

it('explains the Súly in the card footer, beside the count', async () => {
  renderPage(ok(wire('a', 'A')))

  const note = await screen.findByText('Súly: a LuckPerms-csoport súlya. A játék a nagyobb súlyú rangot mutatja.')
  expect(note.parentElement?.textContent).toContain('1 rang a boltban')
  // Too long for one line on a phone, the note drops under the count instead of squeezing it to "1 rang a / boltban"
  // (browser pass, Task 13; jsdom has no layout, so the classes are the only unit check).
  expect(note.parentElement?.className).toContain('flex-wrap')
  expect(note.className).toContain('max-sm:text-left')
})

it('says Még nincs rang', async () => {
  renderPage(ok())

  expect(await screen.findByText('Még nincs rang')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('names what failed when the list fails, not the backend message', async () => {
  renderPage(() => ({ status: 429, data: { message: 'Hiba a rangoknál.', code: 'too_many_requests' } }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('Nem sikerült betölteni a rangokat.')
  expect(alert.textContent).not.toContain('később')
  expect(screen.getByRole('button', { name: 'Újrapróbálás' })).toBeTruthy()
})

it("keeps the failure's text while it is asked again", async () => {
  let calls = 0
  const client = renderPage(() => {
    calls += 1
    if (calls === 1) return { status: 429, data: { message: 'Túl sok kérés, várj egy kicsit.', code: 'too_many_requests' } }
    return new Promise<Reply>(() => {})
  })

  expect((await screen.findByRole('alert')).textContent).toBe('Nem sikerült betölteni a rangokat.')

  await act(async () => {
    void client.refetchQueries({ queryKey: ['management', 'ranks'] })
  })

  expect(calls).toBe(2)
  expect(screen.getByRole('alert').textContent).toBe('Nem sikerült betölteni a rangokat.')
})
