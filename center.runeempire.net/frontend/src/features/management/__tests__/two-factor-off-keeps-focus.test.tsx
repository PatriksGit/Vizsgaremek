/**
 * Regression test. The bug it guards against:
 * Kikapcsolás disappears once the player's 2FA is off, and the keyboard focus fell back to the top of the page with it.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { confirmButton, ok, playerLoaded, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import '@/test/toastMock'

function backend() {
  let on = true
  return renderPlayerPage({
    'GET /management/players/Steve': () => ok({ ...STEVE, two_factor_enabled: on }),
    'DELETE /management/players/Steve/two-factor': () => {
      on = false
      return ok({ ...STEVE, two_factor_enabled: false })
    },
  })
}

async function switchOff() {
  fireEvent.click(screen.getByRole('button', { name: 'Kikapcsolás' }))
  fireEvent.click(await confirmButton('Kikapcsolás'))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await settle(50)
}

it('after the switch-off the keyboard stays in the Fiók card', async () => {
  backend()
  await playerLoaded()
  screen.getByRole('button', { name: 'Kikapcsolás' }).focus()
  await switchOff()
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Módosítás: e-mail' })))
})

it('control: opening the page moves no focus', async () => {
  backend()
  await playerLoaded()
  await settle(50)
  expect(document.activeElement).toBe(document.body)
})
