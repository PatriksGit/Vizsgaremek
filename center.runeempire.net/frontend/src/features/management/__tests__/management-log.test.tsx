/**
 * The Management Napló (owner, 2026-12-01, artboard Log): the rows of the staff log in one card, grouped by Budapest
 * day, with a search box and an action filter held in the address (?q=&muvelet=); 25 at a time by cursor.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { InternalAxiosRequestConfig } from 'axios'
import { Link, MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementLogPage } from '@/features/management/ManagementLogPage'
import type { ManagementAction } from '@/features/management/playersApi'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Handler } from '@/test/fakeBackend'
import { matchOnly, TABLET } from '@/test/media'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  http.defaults.adapter = originalAdapter
})

const action = (id: number, overrides: Partial<ManagementAction> = {}): ManagementAction => ({
  id,
  action: 'email_changed',
  manager: { name: 'Boss', email: 'boss@example.com' },
  target: { name: `Player${id}`, type: 'player' },
  old_value: 'old@example.com',
  new_value: 'new@example.com',
  created_at: '2026-11-26T09:00:00Z',
  ...overrides,
})

const requests: Record<string, unknown>[] = []

function renderLog(actions: Handler, path = '/management/naplo', ranks: unknown[] = []) {
  requests.length = 0
  installFakeBackend({
    'GET /management/actions': (config: InternalAxiosRequestConfig) => {
      requests.push({ ...config.params })
      return actions(config)
    },
    'GET /ranks': () => ({ status: 200, data: { data: ranks } }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <ManagementLogPage />
        <AddressProbe />
        <Link to="/management/naplo">Napló menü</Link>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function AddressProbe() {
  return <output data-testid="address">{useLocation().search}</output>
}

const address = () => screen.getByTestId('address').textContent
const box = () => screen.getByRole('searchbox', { name: 'Keresés a naplóban' }) as HTMLInputElement
const select = () => screen.getByRole('combobox', { name: 'Művelet' }) as HTMLSelectElement
const pause = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))
const answer = (...rows: ManagementAction[]) => () => ({ status: 200, data: { data: rows, meta: { next_cursor: null } } })
const NOW_HEADER = { date: 'Thu, 03 Dec 2026 12:00:00 GMT' }
const shopRank = (group: string, name: string) => ({
  group,
  name,
  details: '',
  gif_url: null,
  prefix_url: `/rank_icons/${group}.png`,
  prices: [],
  season_ends_at: null,
  color: null,
})

/** The phone tree: jsdom's matchMedia stub answers "not matching", so the phone width needs its own answer. */
function phoneWidth() {
  const original = window.matchMedia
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
  return () => {
    window.matchMedia = original
  }
}

it('groups the rows by Budapest day', async () => {
  vi.stubEnv('TZ', 'America/New_York')
  renderLog(
    answer(
      action(2, { created_at: '2026-11-26T08:00:00Z' }),
      action(1, { created_at: '2026-11-25T23:30:00Z' }),
      action(0, { created_at: '2026-11-24T10:00:00Z' }),
    ),
  )

  const headings = await screen.findAllByRole('heading', { level: 2 })
  expect(headings.map((heading) => heading.textContent)).toEqual(['2026. NOVEMBER 26.', '2026. NOVEMBER 24.'])
  expect(screen.getAllByRole('listitem')).toHaveLength(3)
  // 08:00 UTC and 23:30 UTC the day before are 09:00 and 00:30 in Budapest.
  expect(screen.getByText('09:00')).toBeTruthy()
  expect(screen.getByText('00:30')).toBeTruthy()
})

it('a row shows the time, the manager, the kind and the target', async () => {
  renderLog(answer(action(1, { action: 'two_factor_disabled', old_value: null, new_value: null })))

  const row = (await screen.findByRole('listitem')) as HTMLElement
  expect(within(row).getByText('10:00')).toBeTruthy()
  expect(within(row).getByText('Boss')).toBeTruthy()
  expect(within(row).getByText('2FA kikapcsolás')).toBeTruthy()
  expect(within(row).getByRole('link', { name: 'Player1' })).toBeTruthy()
  expect(row.querySelector('del, ins')).toBeNull()
})

it('a player target links to the player page and a rank target to the rank page', async () => {
  renderLog(
    answer(
      action(2, { action: 'rank_updated', target: { name: 'caster+', type: 'rank' }, old_value: '900', new_value: '1000' }),
      action(1),
    ),
  )

  expect(((await screen.findByRole('link', { name: 'Player1' })) as HTMLAnchorElement).getAttribute('href')).toBe(
    '/management/jatekosok/Player1',
  )
  expect((screen.getByRole('link', { name: 'caster+' }) as HTMLAnchorElement).getAttribute('href')).toBe('/management/gazdasag/rangok/caster%2B')
})

it('a deleted rank is plain text', async () => {
  renderLog(answer(action(1, { action: 'rank_deleted', target: { name: 'gone', type: 'rank' }, old_value: 'Gone', new_value: null })))

  const row = (await screen.findByRole('listitem')) as HTMLElement
  expect(within(row).getByText('gone')).toBeTruthy()
  expect(within(row).queryByRole('link', { name: 'gone' })).toBeNull()
  expect(within(row).getByText('Gone')).toBeTruthy()
})

it('old and new values show struck and highlighted, a single value plainly', async () => {
  renderLog(
    answer(
      action(2, { action: 'rank_created', target: { name: 'new', type: 'rank' }, old_value: null, new_value: 'New' }),
      action(1),
    ),
  )

  const rows = await screen.findAllByRole('listitem')
  const both = rows[1]
  expect(both.querySelector('del')?.textContent).toBe('old@example.com')
  expect(both.querySelector('ins')?.textContent).toBe('new@example.com')
  expect(both.textContent).toContain('→')

  const single = rows[0]
  expect(within(single).getByText('New')).toBeTruthy()
  expect(single.querySelector('del, ins')).toBeNull()
  expect(single.textContent).not.toContain('→')
})

it('the action filter writes the address and asks with kind', async () => {
  renderLog(answer(action(1)))
  await screen.findByRole('listitem')

  fireEvent.change(select(), { target: { value: 'rank_deleted' } })

  await waitFor(() => expect(requests.at(-1)).toEqual({ kind: 'rank_deleted' }))
  expect(address()).toBe('?muvelet=rank_deleted')
})

it('searches the typed text as it is', async () => {
  renderLog(answer(action(1)))
  await screen.findByRole('listitem')

  fireEvent.change(box(), { target: { value: 'a_b%' } })
  await pause(300)

  await waitFor(() => expect(requests.at(-1)).toEqual({ q: 'a_b%' }))
  expect(address()).toBe('?q=a_b%25')
})

it('the search box stops at 64 characters and has no autocomplete or spellcheck', async () => {
  renderLog(answer(action(1)))
  await screen.findByRole('listitem')

  // jsdom's fireEvent.change ignores maxLength, so the box's attributes are asserted.
  expect(box().maxLength).toBe(64)
  expect(box().getAttribute('autocomplete')).toBe('off')
  expect(box().getAttribute('spellcheck')).toBe('false')
})

it('a one-letter text asks without q', async () => {
  renderLog(answer(action(1)), '/management/naplo?q=a')
  await screen.findByRole('listitem')

  expect(requests).toEqual([{}])
  expect(box().value).toBe('a')
})

it('the search and the filter come from the address', async () => {
  renderLog(answer(action(1)), '/management/naplo?q=Boss&muvelet=email_changed')
  await screen.findByRole('listitem')

  expect(box().value).toBe('Boss')
  expect(select().value).toBe('email_changed')
  expect(requests).toEqual([{ q: 'Boss', kind: 'email_changed' }])
})

it('follows an address change it did not write', async () => {
  renderLog(answer(action(1)), '/management/naplo?q=Boss')
  await screen.findByRole('listitem')

  fireEvent.click(screen.getByRole('link', { name: 'Napló menü' }))

  await waitFor(() => expect(box().value).toBe(''))
})

it('an unknown filter value in the address is "mind"', async () => {
  renderLog(answer(action(1)), '/management/naplo?muvelet=nonsense')
  await screen.findByRole('listitem')

  expect(select().value).toBe('')
  expect(requests).toEqual([{}])
})

it('Régebbiek betöltése keeps the filter', async () => {
  renderLog((config) =>
    config.params?.cursor === 'next-1'
      ? { status: 200, data: { data: [action(1)], meta: { next_cursor: null } } }
      : { status: 200, data: { data: [action(3), action(2)], meta: { next_cursor: 'next-1' } } },
  '/management/naplo?muvelet=email_changed')

  fireEvent.click(await screen.findByRole('button', { name: 'Régebbiek betöltése' }))

  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3))
  expect(requests).toEqual([
    { kind: 'email_changed' },
    { kind: 'email_changed', cursor: 'next-1' },
  ])
  expect(screen.queryByRole('button', { name: 'Régebbiek betöltése' })).toBeNull()
})

it('says Nincs találat with a filter and Még nincs bejegyzés without', async () => {
  renderLog(answer(), '/management/naplo?muvelet=rank_deleted')
  expect(await screen.findByText('Nincs találat')).toBeTruthy()
  cleanup()

  renderLog(answer())
  expect(await screen.findByText('Még nincs bejegyzés')).toBeTruthy()
})

it('shows the failure', async () => {
  renderLog(() => ({ status: 500, data: { message: 'Boom', code: 'server_error' } }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('Nem sikerült betölteni a naplót.')
  expect(alert.textContent).not.toContain('később')
  expect(screen.getByRole('button', { name: 'Újrapróbálás' })).toBeTruthy()
  expect(screen.queryByRole('listitem')).toBeNull()
})

it("today's group says MA, decided by the answer's own Date header", async () => {
  renderLog(() => ({
    status: 200,
    headers: NOW_HEADER,
    data: {
      data: [action(2, { created_at: '2026-12-03T09:00:00Z' }), action(1, { created_at: '2026-11-26T09:00:00Z' })],
      meta: { next_cursor: null },
    },
  }))

  const headings = await screen.findAllByRole('heading', { level: 2 })
  expect(headings.map((heading) => heading.textContent)).toEqual(['MA · 2026. DECEMBER 3.', '2026. NOVEMBER 26.'])
})

it("a rank target shows the rank's image inside its link, a deleted rank its name", async () => {
  renderLog(
    answer(
      action(2, { action: 'rank_updated', target: { name: 'caster', type: 'rank' }, old_value: '900', new_value: '1000' }),
      action(1, { action: 'rank_deleted', target: { name: 'sage', type: 'rank' }, old_value: 'Sage', new_value: null }),
    ),
    '/management/naplo',
    [shopRank('caster', 'Caster'), shopRank('sage', 'Sage')],
  )

  const link = await screen.findByRole('link', { name: 'Caster' })
  expect(link.getAttribute('href')).toBe('/management/gazdasag/rangok/caster')
  expect(within(link).getByRole('img', { name: 'Caster' }).getAttribute('src')).toBe('/rank_icons/caster.png')
  const rows = screen.getAllByRole('listitem')
  expect(within(rows[1]).getByText('sage')).toBeTruthy()
  expect(within(rows[1]).queryByRole('img')).toBeNull()
  expect(within(rows[1]).queryByRole('link')).toBeNull()
})

it('the footer counts the entries only when all are loaded', async () => {
  renderLog(() => ({ status: 200, data: { data: [action(2), action(1)], meta: { next_cursor: 'more' } } }))
  expect(await screen.findByRole('button', { name: 'Régebbiek betöltése' })).toBeTruthy()
  expect(screen.queryByText(/bejegyzés/)).toBeNull()
  cleanup()

  renderLog(answer(action(4), action(3), action(2), action(1)))
  expect(await screen.findByText('4 bejegyzés')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Régebbiek betöltése' })).toBeNull()
})

it('an unknown action shows its raw name in a neutral tag', async () => {
  renderLog(answer(action(1, { action: 'something_new' as ManagementAction['action'], old_value: null, new_value: null })))

  const tag = await screen.findByText('something_new')
  expect(tag.className).toContain('border-line')
  expect(tag.className).not.toContain('text-primary')
})

it('runes_changed has its own gold tag and filter option', async () => {
  renderLog(answer(action(1, { action: 'runes_changed', old_value: null, new_value: '+500 · Event nyeremény' })))

  const row = (await screen.findByRole('listitem')) as HTMLElement
  expect(within(row).getByText('Rúna').className).toContain('text-primary')
  // The last option, in the backend's order.
  const options = within(select()).getAllByRole('option')
  expect(options.at(-1)?.textContent).toBe('Rúna')
  expect((options.at(-1) as HTMLOptionElement).value).toBe('runes_changed')

  fireEvent.change(select(), { target: { value: 'runes_changed' } })
  await waitFor(() => expect(requests.at(-1)).toEqual({ kind: 'runes_changed' }))
  expect(address()).toBe('?muvelet=runes_changed')
})

it('a rune change shows its signed amount and reason', async () => {
  const rows = () =>
    answer(
      action(2, { action: 'runes_changed', old_value: null, new_value: '+500 · Event nyeremény' }),
      action(1, { action: 'runes_changed', old_value: null, new_value: '-500 · Event nyeremény' }),
    )
  renderLog(rows())

  const desktop = await screen.findAllByRole('listitem')
  expect(within(desktop[0]).getByText('+500 · Event nyeremény')).toBeTruthy()
  expect(within(desktop[1]).getByText('−500 · Event nyeremény')).toBeTruthy()
  expect(document.querySelector('del, ins')).toBeNull()
  cleanup()

  const restore = phoneWidth()
  try {
    renderLog(rows())
    const phone = await screen.findAllByRole('listitem')
    expect(phone[0].querySelector('[data-slot="action-values"]')?.textContent).toBe('+500 · Event nyeremény')
    expect(phone[1].querySelector('[data-slot="action-values"]')?.textContent).toBe('−500 · Event nyeremény')
    expect(phone[0].textContent).not.toContain('→')
  } finally {
    restore()
  }
})

it('a tablet (below lg) gets the shared rows, not the grid', async () => {
  const restore = matchOnly(TABLET)
  try {
    renderLog(answer(action(2), action(1)))
    await screen.findAllByRole('listitem')
    expect(document.querySelectorAll('[data-slot="action-values"]')).toHaveLength(2)
    expect(document.querySelectorAll('del')).toHaveLength(0)
  } finally {
    restore()
  }
})

it('renders one tree: the phone shows the shared rows with the clock last, the desktop the grid with del and ins', async () => {
  renderLog(answer(action(2), action(1)))
  await screen.findAllByRole('listitem')
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getAllByRole('time')).toHaveLength(2)
  expect(document.querySelectorAll('del')).toHaveLength(2)
  expect(document.querySelectorAll('[data-slot="action-values"]')).toHaveLength(0)
  cleanup()

  const restore = phoneWidth()
  try {
    renderLog(answer(action(2), action(1)))
    await screen.findAllByRole('listitem')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getAllByRole('time')).toHaveLength(2)
    expect(document.querySelectorAll('del')).toHaveLength(0)
    expect(document.querySelectorAll('[data-slot="action-values"]')).toHaveLength(2)
    expect(screen.getAllByText('10:00')).toHaveLength(2)
  } finally {
    restore()
  }
})

it('a large rune change is grouped like every other rune count', async () => {
  renderLog(answer(action(1, { action: 'runes_changed', old_value: null, new_value: '-12000 · 3000 helyett' })))

  expect(await screen.findByText(/^−12\s000 · 3000 helyett$/)).toBeTruthy()
})

it('a new filter keeps the old rows, dimmed, until its answer comes', async () => {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  renderLog(async (config) => {
    if (config.params?.kind) await held
    return { status: 200, data: { data: [action(config.params?.kind ? 2 : 1)], meta: { next_cursor: null } } }
  })
  await screen.findByText('Player1')

  fireEvent.change(select(), { target: { value: 'email_changed' } })
  await waitFor(() => expect(requests).toHaveLength(2))
  expect(screen.getByText('Player1').closest('section')?.getAttribute('aria-busy')).toBe('true')

  release()
  expect(await screen.findByText('Player2')).toBeTruthy()
  expect(screen.queryByText('Player1')).toBeNull()
  expect(screen.getByText('Player2').closest('section')?.getAttribute('aria-busy')).toBe('false')
})

it('an empty filtered log offers to clear the search and the filter', async () => {
  renderLog(answer(), '/management/naplo?q=senki&muvelet=email_changed')

  fireEvent.click(await screen.findByRole('button', { name: 'Szűrők törlése' }))
  expect(address()).toBe('')
  expect(box().value).toBe('')
  expect(await screen.findByText('Még nincs bejegyzés')).toBeTruthy()
})

it('clearing also drops text typed a moment ago, before it reached the address', async () => {
  renderLog(answer(), '/management/naplo?muvelet=email_changed')

  const clear = await screen.findByRole('button', { name: 'Szűrők törlése' })
  fireEvent.change(box(), { target: { value: 'senki' } })
  fireEvent.click(clear)
  await pause(400)
  expect(address()).toBe('')
  expect(box().value).toBe('')
})

it("an empty answer does not stand in for the next filter's", async () => {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  renderLog(async (config) => {
    if (config.params?.kind === 'email_changed') return { status: 200, data: { data: [], meta: { next_cursor: null } } }
    await held
    return { status: 200, data: { data: [action(1)], meta: { next_cursor: null } } }
  }, '/management/naplo?muvelet=email_changed')
  await screen.findByText('Nincs találat')

  fireEvent.change(select(), { target: { value: 'rank_created' } })
  await waitFor(() => expect(screen.queryByText('Nincs találat')).toBeNull())
  release()
  expect(await screen.findByText('Player1')).toBeTruthy()
})
