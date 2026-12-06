/**
 * The Áttekintés' "Játékosok országonként" card: the map (lazy, desktop only), the list, the strip and the highlight.
 * The map chunk's failure has its own file (countries-map-chunk-fails.test.tsx): lazy() caches per module.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { countryName } from '@/features/management/countries'
import { CountriesCard } from '@/features/management/CountriesCard'
import type { ManagementOverview } from '@/features/management/overviewApi'
import { matchOnly } from '@/test/media'
import { stubBrowserApis } from '@/test/fakeBackend'

beforeAll(stubBrowserApis)
afterEach(cleanup)

type Countries = ManagementOverview['countries']

const SMALL: Countries = {
  known: [
    { code: 'HU', count: 2 },
    { code: 'RO', count: 1 },
    { code: 'SK', count: 1 },
  ],
  unknown: 6,
  last_30_days: { registrations: 5, top: 'HU' },
}

const WITH_MALTA: Countries = {
  known: [
    { code: 'HU', count: 9 },
    { code: 'RO', count: 3 },
    { code: 'MT', count: 1 },
  ],
  unknown: 0,
  last_30_days: { registrations: 0, top: null },
}

/** The paragraph whose whole text is `text` (the highlight's name is bold, so the sentence spans several nodes). */
const paragraph = (text: string) => screen.queryByText((_, element) => element?.tagName === 'P' && element.textContent === text)

/** Lets the lazy map chunk settle. */
const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)))

it('shows the strip and the highlight', async () => {
  render(<CountriesCard countries={SMALL} />)

  expect(screen.getByRole('heading', { name: 'Játékosok országonként' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Top országok' })).toBeTruthy()
  expect(screen.getByText('4 fiók ismert országgal')).toBeTruthy()
  expect(screen.getByText('3 országból')).toBeTruthy()
  const joined = screen.getByText('+5 új (30 nap)')
  expect(joined.className).toContain('text-ok')
  expect(paragraph('Az elmúlt 30 nap legtöbb regisztrációja: Magyarország.')).toBeTruthy()
  await flush()
})

it('without a 30-day top the highlight says so', async () => {
  render(<CountriesCard countries={WITH_MALTA} />)

  expect(paragraph('Az elmúlt 30 napban nem volt regisztráció ismert országból.')).toBeTruthy()
  expect(screen.queryByText(/legtöbb regisztrációja/)).toBeNull()
  // At zero the new count is muted, like the 7-day line.
  expect(screen.getByText('+0 új (30 nap)').className).not.toContain('text-ok')
  await flush()
})

it('no known country shows the empty map beside the empty state, without a legend, strip or highlight', async () => {
  render(<CountriesCard countries={{ known: [], unknown: 14, last_30_days: { registrations: 2, top: null } }} />)

  const map = await screen.findByRole('img', { name: 'Játékosok országonként; még nincs ismert ország' })
  expect(map.closest('[data-map]')).toBeTruthy()
  expect(map.querySelectorAll('path[data-step]')).toHaveLength(0)
  expect(map.querySelectorAll('title')).toHaveLength(0)
  expect(map.querySelectorAll('path').length).toBeGreaterThan(100)
  expect(document.querySelector('[data-legend]')).toBeNull()
  const title = screen.getByText('Még nincs ismert ország')
  expect(title.className).toContain('font-bold')
  expect(title.previousElementSibling?.querySelector('svg')).toBeTruthy()
  expect(screen.getByText('Ismeretlen: 14 fiók')).toBeTruthy()
  expect(screen.queryByText(/fiók ismert országgal/)).toBeNull()
  expect(screen.queryByText(/30 nap/)).toBeNull()
})

it('no known country on a phone shows only the empty state', async () => {
  const restore = matchOnly('(max-width: 767px)')
  try {
    render(<CountriesCard countries={{ known: [], unknown: 14, last_30_days: { registrations: 2, top: null } }} />)
    await flush()

    expect(screen.queryByRole('img')).toBeNull()
    expect(document.querySelector('[data-map]')).toBeNull()
    expect(screen.getByText('Még nincs ismert ország')).toBeTruthy()
    expect(screen.getByText('Ismeretlen: 14 fiók')).toBeTruthy()
    expect(screen.queryByText(/fiók ismert országgal/)).toBeNull()
  } finally {
    restore()
  }
})

it('the legend is hidden from assistive tech, and left out when the top count is 1', async () => {
  const { unmount } = render(<CountriesCard countries={WITH_MALTA} />)
  await screen.findByRole('img', { name: /a legtöbb/ })
  // The map is one labelled image: the legend's "1 … 9" would be read as stray numbers.
  expect(document.querySelector('[data-legend]')!.getAttribute('aria-hidden')).toBe('true')
  unmount()

  render(
    <CountriesCard
      countries={{
        known: [
          { code: 'HU', count: 1 },
          { code: 'RO', count: 1 },
        ],
        unknown: 0,
        last_30_days: { registrations: 0, top: null },
      }}
    />,
  )
  const map = await screen.findByRole('img', { name: /a legtöbb/ })
  expect(map.querySelectorAll('path[data-step]')).toHaveLength(2)
  // "1 [four swatches] 1" says nothing.
  expect(document.querySelector('[data-legend]')).toBeNull()
})

it('shows skeletons while the overview loads', () => {
  render(<CountriesCard countries={undefined} />)

  expect(screen.getByRole('heading', { name: 'Játékosok országonként' })).toBeTruthy()
  expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(2)
  expect(document.querySelector('[data-map]')).toBeNull()
})

it('phones get no map', async () => {
  const restore = matchOnly('(max-width: 767px)')
  try {
    render(<CountriesCard countries={WITH_MALTA} />)
    await flush()

    expect(screen.queryByRole('img')).toBeNull()
    expect(document.querySelector('[data-map]')).toBeNull()
    expect(screen.getByText('Magyarország')).toBeTruthy()
    expect(screen.getByText('13 fiók ismert országgal')).toBeTruthy()
  } finally {
    restore()
  }
})

it("the map's label names the top country", async () => {
  render(<CountriesCard countries={WITH_MALTA} />)

  const map = await screen.findByRole('img', { name: /a legtöbb: Magyarország, 9 fiók/ })
  expect(map.getAttribute('aria-label')).toBe('Játékosok országonként; a legtöbb: Magyarország, 9 fiók')
  const titles = [...map.querySelectorAll('title')]
  expect(titles.map((title) => title.textContent)).toContain('Magyarország: 9 fiók')
  expect(titles.map((title) => title.textContent)).toContain('Románia: 3 fiók')
  // The biggest country alone takes step 4, the strongest gold; a country with no player has no step and no title.
  const hungary = titles.find((title) => title.textContent === 'Magyarország: 9 fiók')!.parentElement!
  expect(hungary.getAttribute('data-step')).toBe('4')
  expect(map.querySelectorAll('path[data-step]')).toHaveLength(titles.length)
  expect(map.querySelectorAll('path:not([data-step])').length).toBeGreaterThan(100)
})

it('a country without a shape is listed but not drawn', async () => {
  render(<CountriesCard countries={WITH_MALTA} />)

  const map = await screen.findByRole('img', { name: /a legtöbb/ })
  const malta = countryName('MT')
  expect(screen.getByText(malta)).toBeTruthy()
  const titles = [...map.querySelectorAll('title')].map((title) => title.textContent ?? '')
  expect(titles).toHaveLength(2)
  expect(titles.some((title) => title.startsWith(malta))).toBe(false)
})
