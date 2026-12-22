/**
 * Regression test. The bug it guards against: on a phone's Beállítások, "Kijelentkezés" and "Management kilépés" switched
 * off while the logout was on its way. When it failed, the page stayed but the keyboard focus was gone (on <body>).
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { signedIn } from '@/test/manager'
import { toastMock } from '@/test/toastMock'

import { renderSettings } from './settingsPage'

const REFUSED: Reply = { status: 503, data: { message: 'Most nem megy.', code: 'service_unavailable' } }

/** Pressed from the keyboard. A browser takes the focus off a button that gets disabled; jsdom leaves it there. */
async function pressAndFail(name: string) {
  let answer: ((reply: Reply) => void) | undefined
  const slow = () => new Promise<Reply>((resolve) => (answer = resolve))
  const calls = installFakeBackend({
    'POST /auth/logout': slow,
    'POST /management/logout': slow,
    'GET /management/me?peek=1': () => signedIn(),
  })
  renderSettings({ ...ACCOUNT, can_manage: true })
  const button = await screen.findByRole('button', { name })
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(answer).toBeDefined())
  await waitFor(() => expect(button.matches(':disabled, [aria-disabled=true]')).toBe(true))
  if (button.matches(':disabled')) button.blur()
  // Off: a second press sends nothing.
  fireEvent.click(button)
  answer!(REFUSED)
  await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('Most nem megy.', expect.anything()))
  expect(calls.filter((call) => call.endsWith('/logout'))).toHaveLength(1)
  return button
}

it.each(['Kijelentkezés', 'Management kilépés'])('a failed "%s" leaves the focus on its button', async (name) => {
  const button = await pressAndFail(name)
  expect(document.activeElement).toBe(button)
})
