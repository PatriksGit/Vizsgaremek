/**
 * Regression test (review 2026-12-18, A3-6). The bug it guards against:
 * Belépés pressed without a connection says nothing and keeps the button locked; TanStack holds the request back and
 * sends it once the connection returns.
 */
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { LoginForm } from '@/features/auth/LoginForm'
import { queryClient } from '@/queryClient'
import { watchErrorToast } from '@/test/errorToast'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
  queryClient.clear()
})

/** Presses Belépés while no request can get through; answers the error toast's text. */
async function loginWithoutNetwork() {
  installFakeBackend({
    'POST /auth/login': () => {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK)
    },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <LoginForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const errorToast = watchErrorToast()
  fireEvent.change(screen.getByLabelText('Játékosnév'), { target: { value: 'Steve_01' } })
  fireEvent.change(screen.getByLabelText('Jelszó'), { target: { value: 'titkos-jelszo' } })
  fireEvent.click(screen.getByRole('button', { name: 'Belépés' }))
  return errorToast()
}

const NO_CONNECTION = 'Nem sikerült elérni a szervert. Ellenőrizd az internetkapcsolatod.'

it('the browser knows it is offline: the player is told', async () => {
  // What TanStack does on the browser's own "offline" event.
  onlineManager.setOnline(false)
  expect(await loginWithoutNetwork()).toBe(NO_CONNECTION)
})

it('the browser thinks it is online but nothing gets through: the player is told', async () => {
  expect(await loginWithoutNetwork()).toBe(NO_CONNECTION)
})
