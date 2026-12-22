/**
 * Regression test. The bug it guards against:
 * a save's answer remounts the price rows, so the price field being typed in loses the focus and the rest of the
 * typed digits go nowhere.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK as STORED, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

const RANK = { ...STORED, prices: [{ days: 30, runes: 500 }, { days: 90, runes: 1300 }] }
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement

/** A key typed where the focus is, as a browser does it: nothing happens outside a field. */
function key(digit: string) {
  const at = document.activeElement
  if (at instanceof HTMLInputElement) fireEvent.change(at, { target: { value: at.value + digit } })
}

/** Saves, then types 1500 into `label`; the answer lands after the first two digits. */
async function typedAcrossTheAnswer(label: string) {
  let release: () => void = () => {}
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'PUT /management/ranks/archmage': () =>
      new Promise<Reply>((resolve) => (release = () => resolve({ status: 200, data: { data: RANK } }))),
  })
  renderRankPages()
  await screen.findByLabelText('Név')
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByRole('button', { name: 'Mentés…' })

  act(() => input(label).focus())
  fireEvent.change(input(label), { target: { value: '' } })
  key('1')
  key('5')
  await act(async () => release())
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  await screen.findByRole('button', { name: 'Mentés' })
  // A person's typing pace: the page has settled by the next key.
  await settle(20)
  key('0')
  key('0')
  return input(label).value
}

it('a price typed while the save answers arrives whole', async () => {
  expect(await typedAcrossTheAnswer('2. időtartam ára rúnában')).toBe('1500')
})

it('the name typed the same way', async () => {
  expect(await typedAcrossTheAnswer('Név')).toBe('1500')
})
