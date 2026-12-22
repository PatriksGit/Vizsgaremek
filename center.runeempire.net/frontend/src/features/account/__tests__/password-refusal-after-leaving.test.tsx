/**
 * Regression test. The bug it guards against:
 * Mentés, then another page before the answer. The server refuses the change (a wrong current password); the form
 * the message belongs to is gone, so nothing says that the old password is still the valid one.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import type { Reply } from '@/test/fakeBackend'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

import { fillAndSave, openPasswordFormInApp } from './settingsPage'

const WRONG = 'A jelenlegi jelszó hibás.'

async function saveWithAWrongPassword() {
  let answer: ((reply: Reply) => void) | undefined
  await openPasswordFormInApp({ 'PUT /auth/password': () => new Promise<Reply>((resolve) => (answer = resolve)) })
  fillAndSave('elirt-jelszo', 'Uj-Jelszo-2026')
  await waitFor(() => expect(answer).toBeDefined())
  return async () => {
    answer!({ status: 422, data: { message: WRONG, code: 'validation_failed', errors: { current_password: [WRONG] } } })
    await settle(200)
  }
}

/** What the player can read anywhere: the toasts and the page. */
const told = () => [...toastMock.error.mock.calls.map(([message]) => message as string), document.body.textContent].join(' | ')

it('a refusal after leaving the page is still said', { timeout: 15_000 }, async () => {
  const answerRefused = await saveWithAWrongPassword()
  fireEvent.click(screen.getAllByRole('link', { name: 'Rangok' })[0])
  await settle(200)
  expect(window.location.pathname).toBe('/rangok')

  await answerRefused()
  expect(told()).toContain(WRONG)
})

it('the same refusal on the page is said on its field', { timeout: 15_000 }, async () => {
  const answerRefused = await saveWithAWrongPassword()
  await answerRefused()
  expect(told()).toContain(WRONG)
})
