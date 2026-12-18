/**
 * Frontend review 2026-11-13, T3: the menu marked the open page by an exact string match
 * (nav.ts isActive and the old desktop menu's links, `item.to === pathname`),
 * while react-router also opens the page for the same address with a
 * trailing slash. On /rangok/ the Rangok page showed, but no menu item was
 * marked as the current page, on the rail or the phone tab bar.
 *
 * Happens when: the player opens /rangok/ (a link pasted with a trailing slash).
 *
 * Harness only: stubBrowserApis (jsdom has no matchMedia or ResizeObserver).
 * The routes are App.tsx's: the layout route with a
 * menu page as its child.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { AppLayout } from '@/features/app/AppLayout'
import { stubBrowserApis } from '@/test/fakeBackend'

const getMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return { ...original, http: { get: getMock } }
})

beforeEach(() => {
  stubBrowserApis()
  getMock.mockImplementation(async (url: string) => {
    if (url === '/auth/me') {
      return { data: { data: { uuid: 'u', username: 'reprouser', display_name: 'ReproUser', registered_at: null } } }
    }
    throw new Error(`unexpected GET ${url}`)
  })
})

afterEach(cleanup)

function renderMenuOn(address: string, path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path={path} element={<h1>Megnyitott oldal</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/**
 * The names of the menu links marked as the open page, the rail first, then the phone tab bar: a rail icon is named by
 * its aria-label (no visible text), a tab by its text.
 */
const currentLinks = () =>
  [...document.querySelectorAll('[aria-current="page"]')].map((link) => link.getAttribute('aria-label') ?? link.textContent)

/** The rail's menu (the first "Főmenü": the rail comes before the tab bar) and the tab bar's. */
const rail = () => screen.getAllByRole('navigation', { name: 'Főmenü' })[0]
const tabBar = () => screen.getAllByRole('navigation', { name: 'Főmenü' })[1]

/** The Font Awesome icon drawn inside an element. */
const iconOf = (element: Element) => element.querySelector('svg')?.getAttribute('data-icon')

it('the open page is marked in the menu', async () => {
  renderMenuOn('/rangok/', 'rangok')

  // The router opened the page either way.
  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  expect(currentLinks()).toEqual(['Rangok', 'Rangok'])
})

it('the Napló marks itself in the Rúnák panel, and Rúnák on the tab bar', async () => {
  renderMenuOn('/runak/naplo', 'runak/naplo')

  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  expect(tabBar().querySelector('[aria-current]')?.textContent).toBe('Rúnák')
  fireEvent.click(within(rail()).getByRole('button', { name: 'Rúnák' }))
  expect((await screen.findByRole('menuitem', { name: 'Napló' })).getAttribute('aria-current')).toBe('page')
})

it('the Rúnák page marks Rúnák on the tab bar', async () => {
  renderMenuOn('/runak/', 'runak')

  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  expect(currentLinks()).toEqual(['Rúnák'])
})

// The rail's Rúnák is a button opening its panel, not a page link, so it gets the open-page look without aria-current.
it('the Rúnák group is marked open on its page', async () => {
  renderMenuOn('/runak/', 'runak')

  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  expect(within(rail()).getByRole('button', { name: 'Rúnák' }).hasAttribute('data-current')).toBe(true)
})

it('a player profile marks Játékosok on the rail and on the tab bar', async () => {
  renderMenuOn('/jatekosok/PatrikT', 'jatekosok/:name')

  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  expect(currentLinks()).toEqual(['Játékosok', 'Játékosok'])
})

it('the overview is called Főoldal in the menu', async () => {
  renderMenuOn('/', '/')

  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  expect(currentLinks()).toEqual(['Főoldal', 'Főoldal'])
})

it('the runes have the coin icon in the menu', async () => {
  renderMenuOn('/runak/', 'runak')

  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  const runeItems = [
    within(rail()).getByRole('button', { name: 'Rúnák' }),
    within(tabBar()).getByText('Rúnák').closest('a')!,
  ]
  expect(runeItems.map(iconOf)).toEqual(['coins', 'coins'])
})

it('the ranks have the wizard hat icon in the menu', async () => {
  renderMenuOn('/rangok', 'rangok')

  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  const rankLinks = [within(rail()).getByRole('link', { name: 'Rangok' }), within(tabBar()).getByText('Rangok').closest('a')!]
  expect(rankLinks.map(iconOf)).toEqual(['hat-wizard', 'hat-wizard'])
})

// review 2026-11-23 app-shell K3: Beállítások marks the Fiók tab and the rail's head (once the sidebar's gear). (Management
// has its own frame since 2026-12-01, without the app menu: management-frame.test.tsx "the app menu is not there".)
const headIsMarked = () => screen.getByRole('button', { name: 'Fiók menü' }).hasAttribute('data-current')

it('control: Beállítások marks the Fiók tab and the head; another page neither', async () => {
  renderMenuOn('/beallitasok', 'beallitasok')

  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  expect(currentLinks()).toEqual(['Fiók'])
  expect(headIsMarked()).toBe(true)

  cleanup()
  renderMenuOn('/rangok', 'rangok')
  expect(await screen.findByText('Megnyitott oldal')).toBeTruthy()
  expect(headIsMarked()).toBe(false)
})
