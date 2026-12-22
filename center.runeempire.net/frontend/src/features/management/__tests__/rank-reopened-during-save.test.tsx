/**
 * Regression test. The bug it guards against:
 * the rank page opened again while its own save is still on the way fills the form with the price from before the
 * save; the next Mentés (of something else) writes that old price back over the saved one.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { Link } from 'react-router'
import { expect, it } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement

/** 500 -> 900 saved, out to the list and back, then only the name is changed and saved; answers the stored price. */
async function storedPriceAfterTwoSaves(returnDuringSave: boolean) {
  let stored = RANK
  let puts = 0
  let commit: () => void = () => {}
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'PUT /management/ranks/archmage': (config) => {
      puts += 1
      const body = JSON.parse(config.data as string) as Partial<typeof RANK>
      const write = (): Reply => {
        stored = { ...stored, name: body.name!, prices: body.prices! }
        return { status: 200, data: { data: stored } }
      }
      // The first save is slow: it commits when released.
      return puts === 1 ? new Promise<Reply>((resolve) => (commit = () => resolve(write()))) : write()
    },
  })
  renderRankPages({ beside: <Link to="/management/gazdasag/rangok/archmage">Szerkesztés</Link> })
  await screen.findByLabelText('Név')
  fireEvent.change(input('1. időtartam ára rúnában'), { target: { value: '900' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })
  const saved = () => waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))

  if (!returnDuringSave) {
    await act(async () => commit())
    await saved()
  }
  fireEvent.click(screen.getByRole('link', { name: 'Gazdaság' }))
  await screen.findByRole('heading', { name: 'Rangok listája' })
  fireEvent.click(screen.getByRole('link', { name: 'Szerkesztés' }))
  await settle(20)
  if (returnDuringSave) {
    await act(async () => commit())
    await saved()
  }

  // The form opened again waits for the save: it must not show the price from before it.
  await screen.findByLabelText('Név')
  expect(input('1. időtartam ára rúnában').value).toBe('900')
  fireEvent.change(input('Név'), { target: { value: 'Archmage II' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await waitFor(() => expect(stored.name).toBe('Archmage II'))
  return stored.prices[0].runes
}

it('a return during the save does not write the old price back with the next one', async () => {
  expect(await storedPriceAfterTwoSaves(true)).toBe(900)
})

it('the same steps, returning after the save answered', async () => {
  expect(await storedPriceAfterTwoSaves(false)).toBe(900)
})
