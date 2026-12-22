/**
 * Regression test. The bug it guards against:
 * "Rang törlése" stands in two places (the bar from md, its own block on a phone), each with its own confirm. A phone
 * turned on its side crosses md: the open confirm vanished, and a delete on its way left the manager on the deleted
 * rank's page.
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { toastMock } from '@/test/toastMock'

const listeners = new Set<() => void>()
let phone = true

beforeEach(() => {
  phone = true
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return phone && query.startsWith('(width <')
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  listeners.clear()
})

/** The phone turned on its side: wider than md. */
function turn() {
  act(() => {
    phone = false
    for (const listener of [...listeners]) listener()
  })
}

async function openConfirm() {
  let release: () => void = () => {}
  const calls = installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'DELETE /management/ranks/archmage': () =>
      new Promise<Reply>((resolve) => {
        release = () => resolve({ status: 204 })
      }),
  })
  renderRankPages()
  fireEvent.click(await screen.findByRole('button', { name: 'Rang törlése' }))
  await screen.findByRole('alertdialog')
  return { calls, release: () => act(async () => release()) }
}

async function deleteRank(turned: boolean) {
  const { calls, release } = await openConfirm()
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Törlés' }))
  await waitFor(() => expect(calls).toContain('DELETE /management/ranks/archmage'))
  if (turned) turn()
  await release()
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang törölve.'))
}

it('repro: a phone turned while the delete is on its way still goes back to the list', async () => {
  await deleteRank(true)
  expect(screen.queryByRole('heading', { name: 'Rangok listája' })).not.toBeNull()
})

it('repro: a phone turned while the confirm is open keeps it open', async () => {
  await openConfirm()
  turn()
  expect(screen.queryByRole('alertdialog')).not.toBeNull()
})

it('control: a delete without turning the phone goes back to the list', async () => {
  await deleteRank(false)
  expect(screen.queryByRole('heading', { name: 'Rangok listája' })).not.toBeNull()
})
