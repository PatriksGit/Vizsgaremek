/**
 * Regression test. The bug it guards against:
 * an upload swaps the empty tile's button for the filled tile's, and the keyboard focus fell back to the top of the page
 * with it (in a browser also after a replaced image or a failed removal: the tile's buttons are disabled meanwhile).
 */
import { act, fireEvent, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'

/** Uploads a GIF into the empty tile, pressed by keyboard; `then` is where the manager goes meanwhile. Gives back the focused element. */
async function focusAfterUpload(then?: () => HTMLElement) {
  let stored = RANK
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'POST /management/ranks/archmage/gif': () => {
      stored = { ...RANK, gif_url: '/new.gif' }
      return { status: 200, data: { data: stored } }
    },
  })
  renderRankPages()
  const pick = await screen.findByRole('button', { name: 'GIF kiválasztása' })
  act(() => pick.focus())
  fireEvent.change(screen.getByLabelText('GIF fájl'), {
    target: { files: [new File([new Uint8Array(9)], 'new.gif', { type: 'image/gif' })] },
  })
  act(() => then?.().focus())
  await screen.findByRole('button', { name: 'Csere: GIF' })
  await settle(20)
  return document.activeElement
}

it('after an upload the focus is on the tile the image went into', async () => {
  expect(await focusAfterUpload()).toBe(screen.getByRole('button', { name: 'Csere: GIF' }))
})

it('an upload does not take the focus from a field typed in meanwhile', async () => {
  expect(await focusAfterUpload(() => screen.getByLabelText('Név'))).toBe(screen.getByLabelText('Név'))
})
