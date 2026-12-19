import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

import { AccountPage } from '@/features/account/AccountPage'

/** The player of the Beállítások tests; a test that needs 2FA on spreads it. */
export const ACCOUNT = {
  uuid: 'u-1',
  username: 'steve_01',
  display_name: 'Steve_01',
  email: 'steve@example.com',
  two_factor_enabled: false,
  can_manage: false,
  registered_at: '2026-01-01T00:00:00Z',
}

/** Shows Beállítások to this player, over the fake backend the test has installed. */
export function renderSettings(account: object = ACCOUNT) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(['account'], account)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AccountPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}

/** The 2FA row, found only while no popup covers the page. */
export const twoFactorCard = () => within(screen.getByRole('region', { name: 'Kétlépcsős azonosítás' }))

export const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'

/** Through the 2FA setup to its last step, the password and a code typed: the code is on its way when this resolves. */
export async function openSetupAndTypeCode() {
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Bekapcsolás' }))
  const dialog = await screen.findByRole('dialog', { name: 'Kétlépcsős azonosítás bekapcsolása' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  await within(dialog).findByText('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tovább' }))
  fireEvent.change(within(dialog).getByLabelText('Jelenlegi jelszó'), { target: { value: 'titkos-jelszo' } })
  fireEvent.change(within(dialog).getByLabelText('Kód az alkalmazásból'), { target: { value: '123456' } })
  await within(dialog).findByRole('button', { name: 'Bekapcsolás…' })
  return dialog
}
