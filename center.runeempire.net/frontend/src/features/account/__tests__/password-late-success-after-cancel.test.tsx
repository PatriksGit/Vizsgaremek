/**
 * Regression test. The bug it guards against:
 * a password change answered after Mégse closes the NEXT opening of the form and empties what the
 * player typed there. PasswordForm's `opening` counter guards both answers: the refusal's branch and the
 * success's.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

import { toastMock } from '@/test/toastMock'
import { openAndSavePassword, renderSettings, type } from './settingsPage'

function renderPage() {
  let release: ((reply: Reply) => void) | null = null
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'PUT /auth/password': () => new Promise<Reply>((resolve) => (release = resolve)),
  })
  renderSettings()
  return {
    answer: async (reply: Reply) => {
      await waitFor(() => expect(release).not.toBeNull())
      release?.(reply)
    },
  }
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement

it('repro: a change answered after Mégse leaves the next opening of the form open and filled', async () => {
  const { answer } = renderPage()
  await openAndSavePassword()
  // Changed their mind: Mégse, then the form again, typing a different new password.
  fireEvent.click(screen.getByRole('button', { name: 'Mégse' }))
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  type('Jelenlegi jelszó', 'regi-jelszo')
  type('Új jelszó', 'masik-jelszo-2')

  // The first save's late success.
  await answer({ status: 204 })
  await waitFor(() => expect(toastMock.success).toHaveBeenCalled())

  // Harm: the opening the player is typing in is shut and emptied by an answer that belongs to the earlier one.
  expect({
    formOpen: screen.queryByRole('button', { name: 'Jelszó módosítása' }) === null,
    newPassword: field('Új jelszó').value,
  }).toEqual({ formOpen: true, newPassword: 'masik-jelszo-2' })
})

it('control: the same path without the trigger', async () => {
  const { answer } = renderPage()
  await openAndSavePassword()

  await answer({ status: 204 })
  await waitFor(() => expect(toastMock.success).toHaveBeenCalled())

  // The opening that asked closes and empties, as designed.
  expect(screen.getByRole('button', { name: 'Jelszó módosítása' })).toBeTruthy()
  expect(field('Új jelszó').value).toBe('')
})
