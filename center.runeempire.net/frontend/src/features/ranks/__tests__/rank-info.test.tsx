/** How ranks work, told in the rank shop (owner, 2026-12-19). */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { RankInfo } from '@/features/ranks/RankInfo'
import { stubBrowserApis } from '@/test/fakeBackend'

beforeAll(stubBrowserApis)
afterEach(cleanup)

it('opens from the balance bar and closes again', async () => {
  render(<RankInfo />)

  fireEvent.click(screen.getByRole('button', { name: 'Hogyan működnek?' }))
  const popup = await screen.findByRole('dialog', { name: 'Hogyan működnek a rangok?' })
  expect(popup.textContent).toContain('összesen 90 napig')
  expect(popup.textContent).toContain('Az örök rang nem jár le.')

  fireEvent.click(screen.getByRole('button', { name: 'Bezárás' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})
