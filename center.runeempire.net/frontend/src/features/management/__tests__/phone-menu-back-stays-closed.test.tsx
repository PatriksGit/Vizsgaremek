/**
 * Regression test from the frontend review of 2026-12-04 (A1-3); the bug it guards against:
 * the phone bar's "Menü" panel belongs to the location it was opened on (openOn = that
 * location's key) and is never forgotten. Opened on page A, a row leads to page B (the panel closes), then the
 * browser's Back returns to A's history entry -- the same key -- and the panel is open again, unasked.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { MANAGEMENT_FRAME_NAV, MANAGEMENT_PAGES } from '@/features/app/nav'
import { ManagementFrame } from '@/features/management/ManagementFrame'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

/** The browser's Back button, as a test control outside the frame. */
function BackButton() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      BROWSER BACK
    </button>
  )
}

function renderFrame() {
  installFakeBackend({ 'GET /auth/me': () => ({ status: 200, data: { data: null } }) })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[MANAGEMENT_PAGES.log]}>
        <BackButton />
        <Routes>
          <Route
            path="*"
            element={
              <ManagementFrame email="boss@example.com">
                <p>PAGE</p>
              </ManagementFrame>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const panel = () => document.getElementById('management-menu')

/** Opens "Menü" on the Napló and follows the panel's Játékosok row. */
async function openMenuAndFollowARow() {
  renderFrame()
  fireEvent.click(screen.getByRole('button', { name: 'Menü' }))
  expect(panel()).not.toBeNull()
  const players = MANAGEMENT_FRAME_NAV.find((item) => item.to === MANAGEMENT_PAGES.players)!
  const link = Array.from(panel()!.querySelectorAll('a')).find((a) => a.textContent === players.label)!
  fireEvent.click(link)
  await waitFor(() => expect(panel()).toBeNull())
}

it('repro: Back to the page the menu was opened on does not open it again', async () => {
  await openMenuAndFollowARow()
  fireEvent.click(screen.getByRole('button', { name: 'BROWSER BACK' }))
  // Back on the Napló: nobody opened the menu here this time.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Menü' }).getAttribute('aria-expanded')).toBe('false'))
  expect(panel()).toBeNull()
})

it('control: the same path without the trigger', async () => {
  await openMenuAndFollowARow()
  expect(screen.getByRole('button', { name: 'Menü' }).getAttribute('aria-expanded')).toBe('false')
})
