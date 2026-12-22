/**
 * Regression test. The bug it guards against:
 * the manager confirms the delete and goes Back before the answer: a delete that failed says nothing (Mentés, an
 * upload and Létrehozás all still toast after leaving).
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useNavigate } from 'react-router'
import { expect, it } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

/** Stands for the browser's own Back button, which the open dialog cannot lock. */
function BrowserBack() {
  const navigate = useNavigate()
  return <button onClick={() => void navigate(-1)}>Böngésző: vissza</button>
}

async function failedDelete(back: boolean) {
  let release: () => void = () => {}
  const calls = installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'DELETE /management/ranks/archmage': () =>
      new Promise<Reply>((resolve) => {
        release = () => resolve({ status: 503, data: { message: 'A LuckPerms most nem érhető el.', code: 'luckperms' } })
      }),
  })
  renderRankPages({ at: ['/management/gazdasag', '/management/gazdasag/rangok/archmage'], beside: <BrowserBack /> })
  fireEvent.click(await screen.findByRole('button', { name: 'Rang törlése' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Törlés' }))
  await waitFor(() => expect(calls).toContain('DELETE /management/ranks/archmage'))
  if (back) {
    fireEvent.click(screen.getByText('Böngésző: vissza'))
    await screen.findByRole('heading', { name: 'Rangok listája' })
  }
  await act(async () => release())
  await settle(20)
  return toastMock.error.mock.calls.map(([text]) => text as string)
}

it('a delete that failed after Back still says so', async () => {
  expect(await failedDelete(true)).toEqual(['A LuckPerms most nem érhető el.'])
})

it('staying on the page shows the failure', async () => {
  expect(await failedDelete(false)).toEqual(['A LuckPerms most nem érhető el.'])
})
