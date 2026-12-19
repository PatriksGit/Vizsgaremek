/**
 * Review 2026-11-24 AC-4: Mégse or Mentés closed the password form, which turned inert with the focused button (or field)
 * inside it; nothing gave the keyboard back to "Jelszó módosítása". In Chrome the focus fell to <body>
 * (Playwright, see the report); jsdom has no inert focus fix-up, so here the focus simply stayed on the
 * closed form's element instead of the toggle.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

import { ACCOUNT, renderSettings } from './settingsPage'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderPage() {
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'PUT /auth/password': () => ({ status: 204 }),
  })
  renderSettings()
}

async function openForm() {
  const toggle = screen.getByRole('button', { name: 'Jelszó módosítása' })
  toggle.focus()
  fireEvent.click(toggle)
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Jelenlegi jelszó')))
}

it('Mégse gives the keyboard back to "Jelszó módosítása"', async () => {
  renderPage()
  await openForm()
  const cancel = screen.getByRole('button', { name: 'Mégse' })
  cancel.focus()
  fireEvent.click(cancel)

  await waitFor(() => expect(screen.queryByRole('button', { name: 'Jelszó módosítása' })).not.toBeNull())
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Jelszó módosítása' }))
})

it('control: opening the form moves the keyboard into it', async () => {
  renderPage()
  await openForm()
  expect(document.activeElement).toBe(screen.getByLabelText('Jelenlegi jelszó'))
})
