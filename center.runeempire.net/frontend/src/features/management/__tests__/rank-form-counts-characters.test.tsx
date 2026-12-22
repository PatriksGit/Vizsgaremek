/**
 * Regression test. The bug it guards against:
 * the rank form counts a name's (and the details') length in UTF-16 units, the backend (Laravel max:64 =
 * mb_strlen) in characters. A 40-character name with emoji (80 units) is refused in the browser with "Név legfeljebb
 * 64 karakter lehet." although the backend takes it: the rank cannot be saved at all.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { toastMock } from '@/test/toastMock'

function renderPage() {
  const sent: Array<{ name: string }> = []
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'PUT /management/ranks/archmage': (config): Reply => {
      const body = JSON.parse(config.data as string) as { name: string }
      sent.push(body)
      // The backend's own rule: Laravel's max:64 counts characters (mb_strlen).
      if ([...body.name].length > 64) {
        return { status: 422, data: { message: 'x', errors: { name: ['Név legfeljebb 64 karakter lehet.'] } } }
      }
      return { status: 200, data: { data: { ...RANK, name: body.name } } }
    },
  })
  renderRankPages()
  return sent
}

async function saveName(name: string) {
  const sent = renderPage()
  fireEvent.change(await screen.findByLabelText('Név'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: /^Mentés/ }))
  await waitFor(() => expect(sent.length > 0 || screen.queryByText('Név legfeljebb 64 karakter lehet.') !== null).toBe(true))
  return sent
}

it('repro: a 40-character name with emoji is saved', async () => {
  // 40 characters as the backend counts them (40 emoji = 80 UTF-16 units).
  const name = '🔥'.repeat(40)
  const sent = await saveName(name)

  // The harm: the browser refuses a name the backend accepts, so the rank cannot be saved.
  expect(screen.queryByText('Név legfeljebb 64 karakter lehet.')).toBeNull()
  expect(sent).toEqual([expect.objectContaining({ name })])
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
})

it('control: the same path without the trigger', async () => {
  // 40 plain letters: the same character count, one UTF-16 unit each.
  const name = 'A'.repeat(40)
  const sent = await saveName(name)

  expect(sent).toEqual([expect.objectContaining({ name })])
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
})
