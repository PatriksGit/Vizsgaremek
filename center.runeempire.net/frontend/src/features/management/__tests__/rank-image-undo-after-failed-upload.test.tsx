/**
 * Regression test. The bug it guards against:
 * after a GIF is removed, an upload that fails (the undo's own, or a new file the server refuses) takes "Visszavonás"
 * away: nothing was put in the removed GIF's place, yet it can never be put back.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK as STORED, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'

type Toast = { text: string; id?: string; onAutoClose?: () => void; action?: { label: string; onClick: () => void } }
/** The toasts on the screen, as sonner keeps them: an id shows once, dismiss takes it away. */
const toasts = vi.hoisted(() => ({ up: [] as Toast[], errors: [] as string[], count: 0 }))
vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: {
    success: (text: string, options: Omit<Toast, 'text'> = {}) => {
      const id = options.id ?? `toast-${++toasts.count}`
      toasts.up = [...toasts.up.filter((toast) => toast.id !== id), { text, ...options, id }]
      return id
    },
    error: (text: string) => toasts.errors.push(text),
    dismiss: (id: string) => {
      toasts.up = toasts.up.filter((toast) => toast.id !== id)
    },
  },
}))

afterEach(() => {
  cleanup()
  toasts.up = []
  toasts.errors = []
  vi.unstubAllGlobals()
})

const RANK: typeof STORED = { ...STORED, gif_url: '/old.gif' }
const LINE = 'A GIF oldalai 64 és 2048 képpont közöttiek lehetnek.'
const REFUSED: Reply = { status: 422, data: { message: LINE, code: 'validation_failed', errors: { gif: [LINE] } } }
const DOWN: Reply = { status: 503, data: {} }

/** Opens the page and removes the GIF; the uploads answer `failures` first, then work. Gives back the stored address. */
async function removeGif(failures: Reply[]) {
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
    'POST /management/ranks/archmage/gif': (config) => {
      const failure = failures.shift()
      if (failure) return failure
      stored = { ...RANK, gif_url: `/${((config.data as FormData).get('gif') as File).name}` }
      return { status: 200, data: { data: stored } }
    },
  })
  renderRankPages()
  fireEvent.click(await screen.findByRole('button', { name: 'Eltávolítás: GIF' }))
  await waitFor(() => expect(toasts.up.map(({ text }) => text)).toContain('GIF eltávolítva.'))
  return () => stored.gif_url
}

/** Presses "Visszavonás" if it is up: sonner runs its action, then takes the toast away. */
async function pressUndo() {
  const undo = toasts.up.find(({ action }) => action?.label === 'Visszavonás')
  await act(async () => {
    undo?.action?.onClick()
    toasts.up = toasts.up.filter((toast) => toast !== undo)
  })
  await settle(20)
}

it('an undo whose upload fails can be pressed again', async () => {
  const stored = await removeGif([DOWN])
  await pressUndo()
  expect(toasts.errors).toHaveLength(1)
  await pressUndo()
  expect(stored()).toBe('/gif.gif')
})

it('a new file the server refuses leaves the undo of the removed GIF', async () => {
  const stored = await removeGif([REFUSED])
  fireEvent.change(screen.getByLabelText('GIF fájl'), {
    target: { files: [new File([new Uint8Array(9)], 'small.gif', { type: 'image/gif' })] },
  })
  await screen.findByText(LINE)
  await pressUndo()
  expect(stored()).toBe('/gif.gif')
})

it('an undo whose time is over does not come back with a later refusal', async () => {
  await removeGif([REFUSED])
  act(() => {
    toasts.up.find(({ action }) => action)?.onAutoClose?.()
    toasts.up = []
  })
  fireEvent.change(screen.getByLabelText('GIF fájl'), {
    target: { files: [new File([new Uint8Array(9)], 'small.gif', { type: 'image/gif' })] },
  })
  await screen.findByText(LINE)
  expect(toasts.up.some(({ action }) => action)).toBe(false)
})

it('an undo that works puts the GIF back, and is not offered again', async () => {
  const stored = await removeGif([])
  await pressUndo()
  expect(stored()).toBe('/gif.gif')
  expect(toasts.up.some(({ action }) => action)).toBe(false)
})
