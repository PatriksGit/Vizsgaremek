/**
 * The Áttekintés' "Játékosok" card (2026-12-06 polish): the two linked numbers (registered, online with its share) and
 * the two-panel monthly registrations chart, one labelled image with a screen-reader list of the months beside it.
 *
 * Harness only: stubs for matchMedia and ResizeObserver (jsdom has neither).
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { ManagementOverview } from '@/features/management/overviewApi'
import { PlayersCard } from '@/features/management/PlayersCard'
import { stubBrowserApis } from '@/test/fakeBackend'

beforeEach(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

type Players = ManagementOverview['players']

const MONTHS: Players['by_month'] = [
  { month: '2026-08', new: 0, total: 0 },
  { month: '2026-09', new: 3, total: 3 },
  { month: '2026-10', new: 7, total: 10 },
  { month: '2026-11', new: 6, total: 16 },
]

const PLAYERS: Players = { total: 16, new_last_7_days: 2, by_month: MONTHS }

function renderCard(players: Players | undefined, online: number | undefined) {
  render(
    <MemoryRouter>
      <PlayersCard players={players} online={online} />
    </MemoryRouter>,
  )
}

it('is a card titled Játékosok whose chart is one image naming the last total and the new players', () => {
  renderCard(PLAYERS, 4)

  expect(screen.getByRole('heading', { name: 'Játékosok' })).toBeTruthy()
  const chart = screen.getByRole('img', { name: /Regisztrált játékosok havonta/ })
  const name = chart.getAttribute('aria-label')!
  expect(name).toContain('2026. augusztus – 2026. november')
  expect(name).toContain('összesen 16')
  expect(name).toContain('ebben a hónapban 6 új')
})

it('shows the online share of the registered players', () => {
  renderCard(PLAYERS, 4)

  expect(screen.getByText('25% a regisztráltakból')).toBeTruthy()
})

it('says <1% when someone is online but the share rounds to zero', () => {
  renderCard({ ...PLAYERS, total: 400 }, 1)

  expect(screen.getByText('<1% a regisztráltakból')).toBeTruthy()
})

it('shows the empty state and no online share when nobody has registered', () => {
  renderCard({ total: 0, new_last_7_days: 0, by_month: [] }, 0)

  expect(screen.getByText('Még nincs regisztrált játékos')).toBeTruthy()
  expect(screen.queryByText(/a regisztráltakból/)).toBeNull()
  expect(screen.queryByRole('img', { name: /Regisztrált játékosok havonta/ })).toBeNull()
})

it('links the numbers: Regisztrált játékos to the players page, Most online to its online filter', () => {
  renderCard(PLAYERS, 4)

  expect(screen.getByRole('link', { name: /Regisztrált játékos/ }).getAttribute('href')).toBe('/management/jatekosok')
  expect(screen.getByRole('link', { name: /Most online/ }).getAttribute('href')).toMatch(/\?allapot=online$/)
})

it('lists every month for a screen reader, outside the chart image', () => {
  renderCard(PLAYERS, 4)

  const list = screen.getByRole('list', { name: 'Regisztrációk havonta' })
  const items = within(list).getAllByRole('listitem').map((item) => item.textContent)
  expect(items).toHaveLength(MONTHS.length)
  expect(items.at(-1)).toBe('2026. november: összesen 16, új 6')
  expect(screen.getByRole('img', { name: /Regisztrált játékosok havonta/ }).contains(list)).toBe(false)
})

// A month built from the local clock (new Date(y, m - 1)) shifts back a month east of UTC, and new Date('YYYY-MM-01')
// shifts back a month west of it once written in local time: both zones must keep every month where it is.
it.each(['America/Los_Angeles', 'Asia/Tokyo'])('keeps every month in place across a new year (%s)', (zone) => {
  vi.stubEnv('TZ', zone)
  renderCard(
    {
      total: 9,
      new_last_7_days: 0,
      by_month: [
        { month: '2025-11', new: 0, total: 2 },
        { month: '2025-12', new: 3, total: 5 },
        { month: '2026-01', new: 4, total: 9 },
      ],
    },
    0,
  )

  const items = within(screen.getByRole('list', { name: 'Regisztrációk havonta' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)
  expect(items).toEqual(['2025. november: összesen 2, új 0', '2025. december: összesen 5, új 3', '2026. január: összesen 9, új 4'])
  expect(screen.getByRole('img', { name: /Regisztrált játékosok havonta/ }).getAttribute('aria-label')).toContain(
    '2025. november – 2026. január',
  )
})

it('names the window with both years beside the upper panel, hidden from a screen reader (the image label says it)', () => {
  renderCard(
    {
      total: 9,
      new_last_7_days: 0,
      by_month: [
        { month: '2026-05', new: 5, total: 5 },
        { month: '2026-06', new: 0, total: 5 },
        { month: '2027-04', new: 4, total: 9 },
      ],
    },
    0,
  )

  const range = screen.getByText('2026. máj. – 2027. ápr.')
  expect(range.closest('[aria-hidden="true"]')).toBe(range)
})

it('while loading shows skeletons for the numbers and the chart', () => {
  renderCard(undefined, undefined)

  expect(screen.getByRole('heading', { name: 'Játékosok' })).toBeTruthy()
  expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThanOrEqual(5)
  expect(screen.queryByRole('img', { name: /Regisztrált játékosok havonta/ })).toBeNull()
})
