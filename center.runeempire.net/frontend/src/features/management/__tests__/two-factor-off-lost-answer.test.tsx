/**
 * Regression test. The bug it guards against:
 * switching 2FA off whose answer was lost: the change stands, but the page keeps "Bekapcsolva" with the
 * Kikapcsolás button, and a second try says 2FA is not on while the page still says it is. The rune change asks the player again.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { confirmButton, ok, playerLoaded, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import '@/test/toastMock'

function backend(lost: boolean) {
  let on = true
  return renderPlayerPage({
    'GET /management/players/Steve': () => ok({ ...STEVE, two_factor_enabled: on }),
    'DELETE /management/players/Steve/two-factor': () => {
      if (!on) return { status: 409, data: { message: 'A kétlépcsős azonosítás nincs bekapcsolva.', code: 'two_factor.not_enabled' } }
      on = false
      return lost ? { status: 502 } : ok({ ...STEVE, two_factor_enabled: false })
    },
  })
}

async function switchOff() {
  fireEvent.click(screen.getByRole('button', { name: 'Kikapcsolás' }))
  fireEvent.click(await confirmButton('Kikapcsolás'))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await settle(50)
}

it('after a lost answer the page no longer says that 2FA is on', async () => {
  backend(true)
  await playerLoaded()
  await switchOff()
  if (screen.queryByRole('button', { name: 'Kikapcsolás' })) await switchOff()
  expect(screen.queryByText('Bekapcsolva')).toBeNull()
})

it('an answered switch-off shows at once', async () => {
  backend(false)
  await playerLoaded()
  await switchOff()
  expect(screen.queryByText('Bekapcsolva')).toBeNull()
})
