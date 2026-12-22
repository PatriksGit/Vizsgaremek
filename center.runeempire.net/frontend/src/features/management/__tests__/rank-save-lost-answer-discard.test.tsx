/**
 * Regression test. The bug it guards against:
 * the save is stored but its answer is lost (a 504). The page never asks what is stored, so Elvetés shows
 * the old price as the saved one while the shop sells for the mistyped one.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

const price = () => screen.getByLabelText('1. időtartam ára rúnában') as HTMLInputElement

/** The mistyped 5 is saved, the answer is a 504, then Elvetés: the price the page calls saved, and the stored one. */
async function shownAndStored(reachesTheServer: boolean) {
  let stored = RANK
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'PUT /management/ranks/archmage': (config) => {
      const body = JSON.parse(config.data as string) as Pick<typeof RANK, 'prices'>
      if (reachesTheServer) stored = { ...stored, prices: body.prices }
      return { status: 504 }
    },
  })
  renderRankPages()
  await screen.findByLabelText('Név')
  fireEvent.change(price(), { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await waitFor(() => expect(toastMock.error).toHaveBeenCalled())
  await settle(20)
  fireEvent.click(screen.getByRole('button', { name: 'Elvetés' }))
  await waitFor(() => expect(screen.queryByText('Nem mentett változások')).toBeNull())
  return { shown: Number(price().value), stored: stored.prices[0].runes }
}

it('after a lost answer Elvetés shows the price that is stored', async () => {
  const { shown, stored } = await shownAndStored(true)
  expect(shown).toBe(stored)
})

it('a save that never reached the server: Elvetés shows the old price', async () => {
  const { shown, stored } = await shownAndStored(false)
  expect(shown).toBe(stored)
})
