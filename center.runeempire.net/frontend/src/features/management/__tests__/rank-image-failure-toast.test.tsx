/**
 * Regression test. The bug it guards against:
 * an image upload or removal that failed for a reason that is not about the image (a 503, a 429, a lost answer) wrote
 * its long sentence under the half-width tile and grew the card; Mentés and Létrehozás say the same failure in the
 * toast (owner, 2026-12-18: an error about no field is a toast, it must not distort the form).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { toastMock } from '@/test/toastMock'

/** Uploads a GIF that the backend answers with `reply`; what stands under the tile, and what the toast said. */
async function failedUpload(reply: Reply) {
  const calls = installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'POST /management/ranks/archmage/gif': () => reply,
  })
  renderRankPages()
  const file = new File([new Uint8Array(1024)], 'banner.gif', { type: 'image/gif' })
  fireEvent.change(await screen.findByLabelText('GIF fájl'), { target: { files: [file] } })
  await waitFor(() => expect(calls).toContain('POST /management/ranks/archmage/gif'))
  const tile = screen.getByRole('region', { name: 'GIF' })
  const pick = () => within(tile).getByRole('button', { name: 'GIF kiválasztása' }) as HTMLButtonElement
  await waitFor(() => expect(pick().disabled).toBe(false))
  return { under: within(tile).queryByRole('alert')?.textContent ?? null, toasts: toastMock.error.mock.calls.map(([text]) => text as string) }
}

it('repro: a failure that is not about the image is a toast, not a line under the tile', async () => {
  const said = await failedUpload({ status: 503, data: { message: 'A LuckPerms most nem érhető el.', code: 'luckperms' } })
  expect(said).toEqual({ under: null, toasts: ['A LuckPerms most nem érhető el.'] })
})

it("control: the backend's line about the image stands under its tile", async () => {
  const said = await failedUpload({
    status: 422,
    data: { message: 'x', code: 'validation_failed', errors: { gif: ['A GIF mérete nem megfelelő.'] } },
  })
  expect(said).toEqual({ under: 'A GIF mérete nem megfelelő.', toasts: [] })
})
