/**
 * A menu group's landing page (/runak, where the phone tab bar leads): each page is a card that links to it and fills
 * its grid cell, so the cards of a row are equally tall (review 2026-11-24 SH-3). No page that is not built is listed.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { NAV } from '@/features/app/nav'
import { SectionPage } from '@/features/app/SectionPage'

afterEach(cleanup)

it('lists each page of the group as a card that leads to it', () => {
  render(
    <MemoryRouter>
      <SectionPage item={NAV.find((item) => item.label === 'Rúnák')!} />
    </MemoryRouter>,
  )
  const cards = screen.getAllByRole('link')

  expect(cards.map((card) => card.getAttribute('href'))).toEqual(['/runak/atutalas', '/runak/naplo'])
  expect(cards[0].textContent).toContain('Átutalás')
  expect(cards[1].textContent).toContain('Napló')
  expect(cards[0].className).toContain('h-full')
  expect(cards[0].parentElement?.tagName).toBe('LI')
  expect(screen.queryByText('Hamarosan')).toBeNull()
})
