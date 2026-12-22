/**
 * Regression test. The bug it guards against:
 * the GIF and the prefix upload at the same time. The GIF's answer, written before the prefix was stored,
 * arrives last and takes the stored prefix off the page. Ten forced rounds.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

// jsdom has no canvas: the prefix needs no trim here.
vi.mock('@/features/management/ranks/trimTransparent', () => ({ trimmedPng: async (file: File) => file }))

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Both images uploaded at once; answers whether the page shows both stored images at the end. */
async function bothShown(gifAnswersLast: boolean) {
  let stored = RANK
  const release: Record<string, () => void> = {}
  // The write happens when the request arrives; its answer holds the rank as it was then, and waits.
  const upload = (part: 'gif' | 'prefix', url: string) => () => {
    stored = { ...stored, [`${part}_url`]: url }
    const reply = { status: 200, data: { data: stored } }
    return new Promise<Reply>((resolve) => (release[part] = () => resolve(reply)))
  }
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: stored } }),
    'POST /management/ranks/archmage/gif': upload('gif', '/new.gif'),
    'POST /management/ranks/archmage/prefix': upload('prefix', '/new.png'),
  })
  renderRankPages()
  fireEvent.change(await screen.findByLabelText('GIF fájl'), {
    target: { files: [new File([new Uint8Array(9)], 'new.gif', { type: 'image/gif' })] },
  })
  await waitFor(() => expect(release.gif).toBeDefined())
  fireEvent.change(screen.getByLabelText('Prefix kép fájl'), {
    target: { files: [new File([new Uint8Array(PNG_SIGNATURE)], 'new.png', { type: 'image/png' })] },
  })
  await waitFor(() => expect(release.prefix).toBeDefined())
  for (const part of gifAnswersLast ? ['prefix', 'gif'] : ['gif', 'prefix']) {
    await act(async () => release[part]())
    const text = part === 'gif' ? 'GIF feltöltve.' : 'Prefix kép feltöltve.'
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith(text))
  }
  await settle(20)
  expect(stored).toMatchObject({ gif_url: '/new.gif', prefix_url: '/new.png' })
  const shown = screen.queryByAltText('Archmage GIF') !== null && screen.queryByAltText('Archmage prefix kép') !== null
  cleanup()
  vi.clearAllMocks()
  return shown
}

async function tenRounds(gifAnswersLast: boolean) {
  let good = 0
  for (let round = 0; round < 10; round += 1) if (await bothShown(gifAnswersLast)) good += 1
  return good
}

it('the GIF answering last does not take the new prefix off the page', async () => {
  expect(await tenRounds(true)).toBe(10)
}, 20_000)

it('the prefix answering last shows both too', async () => {
  expect(await tenRounds(false)).toBe(10)
}, 20_000)
