/**
 * Regression test from the frontend review of 2026-12-04 (A6-2); the bug it guards against:
 * the Beállítások checklist's "8–64 karakter" line counts UTF-16 units (value.length), not characters:
 * four emoji (4 characters, 8 units) tick it, while the backend (PlayablePassword, mb_strlen) and the line's own text
 * count characters.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const ACCOUNT = {
  uuid: 'u-1',
  username: 'steve_01',
  display_name: 'Steve_01',
  email: 'steve@example.com',
  two_factor_enabled: false,
  can_manage: false,
  registered_at: '2026-01-01T00:00:00Z',
}

beforeAll(stubBrowserApis)
afterEach(cleanup)

function renderPage() {
  installFakeBackend({ 'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }) })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AccountPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
}

/** The length line as a screen reader reads it: its label and "– teljesül" / "– még nem teljesül". */
function lengthLine(newPassword: string) {
  fireEvent.change(screen.getByLabelText('Új jelszó'), { target: { value: newPassword } })
  return screen.getByText('8–64 karakter').parentElement?.textContent
}

it('repro: four emoji do not meet the 8–64 karakter line', () => {
  renderPage()
  // 4 characters: too short.
  expect(lengthLine('😀😀😀😀')).toContain('még nem teljesül')
})

it('control: the same path without the trigger', () => {
  renderPage()
  expect(lengthLine('abcd')).toContain('még nem teljesül')
})
