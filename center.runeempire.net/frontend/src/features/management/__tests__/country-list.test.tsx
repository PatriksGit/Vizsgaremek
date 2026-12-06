/**
 * The Management overview's country list: names, counts, shares, the Egyéb fold, the Ismeretlen line, and the flag's
 * chip fallback; plus the pure helpers of countries.ts.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CountryList } from '@/features/management/CountryList'
import { countryName, fillStep, topCountries } from '@/features/management/countries'

afterEach(cleanup)

describe('CountryList', () => {
  it('never reads 0% for a country that has players, and lets a name wrap instead of cutting it', () => {
    render(
      <CountryList
        known={[
          { code: 'HU', count: 1200 },
          { code: 'GB', count: 1 },
        ]}
        unknown={0}
      />,
    )
    expect(screen.getByText('<1%')).toBeTruthy()
    // A name wraps (large text sizes); a truncated one vanished at 200 % text in the browser.
    expect(screen.getByText('Egyesült Királyság').className).not.toContain('truncate')
  })

  it('lists the top countries with name, count, percent and a full first bar', () => {
    const { container } = render(
      <CountryList
        known={[
          { code: 'HU', count: 9 },
          { code: 'RO', count: 2 },
          { code: 'DE', count: 1 },
        ]}
        unknown={0}
      />,
    )
    expect(screen.getByText('Magyarország')).toBeTruthy()
    expect(screen.getByText('Románia')).toBeTruthy()
    expect(screen.getByText('Németország')).toBeTruthy()
    expect(screen.getByText('75%')).toBeTruthy()
    expect(screen.getByText('17%')).toBeTruthy()
    expect(screen.getByText('8%')).toBeTruthy()
    const bars = container.querySelectorAll<HTMLElement>('li [data-bar]')
    expect(bars[0].style.width).toBe('100%')
    expect(bars[1].style.width).toBe(`${(2 / 9) * 100}%`)
  })

  it('keeps the count and the percent in one group and shows the bar only in a wide list', () => {
    const { container } = render(
      <CountryList
        known={[
          { code: 'HU', count: 9 },
          { code: 'RO', count: 3 },
        ]}
        unknown={0}
      />,
    )
    // One group: at a narrow width the two wrap together, never the percent alone under the flag (browser pass 2026-12-05).
    const group = screen.getByText('75%').parentElement!
    expect(screen.getByText('9').parentElement).toBe(group)
    expect(group.classList).toContain('ml-auto')
    expect(group.classList).toContain('shrink-0')
    // The bar follows the list's own width (a container query), not the window's: the lg column is narrow on a wide window.
    expect(container.querySelector('ol')!.classList).toContain('@container')
    const bar = container.querySelector('[data-bar]')!.parentElement!
    expect(bar.classList).toContain('hidden')
    expect(bar.classList).toContain('@min-[26rem]:block')
    expect(bar.classList).not.toContain('sm:block')
  })

  it('gives every count its unit for screen readers', () => {
    const known = Array.from({ length: 9 }, (_, i) => ({
      code: ['HU', 'RO', 'DE', 'FR', 'IT', 'ES', 'PL', 'AT', 'CZ'][i],
      count: 20 - i,
    }))
    render(<CountryList known={known} unknown={0} />)
    for (const row of screen.getAllByRole('listitem')) {
      const unit = within(row).getByText('fiók')
      expect(unit.classList).toContain('sr-only')
      expect(unit.textContent).toBe(' fiók')
    }
  })

  it('folds the rest into Egyéb after 8', () => {
    const known = Array.from({ length: 10 }, (_, i) => ({
      code: ['HU', 'RO', 'DE', 'FR', 'IT', 'ES', 'PL', 'AT', 'CZ', 'SK'][i],
      count: 20 - i,
    }))
    render(<CountryList known={known} unknown={0} />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(9)
    const egyeb = items[8]
    expect(within(egyeb).getByText('Egyéb')).toBeTruthy()
    expect(within(egyeb).getByText('23')).toBeTruthy() // 12 + 11
    expect(egyeb.querySelector('img')).toBeNull()
  })

  it('shows Ismeretlen as its own line without a percent', () => {
    render(<CountryList known={[{ code: 'HU', count: 3 }]} unknown={4} />)
    expect(screen.getByText('Ismeretlen: 4 fiók')).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getAllByText(/%/)).toHaveLength(1)
  })

  it('shows no Ismeretlen line at zero', () => {
    render(<CountryList known={[{ code: 'HU', count: 3 }]} unknown={0} />)
    expect(screen.queryByText(/Ismeretlen/)).toBeNull()
  })

  it('a code without a name or a flag still shows', () => {
    const { container } = render(<CountryList known={[{ code: 'QZ', count: 1 }]} unknown={0} />)
    const row = screen.getByRole('listitem')
    expect(within(row).getByTestId('country-name').textContent).toBe('QZ')
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toBe('/flags/qz.svg')
    fireEvent.error(img)
    expect(container.querySelector('img')).toBeNull()
    expect(within(row).getAllByText('QZ')).toHaveLength(2)
  })
})

describe('countries.ts', () => {
  it('fillStep scales the count on a log scale from 1 to 4', () => {
    expect(fillStep(5, 5)).toBe(4)
    expect(fillStep(1, 9)).toBe(2)
    expect(fillStep(9, 9)).toBe(4)
    expect(fillStep(1, 1_000_000)).toBe(1)
  })

  it('countryName falls back to the code', () => {
    expect(countryName('HU')).toBe('Magyarország')
    expect(countryName('QZ')).toBe('QZ')
    expect(countryName('not a code')).toBe('not a code')
  })

  it('topCountries sorts, limits and sums the rest', () => {
    const { rows, other } = topCountries(
      [
        { code: 'RO', count: 2 },
        { code: 'HU', count: 9 },
        { code: 'DE', count: 1 },
      ],
      2,
    )
    expect(rows.map((r) => r.code)).toEqual(['HU', 'RO'])
    expect(other).toBe(1)
  })
})
