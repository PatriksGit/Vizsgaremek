/**
 * Regression test (review 2026-12-18, A4-3). The bug it guards against:
 * a mutation the previous session sent answers 401 after another account logged in. setAccount drops the old
 * session's queries, but nothing drops its mutations, and queryClient.ts forgets the account on any mutation's 401: the
 * new, valid login is thrown back to the login page. The query side of this is late-401-after-account-switch.test.tsx.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { Reply } from '@/test/fakeBackend'

vi.mock('@/features/app/AppLayout', async () => {
  const { Outlet } = await import('react-router')
  return { AppLayout: () => <Outlet /> }
})
vi.mock('@/features/home/HomePage', () => ({ HomePage: () => <p>ÁTTEKINTÉS</p> }))

const account = (name: string) => ({
  uuid: `u-${name}`,
  username: name.toLowerCase(),
  display_name: name,
  email: 'jatekos@example.com',
  two_factor_enabled: false,
  can_manage: false,
  registered_at: '2026-01-01T00:00:00Z',
})

beforeEach(() => void vi.resetModules())
afterEach(cleanup)

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)))

/** A saves a new password on a slow backend, logs out meanwhile, and B logs in; the save's 401 comes before or after that. */
async function switchAccounts(answered: 'before the login' | 'after the login') {
  const { installFakeBackend, stubBrowserApis } = await import('@/test/fakeBackend')
  stubBrowserApis()
  let answerSave!: (reply: Reply) => void
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account('Steve_01') } }),
    'GET /discord-widget': () => ({ status: 503, data: { message: 'A Discord most nem elérhető.' } }),
    'PUT /auth/password': () => new Promise<Reply>((resolve) => (answerSave = resolve)),
    'POST /auth/logout': () => ({ status: 204 }),
    'POST /auth/login': () => ({ status: 200, data: { data: account('Alex_02') } }),
  })
  const refuse = () => act(async () => answerSave({ status: 401, data: { message: 'Ehhez be kell jelentkezned.' } }))
  window.history.pushState({}, '', '/beallitasok')
  const { default: App } = await import('@/App')
  render(<App />)

  fireEvent.click(await screen.findByRole('button', { name: 'Jelszó módosítása' }))
  fireEvent.change(screen.getByLabelText('Jelenlegi jelszó'), { target: { value: 'regi-jelszo-1' } })
  fireEvent.change(screen.getByLabelText('Új jelszó'), { target: { value: 'uj-jelszo-2026' } })
  fireEvent.change(screen.getByLabelText('Új jelszó újra'), { target: { value: 'uj-jelszo-2026' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })

  fireEvent.click(screen.getByRole('button', { name: 'Kijelentkezés' }))
  const loginForm = (await screen.findAllByRole('button', { name: 'Belépés' }))[0].closest('form')!
  if (answered === 'before the login') await refuse()
  fireEvent.change(within(loginForm).getByLabelText('Játékosnév'), { target: { value: 'Alex_02' } })
  fireEvent.change(within(loginForm).getByLabelText('Jelszó'), { target: { value: 'jelszo-2026' } })
  fireEvent.click(within(loginForm).getByRole('button', { name: 'Belépés' }))
  await screen.findByText('ÁTTEKINTÉS')
  if (answered === 'after the login') await refuse()
  await settle()
}

it("the old session's late 401 leaves the new login alone", async () => {
  await switchAccounts('after the login')
  expect(screen.queryByText('ÁTTEKINTÉS')).not.toBeNull()
})

it('the same 401 before the new login', async () => {
  await switchAccounts('before the login')
  expect(screen.queryByText('ÁTTEKINTÉS')).not.toBeNull()
})
