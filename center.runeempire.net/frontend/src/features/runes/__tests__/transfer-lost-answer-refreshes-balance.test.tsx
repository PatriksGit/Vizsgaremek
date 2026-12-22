/**
 * A transfer whose answer is lost may have gone, so the balance is asked for again: with the old one on the page the
 * player would believe that nothing was sent.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { TransferPage } from '@/features/runes/TransferPage'
import { installFakeBackend } from '@/test/fakeBackend'
import { account } from '@/test/shopper'


it('after a lost answer the page shows the balance the server has now', async () => {
  let runes = 1000
  document.cookie = 'XSRF-TOKEN=x'
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /players': () => ({ status: 200, data: { data: [{ name: 'Steve' }], meta: { more: 0 } } }),
    'POST /me/rune-transfers': () => {
      runes -= 300
      return { status: 504 }
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <TransferPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText(/^1000 rúna$/)
  const box = screen.getByRole('combobox', { name: 'Kinek küldesz?' })
  fireEvent.focus(box)
  fireEvent.input(box, { target: { value: 'ste' }, inputType: 'insertText' })
  fireEvent.click(await screen.findByRole('option', { name: 'Steve' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Mennyit?' }), { target: { value: '300' } })
  fireEvent.click(screen.getByRole('button', { name: 'Küldés' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Igen' }))

  expect(await screen.findByText(/^700 rúna$/)).toBeTruthy()
})
