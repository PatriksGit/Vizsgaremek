/**
 * The Fiók card's e-mail breaks after its @ first, so a long address on a phone reads
 * "kovacsmester.jatekos@" / "gmail.com", not "kovacsmester.jatekos@gm" / "ail.com" (wrap-anywhere alone broke it
 * wherever the line ended).
 */
import { screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ok, renderPlayerPage, STEVE } from '@/test/managementPlayer'

it('offers a line break right after the @ of the e-mail', async () => {
  renderPlayerPage({ 'GET /management/players/Steve': () => ok({ ...STEVE, email: 'kovacsmester.jatekos@gmail.com' }) })

  const card = (await screen.findByRole('heading', { level: 2, name: 'Fiók' })).closest('section') as HTMLElement
  const value = within(card).getByText('E-mail').closest('div')?.querySelector('span.font-semibold')
  expect(value?.textContent).toBe('kovacsmester.jatekos@gmail.com')
  expect(value?.innerHTML).toBe('kovacsmester.jatekos@<wbr>gmail.com')
})
