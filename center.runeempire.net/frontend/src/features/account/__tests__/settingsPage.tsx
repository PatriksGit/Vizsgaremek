import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

import { AccountPage } from '@/features/account/AccountPage'
import { ACCOUNT } from '@/test/account'
import { openApp } from '@/test/app'
import type { Handler } from '@/test/fakeBackend'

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

/** The whole app on Beállítások over these answers, the password form open: for what happens beyond the page. */
export async function openPasswordFormInApp(routes: Record<string, Handler>) {
  await openApp({ 'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }), ...routes }, '/beallitasok')
  fireEvent.click(await screen.findByRole('button', { name: 'Jelszó módosítása' }))
}

export const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

/** Fills the open password form and presses Mentés. */
export function fillAndSave(current = 'regi-jelszo', next = 'uj-jelszo-1') {
  type('Jelenlegi jelszó', current)
  type('Új jelszó', next)
  type('Új jelszó újra', next)
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
}

/** Opens the password form and saves a change: it is on its way when this resolves. */
export async function openAndSavePassword() {
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  fillAndSave()
  await screen.findByRole('button', { name: 'Mentés…' })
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
