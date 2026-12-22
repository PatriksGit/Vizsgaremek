/**
 * Regression test. The bug it guards against:
 * the % field has no name, so after the save's answer it does not get the focus back and the
 * second typed digit goes nowhere: the price is filled from 1 %, not from 15 %.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK as STORED, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

const RANK = { ...STORED, prices: [{ days: 30, runes: 500 }, { days: 90, runes: 1300 }] }
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const PERCENT = '2. időtartam kedvezménye'

/** A key typed where the focus is, as a browser does it: nothing happens outside a field. */
function key(digit: string) {
  const at = document.activeElement
  if (at instanceof HTMLInputElement) fireEvent.change(at, { target: { value: at.value + digit } })
}

/** Saves and types 15 % on the 90-day row, the answer landing between the digits or after both; answers its price. */
async function priceFor15Percent(betweenTheDigits: boolean) {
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
  const answerLands = async () => {
    await act(async () => release())
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
    await screen.findByRole('button', { name: 'Mentés' })
    await settle(20)
  }

  act(() => input(PERCENT).focus())
  fireEvent.change(input(PERCENT), { target: { value: '' } })
  key('1')
  if (betweenTheDigits) await answerLands()
  key('5')
  if (!betweenTheDigits) await answerLands()
  return input('2. időtartam ára rúnában').value
}

it("a % typed while the save's answer arrives keeps its second digit", async () => {
  expect(await priceFor15Percent(true)).toBe('1275')
})

it('a % typed before the answer fills the same price', async () => {
  expect(await priceFor15Percent(false)).toBe('1275')
})
