/**
 * The last digit sends the code by itself. A quick answer closed the popup while the player was still clicking
 * Kikapcsolás: during the closing animation that click sent the code again, and "nincs bekapcsolva" appeared in red
 * beside "kikapcsolva".
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, beforeAll, expect, it } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend } from '@/test/fakeBackend'

import { renderSettings, twoFactorCard } from './settingsPage'

// jsdom plays no animations; one that never ends keeps the closing popup on screen, as a browser does for a moment.
beforeAll(() => {
  Element.prototype.getAnimations = () => [{ finished: new Promise(() => {}) } as unknown as Animation]
})
afterAll(() => {
  Reflect.deleteProperty(Element.prototype, 'getAnimations')
})

async function typeCode(status: number) {
  const account = { ...ACCOUNT, two_factor_enabled: true }
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'POST /auth/two-factor/disable': () => ({ status, data: { message: 'Hibás kód.', errors: { code: ['Hibás kód.'] } } }),
  })
  renderSettings(account)
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Kikapcsolás' }))
  const dialog = await screen.findByRole('alertdialog')
  fireEvent.change(within(dialog).getByLabelText('6 jegyű kód'), { target: { value: '123456' } })
  return { dialog, sent: () => calls.filter((call) => call === 'POST /auth/two-factor/disable').length }
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 100))

it('a click on the closing popup sends nothing', async () => {
  const { dialog, sent } = await typeCode(204)
  await waitFor(() => expect(dialog.hasAttribute('data-closed')).toBe(true))
  fireEvent.click(within(dialog).getByText('Kikapcsolás'))
  await pause()
  expect(sent()).toBe(1)
})

it('after a wrong code the open popup sends the next one', async () => {
  const { dialog, sent } = await typeCode(422)
  await within(dialog).findByText('Hibás kód.')
  fireEvent.change(within(dialog).getByLabelText('6 jegyű kód'), { target: { value: '654321' } })
  await waitFor(() => expect(sent()).toBe(2))
})
