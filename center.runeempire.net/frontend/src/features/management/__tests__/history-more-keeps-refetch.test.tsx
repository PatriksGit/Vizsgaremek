/**
 * Regression test. The bug it guards against:
 * "Több" pressed while Előzmények is asked again after a staff action cancels that refetch: the new entry does
 * not appear.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import type { ManagementAction } from '@/features/management/log/logApi'
import type { Reply } from '@/test/fakeBackend'
import { askRuneChange, confirmButton, held, ok, playerLoaded, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import '@/test/toastMock'

const action = (id: number): ManagementAction => ({
  id,
  action: 'runes_changed',
  manager: { name: 'Boss', email: 'boss@example.com' },
  target: { name: 'Steve', type: 'player' },
  old_value: null,
  new_value: `+${id} · Event`,
  created_at: '2026-11-26T09:00:00Z',
})
const page = (ids: number[], next: string | null): Reply => ({ status: 200, data: { data: ids.map(action), meta: { next_cursor: next } } })

async function changeThenMore(during: boolean) {
  const refetch = held()
  let firstPages = 0
  renderPlayerPage({
    'POST /management/players/Steve/runes': () => ok({ ...STEVE, runes: 12503 }),
    'GET /management/actions': (config) => {
      if ((config.params as { cursor?: string }).cursor) return page([1], null)
      return ++firstPages === 1 ? page([2], 'older') : refetch.reply
    },
  })
  await playerLoaded()
  await screen.findByText('+2 · Event')
  await askRuneChange('Jóváírás', '3')
  fireEvent.click(await confirmButton('Jóváírás'))
  await waitFor(() => expect(firstPages).toBe(2))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  if (during) fireEvent.click(screen.getByRole('button', { name: 'Több' }))
  await settle(50)
  refetch.release(page([3, 2], 'older'))
  await settle(50)
  const more = screen.queryByRole('button', { name: 'Több' })
  if (more) fireEvent.click(more)
  await settle(50)
}

it('"Több" during a refetch does not lose the new entry', async () => {
  await changeThenMore(true)
  expect(screen.queryByText('+3 · Event')).not.toBeNull()
})

it('"Több" after the refetch shows it', async () => {
  await changeThenMore(false)
  expect(screen.queryByText('+3 · Event')).not.toBeNull()
})
