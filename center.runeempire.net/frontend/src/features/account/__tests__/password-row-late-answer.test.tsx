/**
 * Regression test.
 * The same late answer in PasswordRow. Mégse while Mentés is on its way empties and
 * closes the form; the late 422 then puts "A jelenlegi jelszó hibás." on the closed (inert, still
 * mounted) form, and the next "Jelszó módosítása" opens empty fields with that error under them.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

import { openAndSavePassword, renderSettings } from './settingsPage'

const WRONG = 'A jelenlegi jelszó hibás.'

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

const wrong: Reply = { status: 422, data: { message: WRONG, code: 'validation_failed', errors: { current_password: [WRONG] } } }

it('repro: a late refusal after Mégse is not shown when the form opens again', async () => {
  const { answer } = renderPage()
  await openAndSavePassword()
  fireEvent.click(screen.getByRole('button', { name: 'Mégse' }))

  await answer(wrong)
  await new Promise((resolve) => setTimeout(resolve, 100))

  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  expect((screen.getByLabelText('Jelenlegi jelszó') as HTMLInputElement).value).toBe('')
  expect(screen.queryByText(WRONG)).toBeNull()
})

it('control: a refusal with the form open is shown on its field', async () => {
  const { answer } = renderPage()
  await openAndSavePassword()

  await answer(wrong)

  expect(await screen.findByText(WRONG)).toBeTruthy()
})
