/**
 * The Management Áttekintés (owner, 2026-12-01, artboard Main): the 2FA warning strip, the three numbers, the newest
 * staff actions and the bars of the shop's ranks, all from the one GET /management/overview.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { ManagementOverviewPage } from '@/features/management/ManagementOverviewPage'
import type { ManagementOverview } from '@/features/management/overviewApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const OVERVIEW: ManagementOverview = {
  players: { total: 1284, new_last_7_days: 12 },
  online: 37,
  ranks: {
    in_shop: 5,
    holders_total: 86,
    items: [
      { group: 'caster', name: 'Caster', color: '#A13FD6', holders: 31 },
      { group: 'archmage', name: 'Archmage', color: null, holders: 22 },
      { group: 'sage', name: 'Sage', color: '#3FAE78', holders: 11 },
    ],
  },
  managers_without_two_factor: [],
  recent_actions: [
    {
      id: 2,
      action: 'email_changed',
      manager: { name: 'PatrikT', email: 'boss@example.com' },
      target: { name: 'PatrikT2', type: 'player' },
      old_value: 'a@example.com',
      new_value: 'b@example.com',
      created_at: '2026-11-26T09:48:00Z',
    },
    {
      id: 1,
      action: 'rank_gif_changed',
      manager: { name: 'Vegito', email: 'vegito@example.com' },
      target: { name: 'caster', type: 'rank' },
      old_value: null,
      new_value: null,
      created_at: '2026-11-25T17:02:00Z',
    },
  ],
}

const answer = (overrides: Partial<ManagementOverview> = {}): Reply => ({
  status: 200,
  data: { data: { ...OVERVIEW, ...overrides } },
})

function renderOverview(handler: Handler, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  installFakeBackend({ 'GET /management/overview': handler })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ManagementOverviewPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}

it('shows the three numbers', async () => {
  renderOverview(() => answer())

  expect(await screen.findByText('1284')).toBeTruthy()
  expect(screen.getByText('Regisztrált játékos')).toBeTruthy()
  expect(screen.getByText('+12 az elmúlt 7 napban')).toBeTruthy()
  expect(screen.getByText('Most online')).toBeTruthy()
  expect(screen.getByText('37')).toBeTruthy()
  expect(screen.getByText('Aktív rang')).toBeTruthy()
  expect(screen.getByText('86')).toBeTruthy()
  expect(screen.getByText('5 rang a boltban')).toBeTruthy()
  expect(screen.queryByText(/Mai csúcs/)).toBeNull()
  expect(screen.getByRole('heading', { level: 1, name: 'Áttekintés' }).className).toContain('sr-only')
})

it('names the managers without 2FA and links their pages', async () => {
  renderOverview(() => answer({ managers_without_two_factor: ['ClaudeTeszt', 'Vegito'] }))

  expect(await screen.findByText(/2 management fiókon nincs bekapcsolva a 2FA/)).toBeTruthy()
  expect(screen.getByRole('link', { name: 'ClaudeTeszt' }).getAttribute('href')).toBe('/management/jatekosok/ClaudeTeszt')
  expect(screen.getByRole('link', { name: 'Vegito' }).getAttribute('href')).toBe('/management/jatekosok/Vegito')
})

it('shows no warning when every manager has 2FA', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  expect(screen.queryByText(/nincs bekapcsolva a 2FA/)).toBeNull()
})

it('lists the newest actions as sentences with a link to the log', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  const list = screen.getByRole('heading', { name: 'Friss staff műveletek' }).closest('section')!
  expect(within(list).getByText(/PatrikT átírta PatrikT2 e-mail címét: a@example\.com → b@example\.com/)).toBeTruthy()
  expect(within(list).getByText(/Vegito lecserélte a\(z\) caster rang GIF-jét/)).toBeTruthy()
  // Budapest time: 09:48 UTC in November is 10:48.
  expect(within(list).getByText(/10:48/)).toBeTruthy()
  expect(within(list).getByRole('link', { name: 'Teljes napló' }).getAttribute('href')).toBe('/management/naplo')
})

it('says so when there is no action yet and no rank in the shop', async () => {
  renderOverview(() => answer({ recent_actions: [], ranks: { in_shop: 0, holders_total: 0, items: [] } }))

  expect(await screen.findByText('Még nincs bejegyzés.')).toBeTruthy()
  expect(screen.getByText('Most nincs rang a boltban.')).toBeTruthy()
})

it('draws one bar per shop rank in the given order', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  const bars = screen.getAllByRole('img').filter((element) => /játékos$/.test(element.getAttribute('aria-label') ?? ''))
  expect(bars.map((bar) => bar.getAttribute('aria-label'))).toEqual(['Caster: 31 játékos', 'Archmage: 22 játékos', 'Sage: 11 játékos'])
  // The widest bar is the largest count, the others are relative to it.
  const widths = bars.map((bar) => (bar.firstElementChild as HTMLElement).style.width)
  expect(widths[0]).toBe('100%')
  expect(parseFloat(widths[1])).toBeCloseTo(71, 0)
  expect(parseFloat(widths[2])).toBeCloseTo(35.5, 0)
})

it('shows a dash where LuckPerms gave nothing', async () => {
  renderOverview(() =>
    answer({
      ranks: {
        in_shop: 1,
        holders_total: null,
        items: [{ group: 'caster', name: 'Caster', color: null, holders: null }],
      },
    }),
  )

  expect(await screen.findByText('1284')).toBeTruthy()
  // The number card and the bar's count both say it, in their own places.
  expect(screen.getAllByText('(most nem érhető el)', { exact: false }).length).toBe(2)
  expect(screen.getByRole('img', { name: 'Caster: nincs adat' })).toBeTruthy()
})

it('shows the failure', async () => {
  renderOverview(() => ({ status: 500, data: { message: 'Server Error' } }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent?.length).toBeGreaterThan(0)
  expect(screen.queryByText('Regisztrált játékos')).toBeNull()
})

it("keeps the failure's own text while it is asked again", async () => {
  let calls = 0
  const client = renderOverview(() => {
    calls += 1
    if (calls === 1) return { status: 429, data: { message: 'Túl sok kérés, várj egy kicsit.', code: 'too_many_requests' } }
    return new Promise<Reply>(() => {})
  })

  expect((await screen.findByRole('alert')).textContent).toBe('Túl sok kérés, várj egy kicsit.')

  await act(async () => {
    void client.refetchQueries({ queryKey: ['management', 'overview'] })
  })

  expect(calls).toBe(2)
  expect(screen.getByRole('alert').textContent).toBe('Túl sok kérés, várj egy kicsit.')
})

it('shows skeletons while loading', async () => {
  renderOverview(() => new Promise<Reply>(() => {}))

  expect(await screen.findByText('Betöltés…')).toBeTruthy()
  expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(3)
  expect(screen.queryByRole('alert')).toBeNull()
  // The cards keep their places while loading.
  expect(screen.getByRole('heading', { name: 'Friss staff műveletek' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Aktív rangok' })).toBeTruthy()
})
