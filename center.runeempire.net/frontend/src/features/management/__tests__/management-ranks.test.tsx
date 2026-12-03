/**
 * The Rangok tool's list page (artboard Ranks, Task 13): the shop's ranks as a table in the API's order, each row with
 * the rank, its group, weight, both prices (the 90-day one with its real discount), when it sells, how many hold it and
 * a link to its own page, plus the empty and failed states.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { ManagementRanksPage } from '@/features/management/ManagementRanksPage'
import { http } from '@/lib/api'
import { countFormat } from '@/lib/budapest'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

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
      <MemoryRouter initialEntries={['/management/rangok']}>
        <Routes>
          <Route path="management/rangok" element={<ManagementRanksPage />} />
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

it('lists every rank in the given order with group, weight, prices and holders', async () => {
  renderPage(
    ok(
      wire('zed', 'Zed', { weight: 12, holders: 5 }),
      wire('alpha', 'Alpha', { weight: 10, holders: 1284 }),
      wire('mid', 'Mid', { weight: 11, holders: 0, prices: prices(10000, 26000) }),
    ),
  )

  const rows = await bodyRows()
  expect(rows.map((row) => cellsOf(row)[1].textContent)).toEqual(['zed', 'alpha', 'mid'])
  expect(rows.map((row) => within(row).getByText(/^(Zed|Alpha|Mid)$/).textContent)).toEqual(['Zed', 'Alpha', 'Mid'])
  const zed = cellsOf(rows[0])
  expect(zed[2].textContent).toBe('12')
  expect(zed[3].textContent).toBe('1000 rúna')
  expect(zed[4].textContent).toContain('2600 rúna')
  expect(zed[6].textContent).toBe('5 játékos')
  expect(cellsOf(rows[1])[6].textContent).toBe('1284 játékos')
  expect(cellsOf(rows[2])[3].textContent).toBe(`${countFormat.format(10000)} rúna`)
  expect(cellsOf(rows[2])[6].textContent).toBe('0 játékos')
  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    'Rang',
    'LuckPerms',
    'Súly',
    '30 nap',
    '90 nap',
    'Kapható',
    'Aktív',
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

it('shows the real discount on the 90-day price and none without one', async () => {
  renderPage(ok(wire('a', 'A', { prices: prices(1000, 2600) }), wire('b', 'B', { prices: prices(1000, 3000) })))

  const [first, second] = await bodyRows()
  expect(cellsOf(first)[4].textContent).toBe('2600 rúna−13%')
  expect(cellsOf(second)[4].textContent).toBe('3000 rúna')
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
  expect(rows.map((row) => cellsOf(row)[5].textContent)).toEqual(['Egész évben', '2037.12.26-ig', 'Lejárt'])
})

it('links each row to its encoded page', async () => {
  renderPage(ok(wire('vip+.x', 'Vip')))

  const [row] = await bodyRows()
  expect(within(row).getByRole('link', { name: /Szerkesztés/ }).getAttribute('href')).toBe('/management/rangok/vip%2B.x')
})

it('Új rang leads to the create page', async () => {
  renderPage(ok())

  expect((await screen.findByRole('link', { name: 'Új rang' })).getAttribute('href')).toBe('/management/uj-rang')
  expect(screen.getByRole('heading', { level: 1, name: 'Rangok' })).toBeTruthy()
})

it('a rank without a weight or holders shows the dash', async () => {
  renderPage(ok(wire('a', 'A', { weight: null, holders: null })))

  const [row] = await bodyRows()
  const cells = cellsOf(row)
  expect(cells[2].textContent).toContain('—')
  expect(cells[2].textContent).toContain('(nincs)')
  expect(cells[6].textContent).toContain('—')
  expect(cells[6].textContent).toContain('(most nem érhető el)')
})

it('says Még nincs rang', async () => {
  renderPage(ok())

  expect(await screen.findByText('Még nincs rang.')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it("shows the backend's message when the list fails", async () => {
  renderPage(() => ({ status: 429, data: { message: 'Hiba a rangoknál.', code: 'too_many_requests' } }))

  expect((await screen.findByRole('alert')).textContent).toBe('Hiba a rangoknál.')
})

it("keeps the failure's text while it is asked again", async () => {
  let calls = 0
  const client = renderPage(() => {
    calls += 1
    if (calls === 1) return { status: 429, data: { message: 'Túl sok kérés, várj egy kicsit.', code: 'too_many_requests' } }
    return new Promise<Reply>(() => {})
  })

  expect((await screen.findByRole('alert')).textContent).toBe('Túl sok kérés, várj egy kicsit.')

  await act(async () => {
    void client.refetchQueries({ queryKey: ['management', 'ranks'] })
  })

  expect(calls).toBe(2)
  expect(screen.getByRole('alert').textContent).toBe('Túl sok kérés, várj egy kicsit.')
})
