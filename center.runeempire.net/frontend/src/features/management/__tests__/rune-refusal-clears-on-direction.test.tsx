/**
 * Regression test. The bug it guards against:
 * "Nincs ennyi rúnája." stays under the amount after the manager switches the refused debit to a credit.
 */
import { fireEvent, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { askRuneChange, confirmButton, playerLoaded, renderPlayerPage } from '@/test/managementPlayer'
import '@/test/toastMock'

it('switching a refused debit to a credit takes the refusal away', async () => {
  renderPlayerPage()
  await playerLoaded()
  const popup = await askRuneChange('Levonás', '20000')
  expect(within(popup).getByText('Nincs ennyi rúnája.')).toBeTruthy()
  fireEvent.click(within(popup).getByRole('radio', { name: 'Jóváírás' }))
  expect(within(popup).queryByText('Nincs ennyi rúnája.')).toBeNull()
})

it('after the switch the credit goes on to its confirm', async () => {
  renderPlayerPage()
  await playerLoaded()
  const popup = await askRuneChange('Levonás', '20000')
  fireEvent.click(within(popup).getByRole('radio', { name: 'Jóváírás' }))
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  await confirmButton('Jóváírás')
  expect(within(popup).queryByText('Nincs ennyi rúnája.')).toBeNull()
})
