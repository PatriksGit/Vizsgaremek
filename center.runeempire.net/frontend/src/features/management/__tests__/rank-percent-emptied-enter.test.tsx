/**
 * Regression test. The bug it guards against:
 * the % field emptied with Backspace passes through "1", which fills the 1 % price; Enter there saves that
 * price, because the stored one only comes back when the field is left.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { RANK as STORED, renderRankPages } from '@/test/managementRankPages'
import { toastMock } from '@/test/toastMock'

const RANK = { ...STORED, prices: [{ days: 30, runes: 500 }, { days: 90, runes: 1300 }] }

/** Two Backspaces in the 90-day row's % field (13), then the save: with Enter in the field, or after leaving it. */
async function savedPrice(leaveFirst: boolean) {
  let stored = RANK
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'PUT /management/ranks/archmage': (config) => {
      stored = { ...stored, prices: (JSON.parse(config.data as string) as Pick<typeof RANK, 'prices'>).prices }
      return { status: 200, data: { data: stored } }
    },
  })
  renderRankPages()
  const percent = (await screen.findByLabelText('2. időtartam kedvezménye')) as HTMLInputElement
  expect(percent.value).toBe('13')
  act(() => percent.focus())
  fireEvent.change(percent, { target: { value: '1' } })
  fireEvent.change(percent, { target: { value: '' } })
  if (leaveFirst) act(() => percent.blur())
  fireEvent.submit(percent.closest('form')!)
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  return stored.prices[1].runes
}

it('Enter in an emptied % field saves the stored price', async () => {
  expect(await savedPrice(false)).toBe(1300)
})

it('leaving the emptied field first saves it too', async () => {
  expect(await savedPrice(true)).toBe(1300)
})
