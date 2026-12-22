/**
 * Regression test. The bug it guards against:
 * another manager's new price reaches the open editor (a refetch on focus), but the form keeps the old one
 * without a word, and the next save of another field writes the old price back over it.
 */
import { focusManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { toastMock } from '@/test/toastMock'

afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
})

/** The other manager sets 900 runes before or after this page opened; here only the description is saved. */
async function priceAfterSavingTheDescription(changedWhileOpen: boolean) {
  const changed = { ...RANK, name: 'Archmage II', prices: [{ days: 30, runes: 900 }] }
  let stored = changedWhileOpen ? RANK : changed
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'PUT /management/ranks/archmage': (config) => {
      const body = JSON.parse(config.data as string) as Pick<typeof RANK, 'name' | 'details' | 'prices'>
      stored = { ...stored, name: body.name, details: body.details, prices: body.prices }
      return { status: 200, data: { data: stored } }
    },
  })
  renderRankPages()
  await screen.findByLabelText('Név')
  if (changedWhileOpen) {
    stored = changed
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
  }
  // The page has the new rank: its header already shows the new name.
  await screen.findByRole('heading', { name: 'Archmage II' })

  fireEvent.change(screen.getByLabelText('Leírás'), { target: { value: 'Repülés és teleport' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  expect(stored.details).toBe('Repülés és teleport')
  return stored.prices[0].runes
}

it("the next save does not write back over another manager's new price", async () => {
  expect(await priceAfterSavingTheDescription(true)).toBe(900)
})

it('a price that was there when the page opened survives the save', async () => {
  expect(await priceAfterSavingTheDescription(false)).toBe(900)
})
