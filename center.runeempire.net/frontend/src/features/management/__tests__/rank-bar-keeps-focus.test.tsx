/**
 * Regression test. The bug it guards against:
 * Mentés and Elvetés got the `disabled` attribute under the keyboard focus (while the save runs, and once nothing is
 * left to take back), and the browser dropped the focus onto the page.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { RANK as STORED, renderRankPages } from '@/test/managementRankPages'

const RANK = { ...STORED, group: 'sage', name: 'Sage' }

/** The edit page with a changed name, its save never answered; gives back the requests made. */
async function renderChanged() {
  const calls = installFakeBackend({
    'GET /management/ranks/sage': () => ({ status: 200, data: { data: RANK } }),
    'PUT /management/ranks/sage': () => new Promise(() => {}),
  })
  renderRankPages({ at: ['/management/gazdasag/rangok/sage'] })
  fireEvent.change(await screen.findByLabelText('Név'), { target: { value: 'Sage II' } })
  return calls
}

const button = (name: RegExp) => screen.getByRole('button', { name })

/** A browser takes the focus from a button that gets the `disabled` attribute (jsdom does not, so the attribute is asked). */
const losesFocus = (name: RegExp) => button(name).hasAttribute('disabled')

it('Mentés keeps the focus while it saves, and pressing it again does nothing', async () => {
  const calls = await renderChanged()
  fireEvent.click(button(/^Mentés/))
  await waitFor(() => expect(button(/^Mentés/).textContent).toBe('Mentés…'))

  expect(losesFocus(/^Mentés/)).toBe(false)
  expect(button(/^Mentés/).getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(button(/^Mentés/))
  expect(calls.filter((call) => call.startsWith('PUT'))).toHaveLength(1)
})

it('Elvetés keeps the focus once nothing is left to take back', async () => {
  await renderChanged()
  fireEvent.click(button(/^Elvetés/))
  await waitFor(() => expect((screen.getByLabelText('Név') as HTMLInputElement).value).toBe('Sage'))

  expect(losesFocus(/^Elvetés/)).toBe(false)
  expect(button(/^Elvetés/).getAttribute('aria-disabled')).toBe('true')
})

it('neither is off while it can be pressed', async () => {
  await renderChanged()
  for (const name of [/^Mentés/, /^Elvetés/]) {
    expect(losesFocus(name)).toBe(false)
    expect(button(name).getAttribute('aria-disabled')).not.toBe('true')
  }
})
