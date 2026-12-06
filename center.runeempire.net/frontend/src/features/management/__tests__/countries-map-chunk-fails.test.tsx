/**
 * The "Játékosok országonként" card's map is its own lazy chunk (CountryMap -> worldMap). When that chunk cannot be
 * loaded (a dropped request, or a deploy that replaced the hashed chunk while the tab was open), the card keeps its list,
 * strip and highlight and drops the map column, so no empty 2/3 is left from lg.
 *
 * Its own file, like features/home/__tests__/skin-chunk-fails.test.tsx: lazy() caches per module instance, so the
 * failure needs fresh modules (vi.resetModules) or it would test the cached, loaded map.
 *
 * Kiváltó test: the CountryMap module fails to load. Control test: it loads (a component that draws nothing).
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import type { ManagementOverview } from '@/features/management/overviewApi'
import { stubBrowserApis } from '@/test/fakeBackend'
import { matchOnly } from '@/test/media'

// A desktop window (jsdom's stub matches no query), so the card asks for the map at all.
beforeAll(stubBrowserApis)

afterEach(() => {
  cleanup()
  vi.doUnmock('@/features/management/CountryMap')
  vi.resetModules()
})

const COUNTRIES: ManagementOverview['countries'] = {
  known: [
    { code: 'HU', count: 9 },
    { code: 'RO', count: 3 },
  ],
  unknown: 2,
  last_30_days: { registrations: 4, top: 'HU' },
}

const NO_COUNTRY: ManagementOverview['countries'] = { known: [], unknown: 14, last_30_days: { registrations: 2, top: null } }

/** The card from fresh modules (lazy() caches per module instance). */
async function renderCard(countries = COUNTRIES) {
  const { CountriesCard } = await import('@/features/management/CountriesCard')
  render(<CountriesCard countries={countries} />)
}

/** Lets the lazy import settle. */
const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)))

// Every case reloads the modules: under the full parallel suite that can pass 5 s.
const SLOW = 15_000

it('a map chunk that fails to load leaves the list, the strip and the highlight, without a map column', { timeout: SLOW }, async () => {
  vi.doMock('@/features/management/CountryMap', () => {
    throw new TypeError('Failed to fetch dynamically imported module: /assets/CountryMap-old.js')
  })

  await renderCard()

  await waitFor(() => expect(document.querySelector('[data-map]')).toBeNull())
  await flush()
  expect(document.querySelector('[data-map]')).toBeNull()
  expect(screen.getAllByTestId('country-name').map((name) => name.textContent)).toEqual(['Magyarország', 'Románia'])
  expect(screen.getByText('12 fiók ismert országgal')).toBeTruthy()
  expect(screen.getByText('2 országból')).toBeTruthy()
  expect(screen.getByText('+4 új (30 nap)')).toBeTruthy()
  expect(screen.getByText(/legtöbb regisztrációja/)).toBeTruthy()
})

it('control: with the chunk loaded the map column stays', { timeout: SLOW }, async () => {
  vi.doMock('@/features/management/CountryMap', () => ({ default: () => null }))

  await renderCard()
  await flush()

  expect(document.querySelector('[data-map]')).not.toBeNull()
  expect(screen.getAllByTestId('country-name').map((name) => name.textContent)).toEqual(['Magyarország', 'Románia'])
})

it('no known country on a phone does not even ask for the map chunk', { timeout: SLOW }, async () => {
  let requested = false
  vi.doMock('@/features/management/CountryMap', () => {
    requested = true
    return { default: () => null }
  })
  const restore = matchOnly('(max-width: 767px)')
  try {
    await renderCard(NO_COUNTRY)
    await flush()

    expect(requested).toBe(false)
    expect(screen.getByText('Még nincs ismert ország')).toBeTruthy()
  } finally {
    restore()
  }
})

it('control: no known country on a desktop asks for the map chunk', { timeout: SLOW }, async () => {
  let requested = false
  vi.doMock('@/features/management/CountryMap', () => {
    requested = true
    return { default: () => null }
  })

  await renderCard(NO_COUNTRY)
  await flush()

  expect(requested).toBe(true)
  expect(document.querySelector('[data-map]')).not.toBeNull()
})

it('no known country with a failed map chunk falls back to the plain empty state', { timeout: SLOW }, async () => {
  vi.doMock('@/features/management/CountryMap', () => {
    throw new TypeError('Failed to fetch dynamically imported module: /assets/CountryMap-old.js')
  })

  await renderCard(NO_COUNTRY)

  await waitFor(() => expect(document.querySelector('[data-map]')).toBeNull())
  await flush()
  expect(screen.getByText('Még nincs ismert ország')).toBeTruthy()
  expect(screen.getByText('Ismeretlen: 14 fiók')).toBeTruthy()
})
