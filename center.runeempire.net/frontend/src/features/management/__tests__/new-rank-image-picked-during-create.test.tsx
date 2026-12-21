/**
 * Regression test. The bug it guards against:
 * an image picked on the create page while "Létrehozás…" is on its way shows in its tile, but the rank is made
 * without it, and the page moves on with "Rang létrehozva.".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, expect, it } from 'vitest'

import { ManagementNewRankPage } from '@/features/management/ranks/ManagementNewRankPage'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { toastMock } from '@/test/toastMock'

beforeAll(() => {
  URL.createObjectURL = ((file: File) => `blob:${file.name}`) as unknown as typeof URL.createObjectURL
  URL.revokeObjectURL = () => {}
})

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

/** Picks the GIF through its button, as a user can: a disabled button opens no file picker. Answers whether it was taken. */
function pickGif() {
  const button = screen.getByRole('button', { name: 'GIF kiválasztása' }) as HTMLButtonElement
  if (button.disabled) return false
  fireEvent.change(screen.getByLabelText('GIF fájl'), {
    target: { files: [new File([new Uint8Array(9)], 'banner.gif', { type: 'image/gif' })] },
  })
  return true
}

/** Creates a rank, picking its GIF before or during the request; was a pick taken that the made rank does not have? */
async function create(pickDuring: boolean) {
  let sent: FormData | undefined
  let release: () => void = () => {}
  installFakeBackend({
    'POST /management/ranks': (config) => {
      sent = config.data as FormData
      return new Promise<Reply>((resolve) => {
        release = () =>
          resolve({
            status: 201,
            data: {
              data: {
                group: 'vip',
                name: 'Vip',
                details: 'Repülés',
                gif_url: null,
                prefix_url: null,
                prices: [{ days: 30, runes: 500 }],
                season_ends_at: null,
                color: null,
                weight: null,
                season_ends_on: null,
                own_color: null,
                luckperms_color: null,
                holders: 0,
              },
            },
          })
      })
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/management/gazdasag/uj-rang']}>
        <Routes>
          <Route path="management/gazdasag/uj-rang" element={<ManagementNewRankPage />} />
          <Route path="management/gazdasag/rangok/:group" element={<h1>Az új rang lapja</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  type('Név', 'Vip')
  type('LuckPerms csoport', 'vip')
  type('1. időtartam ára rúnában', '500')
  type('2. időtartam ára rúnában', '1300')
  type('Leírás', 'Repülés')

  let taken = false
  if (!pickDuring) {
    taken = pickGif()
    await screen.findByText('banner.gif')
  }
  fireEvent.click(screen.getByRole('button', { name: 'Létrehozás' }))
  await screen.findByRole('button', { name: 'Létrehozás…' })
  await waitFor(() => expect(sent).toBeTruthy())
  if (pickDuring) {
    taken = pickGif()
    if (taken) await screen.findByText('banner.gif')
  }
  await act(async () => release())
  await screen.findByRole('heading', { name: 'Az új rang lapja' })
  expect(toastMock.success).toHaveBeenCalledWith('Rang létrehozva.')
  return { pickedButLost: taken && !sent!.has('gif') }
}

it('a GIF taken during the create is not dropped without a word', async () => {
  expect(await create(true)).toEqual({ pickedButLost: false })
})

it('a GIF picked before the create is sent', async () => {
  expect(await create(false)).toEqual({ pickedButLost: false })
})
