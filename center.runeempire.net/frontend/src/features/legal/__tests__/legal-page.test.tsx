/** /jogi: the three legal texts on one page, open to guests; a footer link opens it at its own text. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { Markdown } from '@/components/app/Markdown'
import { SiteFooter } from '@/components/SiteFooter'
import { site } from '@/config/site'
import { AppFooter } from '@/features/app/AppFooter'
import { LegalPage } from '@/features/legal/LegalPage'
import { legalTexts } from '@/features/legal/texts'
import { stubBrowserApis } from '@/test/fakeBackend'

const scrolledTo: string[] = []

beforeAll(stubBrowserApis)
beforeEach(() => {
  scrolledTo.length = 0
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
    scrolledTo.push(this.id)
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function open(address: string) {
  render(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/jogi" element={<LegalPage />} />
        <Route path="/vendeg" element={<SiteFooter />} />
        <Route path="/jatekos" element={<AppFooter />} />
        <Route path="/register" element={<SiteFooter keepsPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const contents = () => within(screen.getByRole('navigation', { name: 'Ezen az oldalon' }))

it('shows the terms, the privacy notice and the imprint', () => {
  open('/jogi')
  for (const { title } of Object.values(legalTexts)) expect(screen.getByRole('region', { name: title })).toBeTruthy()
  expect(scrolledTo).toEqual([])
})

const footerLinks = site.legalLinks.map((link) => [link.label, link.href.split('#')[1]])
it.each(footerLinks.flatMap(([label, id]) => ['/vendeg', '/jatekos'].map((from) => [label, id, from])))(
  'the footer link "%s" opens the page at #%s from %s',
  (label, id, from) => {
    open(from)
    fireEvent.click(screen.getByRole('link', { name: label }))

    expect(scrolledTo).toEqual([id])
    expect(document.activeElement?.id).toBe(id)
  },
)

it('under the registration form the legal links open in a new tab, so nothing typed is lost', () => {
  open('/register')
  const link = screen.getByRole('link', { name: 'ÁSZF (új lapon nyílik)' })
  expect(link.getAttribute('href')).toBe('/jogi#aszf')
  expect(link.getAttribute('target')).toBe('_blank')
  // A page that does not exist yet stays where it is.
  expect(screen.getByRole('link', { name: 'Szabályzat' }).getAttribute('target')).toBeNull()
})

it('the same contents link pressed twice goes there twice', () => {
  open('/jogi')
  const link = contents().getByRole('link', { name: 'Impresszum' })
  fireEvent.click(link)
  fireEvent.click(link)
  expect(scrolledTo).toEqual(['impresszum', 'impresszum'])
})

it('the contents mark the text being read, and the first one again back at the top', () => {
  const tops: Record<string, number> = { aszf: 400, adatkezeles: 3000, impresszum: 6000 }
  let scrolled = 0
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return { top: (tops[this.id] ?? 0) - scrolled } as DOMRect
  })
  const scrollTo = (y: number) => {
    scrolled = y
    act(() => void fireEvent.scroll(window))
  }
  const marked = () => contents().getAllByRole('link').filter((link) => link.hasAttribute('aria-current')).map((link) => link.textContent)

  open('/jogi')
  expect(marked()).toEqual(['Általános Szerződési Feltételek'])
  scrollTo(3000)
  expect(marked()).toEqual(['Adatkezelési tájékoztató'])
  scrollTo(6000)
  expect(marked()).toEqual(['Impresszum'])
  scrollTo(0)
  expect(marked()).toEqual(['Általános Szerződési Feltételek'])
})

it('the word e-mail never breaks at its hyphen', () => {
  render(<Markdown>{'Az e-mail-címedet **E-mail:** nem látják.'}</Markdown>)
  for (const word of ['e-mail-címedet', 'E-mail']) expect(screen.getByText(word).className).toContain('whitespace-nowrap')
})
