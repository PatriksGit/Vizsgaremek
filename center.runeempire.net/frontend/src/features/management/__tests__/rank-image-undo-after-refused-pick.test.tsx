/**
 * Regression test. The bug it guards against:
 * after a GIF is removed, a picked file the browser refuses (no request at all) takes the "Visszavonás" away, so
 * the removed GIF cannot be put back any more.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { RANK as STORED, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'

type Toast = { text: string; id?: string; action?: { label: string; onClick: () => void } }
/** The toasts on the screen, as sonner keeps them: an id shows once, dismiss takes it away. */
const toasts = vi.hoisted(() => ({ up: [] as Toast[] }))
vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: {
    success: (text: string, options: Omit<Toast, 'text'> = {}) => {
      toasts.up = [...toasts.up.filter(({ id }) => id === undefined || id !== options.id), { text, ...options }]
    },
    error: () => {},
    dismiss: (id: string) => {
      toasts.up = toasts.up.filter((toast) => toast.id !== id)
    },
  },
}))

afterEach(() => {
  cleanup()
  toasts.up = []
  vi.unstubAllGlobals()
})

const RANK: typeof STORED = { ...STORED, gif_url: '/old.gif' }

/** Removes the GIF, maybe picks a PNG by mistake, then presses "Visszavonás" if it is up; answers the stored address. */
async function storedGif(wrongPick: boolean) {
  let stored = RANK
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    headers: new Headers({ 'content-type': 'image/gif' }),
    blob: async () => new Blob([new Uint8Array(7)]),
  }))
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'DELETE /management/ranks/archmage/gif': () => {
      stored = { ...RANK, gif_url: null }
      return { status: 200, data: { data: stored } }
    },
    'POST /management/ranks/archmage/gif': () => {
      stored = { ...RANK, gif_url: '/restored.gif' }
      return { status: 200, data: { data: stored } }
    },
  })
  renderRankPages()
  fireEvent.click(await screen.findByRole('button', { name: 'Eltávolítás: GIF' }))
  await screen.findByRole('button', { name: 'GIF kiválasztása' })
  await waitFor(() => expect(toasts.up.map(({ text }) => text)).toContain('GIF eltávolítva.'))

  if (wrongPick) {
    fireEvent.change(screen.getByLabelText('GIF fájl'), {
      target: { files: [new File([new Uint8Array(9)], 'banner.png', { type: 'image/png' })] },
    })
    await screen.findByText('A banner csak GIF fájl lehet.')
  }
  const undo = toasts.up.find(({ action }) => action?.label === 'Visszavonás')
  await act(async () => undo?.action?.onClick())
  await settle(20)
  return stored.gif_url
}

it('a refused pick leaves the undo of the removed GIF in place', async () => {
  expect(await storedGif(true)).toBe('/restored.gif')
})

it('without the refused pick the undo puts the GIF back', async () => {
  expect(await storedGif(false)).toBe('/restored.gif')
})
