/**
 * The Management Áttekintés (artboards Main, MainAdatokkal, MobilMain): two stat tiles, the newest staff actions as
 * Task 20's ActionRow and ONE tall "Aktív rang" card, all from the one GET /management/overview.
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
      { group: 'sage', name: 'Sage', color: '#3FAE78', holders: 0 },
    ],
  },
  recent_actions: [
    {
      id: 3,
      action: 'email_changed',
      manager: { name: 'PatrikT', email: 'boss@example.com' },
      target: { name: 'PatrikT2', type: 'player' },
      old_value: 'a@example.com',
      new_value: 'b@example.com',
      // Today (answer's Date header 2026-12-03 12:00 Budapest): 11:56Z is 12:56 Budapest.
      created_at: '2026-12-03T11:56:00Z',
    },
    {
      id: 2,
      action: 'rank_gif_changed',
      manager: { name: 'Vegito', email: 'vegito@example.com' },
      target: { name: 'caster', type: 'rank' },
      old_value: null,
      new_value: null,
      created_at: '2026-11-25T17:02:00Z',
    },
    {
      id: 1,
      action: 'rank_updated',
      manager: { name: 'Vegito', email: 'vegito@example.com' },
      target: { name: 'sage', type: 'rank' },
      old_value: 'Név: Sage',
      new_value: null,
      created_at: '2026-11-24T08:00:00Z',
    },
  ],
  countries: {
    known: [
      { code: 'HU', count: 40 },
      { code: 'RO', count: 7 },
    ],
    unknown: 1237,
    last_30_days: { registrations: 9, top: 'HU' },
  },
}

const SHOP_RANKS = [
  ['caster', 'Caster'],
  ['archmage', 'Archmage'],
  ['sage', 'Sage'],
].map(([group, name]) => ({
  group,
  name,
  details: '',
  gif_url: null,
  prefix_url: `/rank_icons/${group}.png`,
  prices: [],
  season_ends_at: null,
  color: null,
}))

const answer = (overrides: Partial<ManagementOverview> = {}): Reply => ({
  status: 200,
  data: { data: { ...OVERVIEW, ...overrides } },
  headers: { date: 'Thu, 03 Dec 2026 11:00:00 GMT' },
})

function renderOverview(handler: Handler, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  installFakeBackend({
    'GET /management/overview': handler,
    'GET /ranks': () => ({ status: 200, data: { data: SHOP_RANKS } }),
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ManagementOverviewPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}

const rankCard = () => screen.getByText('Aktív rang').closest('section')!
const actionsCard = () => screen.getByRole('heading', { name: 'Friss staff műveletek' }).closest('section')!

it('shows the three numbers', async () => {
  renderOverview(() => answer())

  expect(await screen.findByText('1284')).toBeTruthy()
  expect(screen.getByText('Regisztrált játékos')).toBeTruthy()
  expect(screen.getByText('+12 az elmúlt 7 napban')).toBeTruthy()
  expect(screen.getByText('Most online')).toBeTruthy()
  expect(screen.getByText('37')).toBeTruthy()
  expect(screen.getByText('Aktív rang')).toBeTruthy()
  expect(within(rankCard()).getByText('86')).toBeTruthy()
  expect(screen.getByText('5 rang a boltban')).toBeTruthy()
  expect(screen.queryByText(/Mai csúcs/)).toBeNull()
  // The page's own visible header (owner 2026-12-04, the "vékony fejléc").
  expect(screen.getByRole('heading', { level: 1, name: 'Áttekintés' }).className).not.toContain('sr-only')
})

it('+N is green only above zero', async () => {
  renderOverview(() => answer())
  expect((await screen.findByText('+12 az elmúlt 7 napban')).className).toContain('text-ok')
  cleanup()

  renderOverview(() => answer({ players: { total: 1284, new_last_7_days: 0 } }))
  const zero = await screen.findByText('+0 az elmúlt 7 napban')
  expect(zero.className).not.toContain('text-ok')
})

it('there is no 2FA warning, even when the answer still carries the old field', async () => {
  renderOverview(() => ({
    status: 200,
    data: { data: { ...OVERVIEW, managers_without_two_factor: ['ClaudeTeszt'] } },
    headers: { date: 'Thu, 03 Dec 2026 11:00:00 GMT' },
  }))

  await screen.findByText('1284')
  expect(screen.queryByText(/nincs bekapcsolva a 2FA/)).toBeNull()
  expect(screen.queryByRole('link', { name: 'ClaudeTeszt' })).toBeNull()
})

it('a row shows the manager, the kind, the target and the values', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  const card = actionsCard()
  const rows = within(card).getAllByRole('listitem')
  expect(rows).toHaveLength(3)

  // A player row: the manager, the kind tag, the player's name linking to their page, both values.
  const player = within(rows[0])
  expect(player.getByText('PatrikT')).toBeTruthy()
  expect(player.getByText('E-mail csere').className).toContain('text-primary')
  expect(player.getByRole('link', { name: 'PatrikT2' }).getAttribute('href')).toBe('/management/jatekosok/PatrikT2')
  expect(rows[0].textContent).toContain('a@example.com → b@example.com')

  // A rank row: the rank's image, named "Caster", inside the link to the rank's page; no values line.
  const rank = within(rows[1])
  const image = await rank.findByRole('img', { name: 'Caster' })
  expect(rank.getByRole('link', { name: 'Caster' }).getAttribute('href')).toBe('/management/gazdasag/rangok/caster')
  expect(image.getAttribute('src')).toBe('/rank_icons/caster.png')
  expect(rows[1].querySelector('[data-slot="action-values"]')).toBeNull()

  // One value is shown plainly.
  expect(rows[2].textContent).toContain('Név: Sage')
  expect(within(card).getByRole('link', { name: 'Teljes napló' }).getAttribute('href')).toBe('/management/naplo')
})

it("a rune change's row shows its tag and value", async () => {
  renderOverview(() =>
    answer({
      recent_actions: [
        {
          id: 4,
          action: 'runes_changed',
          manager: { name: 'PatrikT', email: 'boss@example.com' },
          target: { name: 'Steve', type: 'player' },
          old_value: null,
          new_value: '+500 · Event nyeremény',
          created_at: '2026-12-03T10:00:00Z',
        },
      ],
    }),
  )

  await screen.findByText('1284')
  const row = within(within(actionsCard()).getByRole('listitem'))
  expect(row.getByText('Rúna').className).toContain('text-primary')
  expect(row.getByRole('link', { name: 'Steve' }).getAttribute('href')).toBe('/management/jatekosok/Steve')
  expect(row.getByText('+500 · Event nyeremény')).toBeTruthy()
})

it("today's action says Ma", async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  const rows = within(actionsCard()).getAllByRole('listitem')
  expect(within(rows[0]).getByText('Ma 12:56')).toBeTruthy()
  // An earlier day names its date, not Ma.
  expect(within(rows[1]).getByText(/nov\. 25\./)).toBeTruthy()
})

it('lists one row per shop rank in the given order with its holders', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  // The shop's list gives each row its image (named by the rank); until then the row says the group.
  const images = await within(rankCard()).findAllByRole('img')
  expect(images.map((image) => image.getAttribute('alt'))).toEqual(['Caster', 'Archmage', 'Sage'])
  const rows = within(rankCard()).getAllByRole('listitem')
  expect(rows.map((row) => row.textContent)).toEqual(['31', '22', '0'])
  // No bars any more.
  expect(within(rankCard()).queryByRole('img', { name: /játékos$/ })).toBeNull()
  // A zero count is muted, a count above zero is bold in the foreground colour.
  const [caster, , sage] = rows.map((row) => row.lastElementChild as HTMLElement)
  expect(caster.className).toContain('text-foreground')
  expect(caster.className).toContain('font-bold')
  expect(sage.className).toContain('text-muted-foreground')
  expect(sage.className).not.toContain('text-foreground')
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
  // The tile's count and the rank row's count both say it, in their own places.
  expect(screen.getAllByText('(most nem érhető el)', { exact: false }).length).toBe(2)
  expect(within(within(rankCard()).getByRole('listitem')).getByText('(most nem érhető el)', { exact: false })).toBeTruthy()
})

it('says so when there is no action yet and no rank in the shop', async () => {
  renderOverview(() => answer({ recent_actions: [], ranks: { in_shop: 0, holders_total: 0, items: [] } }))

  // Both are EmptyStates (icon tile + title, no full stop), not plain lines.
  const actionsTitle = await within(actionsCard()).findByText('Még nincs bejegyzés')
  expect(actionsTitle.className).toContain('font-bold')
  expect(actionsTitle.previousElementSibling?.querySelector('svg')).toBeTruthy()
  const ranksTitle = within(rankCard()).getByText('Most nincs rang a boltban')
  expect(ranksTitle.className).toContain('font-bold')
  expect(ranksTitle.previousElementSibling?.querySelector('svg')).toBeTruthy()
  expect(screen.queryByText('Még nincs bejegyzés.')).toBeNull()
  expect(screen.queryByText('Most nincs rang a boltban.')).toBeNull()
})

it('the stat tiles are links to the players page, Most online with the online filter', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  const total = screen.getByRole('link', { name: /Regisztrált játékos/ })
  expect(total.getAttribute('href')).toBe('/management/jatekosok')
  expect(total.textContent).toContain('1284')
  const online = screen.getByRole('link', { name: /Most online/ })
  expect(online.getAttribute('href')).toBe('/management/jatekosok?allapot=online')
  expect(online.textContent).toContain('37')
})

it('each Aktív rang row is a link to its rank page, named by the rank', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  await within(rankCard()).findAllByRole('img')
  const caster = within(rankCard()).getByRole('link', { name: 'Caster' })
  expect(caster.getAttribute('href')).toBe('/management/gazdasag/rangok/caster')
  expect(within(rankCard()).getByRole('link', { name: 'Sage' }).getAttribute('href')).toBe('/management/gazdasag/rangok/sage')
  expect(within(rankCard()).getAllByRole('link')).toHaveLength(3)
})

it('puts the Aktív rang card before Friss staff műveletek in the DOM, so the phone order and the focus order agree', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  expect(rankCard().compareDocumentPosition(actionsCard()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

it('the overview shows the countries card after the other cards', async () => {
  renderOverview(() => answer())

  await screen.findByText('1284')
  const countries = screen.getByRole('heading', { name: 'Játékosok országonként' }).closest('section')!
  expect(within(countries).getByText('47 fiók ismert országgal')).toBeTruthy()
  expect(within(countries).getByText('Ismeretlen: 1237 fiók')).toBeTruthy()
  for (const card of [rankCard(), actionsCard()]) {
    expect(card.compareDocumentPosition(countries) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  }
  // The desktop map arrives from its own chunk.
  expect(await within(countries).findByRole('img', { name: /a legtöbb: Magyarország, 40 fiók/ })).toBeTruthy()
})

it('shows the failure', async () => {
  renderOverview(() => ({ status: 500, data: { message: 'Server Error' } }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('Nem sikerült betölteni az áttekintést.')
  expect(alert.textContent).not.toContain('később')
  expect(screen.getByRole('button', { name: 'Újrapróbálás' })).toBeTruthy()
  expect(screen.queryByText('Regisztrált játékos')).toBeNull()
})

it("keeps the page's sentence while it is asked again", async () => {
  let calls = 0
  const client = renderOverview(() => {
    calls += 1
    if (calls === 1) return { status: 429, data: { message: 'Túl sok kérés, várj egy kicsit.', code: 'too_many_requests' } }
    return new Promise<Reply>(() => {})
  })

  expect((await screen.findByRole('alert')).textContent).toBe('Nem sikerült betölteni az áttekintést.')

  await act(async () => {
    void client.refetchQueries({ queryKey: ['management', 'overview'] })
  })

  expect(calls).toBe(2)
  expect(screen.getByRole('alert').textContent).toBe('Nem sikerült betölteni az áttekintést.')
})

it('shows skeletons while loading', async () => {
  renderOverview(() => new Promise<Reply>(() => {}))

  expect(await screen.findByText('Betöltés…')).toBeTruthy()
  expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(3)
  expect(screen.queryByRole('alert')).toBeNull()
  // The cards keep their places while loading.
  expect(screen.getByRole('heading', { name: 'Friss staff műveletek' })).toBeTruthy()
  expect(screen.getByText('Aktív rang')).toBeTruthy()
})
