/**
 * Mégse or Mentés closed the password form, which turned inert with the focused button (or field)
 * inside it; nothing gave the keyboard back to "Jelszó módosítása". In Chrome the focus fell to <body>
 * (seen in a browser); jsdom has no inert focus fix-up, so here the focus simply stayed on the
 * closed form's element instead of the toggle.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend } from '@/test/fakeBackend'

import { toastMock } from '@/test/toastMock'
import { renderSettings } from './settingsPage'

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

it('a saved password gives the keyboard back to "Jelszó módosítása"', async () => {
  renderPage()
  await openForm()
  fireEvent.change(screen.getByLabelText('Jelenlegi jelszó'), { target: { value: 'Regi-Jelszo-1' } })
  fireEvent.change(screen.getByLabelText('Új jelszó'), { target: { value: 'Uj-Jelszo-2026' } })
  const again = screen.getByLabelText('Új jelszó újra')
  fireEvent.change(again, { target: { value: 'Uj-Jelszo-2026' } })
  again.focus()
  fireEvent.submit(again.closest('form')!)

  await waitFor(() => expect(toastMock.success).toHaveBeenCalled())
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Jelszó módosítása' })).not.toBeNull())
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Jelszó módosítása' }))
})

it('control: a refused save keeps the form open with the keyboard in it', async () => {
  renderPage()
  await openForm()
  // The new password is the current one: the schema refuses it before any request.
  for (const label of ['Jelenlegi jelszó', 'Új jelszó', 'Új jelszó újra']) fireEvent.change(screen.getByLabelText(label), { target: { value: 'Uj-Jelszo-2026' } })
  fireEvent.submit(screen.getByLabelText('Új jelszó újra').closest('form')!)

  await waitFor(() => expect(document.activeElement?.closest('form')).not.toBeNull())
  expect(screen.queryByRole('button', { name: 'Jelszó módosítása' })).toBeNull()
})
