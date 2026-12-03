/**
 * The player's head at the bottom of the rail opens the account menu (Beállítások, Kijelentkezés). The rail shows no
 * name, so the menu is headed by the player's name (spec 2026-12-03-icon-rail-design.md).
 *
 * Harness only: stubBrowserApis (jsdom has no matchMedia or ResizeObserver).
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
      return { data: { data: { uuid: 'u', username: 'cardplayer', display_name: 'CardPlayer', registered_at: null } } }
    }
    throw new Error(`unexpected GET ${url}`)
  })
})

afterEach(cleanup)

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<h1>Főoldal</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('clicking the player\'s head opens the account menu', async () => {
  renderHome()

  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))

  expect(await screen.findByRole('menuitem', { name: 'Beállítások' })).toBeTruthy()
  expect(screen.getByRole('menuitem', { name: 'Kijelentkezés' })).toBeTruthy()
})

it('the menu is headed by the player\'s name', async () => {
  renderHome()

  fireEvent.click(await screen.findByRole('button', { name: 'Fiók menü' }))

  const [firstRow] = await screen.findAllByRole('menuitem')
  const name = within(screen.getByRole('menu')).getByText('CardPlayer')
  // The name comes before the first row.
  expect(name.compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})
