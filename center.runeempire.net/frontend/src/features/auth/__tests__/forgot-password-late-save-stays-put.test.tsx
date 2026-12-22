/**
 * The forgotten password panel's "Jelszó mentése" kept its navigate for an answer that
 * arrives after the player left the panel: a player who saved the new password and went on to the
 * registration was pulled back to the login when the slow answer came. (The right code ends a login in this
 * browser, 2026-12-19, so whoever saves a new password is a guest.)
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { openApp } from '@/test/app'
import { fillNewPassword, reachNewPassword, resetCodeSent } from '@/test/authForms'
import type { Handler, Reply } from '@/test/fakeBackend'
import { settle } from '@/test/settle'

vi.mock('@/features/app/AppLayout', async () => {
  const { Outlet } = await import('react-router')
  return { AppLayout: () => <div>BELÉPVE<Outlet /></div> }
})
vi.mock('@/features/home/HomePage', () => ({ HomePage: () => <p>FŐOLDAL</p> }))

afterEach(() => {
  toast.dismiss()
  cleanup()
})

const ME = {
  uuid: '00000000-0000-3000-8000-000000000001',
  username: 'alex_02',
  display_name: 'Alex_02',
  email: 'alex@example.com',
  two_factor_enabled: false,
  can_manage: false,
  registered_at: '2026-01-01T00:00:00Z',
}

async function renderApp() {
  let answerReset: ((reply: Reply) => void) | null = null
  let loggedIn: typeof ME | null = ME
  const routes: Record<string, Handler> = {
    'GET /auth/me': () => ({ status: 200, data: { data: loggedIn } }),
    'POST /auth/password/forgot': (config) => resetCodeSent((JSON.parse(config.data as string) as { email: string }).email),
    'POST /auth/password/forgot/verify': () => {
      loggedIn = null
      return { status: 200, data: { data: { two_factor_required: false } } }
    },
    // A slow backend: the answer comes when the test says so.
    'POST /auth/password/reset': () => new Promise<Reply>((resolve) => (answerReset = resolve)),
  }
  await openApp(routes, '/forgot-password')
  return {
    resetSent: () => waitFor(() => expect(answerReset).not.toBeNull()),
    answerReset: () => act(async () => answerReset?.({ status: 200, data: { data: { username: 'Steve_01' } } })),
  }
}

const forgotPanel = () => within(screen.getByRole('region', { name: 'Elfelejtett jelszó' }))

/** Logged in as Alex_02, the player resets the password of their other account, Steve_01. */
async function saveNewPassword() {
  const backend = await renderApp()
  await waitFor(() => expect(screen.getByRole('region', { name: 'Elfelejtett jelszó' }).closest('[inert]')).toBeNull())
  await reachNewPassword(forgotPanel())
  fillNewPassword(forgotPanel())
  fireEvent.click(forgotPanel().getByRole('button', { name: 'Jelszó mentése' }))
  await backend.resetSent()
  return backend
}

it('left for the registration while the new password was saved, the late answer keeps the player there', { timeout: 15_000 }, async () => {
  const backend = await saveNewPassword()

  fireEvent.click(screen.getByRole('link', { name: 'Vissza a belépéshez' }))
  // The login and the registration panel each show the tabs.
  fireEvent.click((await screen.findAllByRole('link', { name: 'Regisztráció' }))[0])
  await waitFor(() => expect(window.location.pathname).toBe('/register'))
  await backend.answerReset()
  await settle(50)

  expect(window.location.pathname).toBe('/register')
})

it('control: still on the panel when the answer comes, the player lands on the login', { timeout: 15_000 }, async () => {
  const backend = await saveNewPassword()

  await backend.answerReset()

  await waitFor(() => expect(window.location.pathname).toBe('/login'))
})
