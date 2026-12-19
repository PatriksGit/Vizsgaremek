/**
 * Regression test (review 2026-12-18, A3-4). The bug it guards against:
 * "A két jelszó nem egyezik." stays under the second password field after the FIRST one was corrected, so the page
 * says two equal passwords differ.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { PasswordRow } from '@/features/account/PasswordRow'
import { ForgotNewPasswordStep } from '@/features/auth/ForgotNewPasswordStep'
import { RegisterForm } from '@/features/auth/RegisterForm'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const DIFFER = 'A két jelszó nem egyezik.'

beforeAll(stubBrowserApis)
afterEach(cleanup)

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

function open(form: ReactNode) {
  installFakeBackend({})
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{form}</MemoryRouter>
    </QueryClientProvider>,
  )
}

const forms = [
  {
    name: 'registration',
    first: 'Jelszó',
    again: 'Jelszó újra',
    submit: 'Kód küldése',
    start: () => {
      open(<RegisterForm />)
      type('Játékosnév', 'Steve_01')
      type('E-mail cím', 'steve@example.com')
      for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    },
  },
  {
    name: 'forgotten password',
    first: 'Új jelszó',
    again: 'Új jelszó újra',
    submit: 'Jelszó mentése',
    start: () => open(<ForgotNewPasswordStep twoFactorRequired={false} onDone={() => {}} onExpired={() => {}} />),
  },
  {
    name: 'password change',
    first: 'Új jelszó',
    again: 'Új jelszó újra',
    submit: 'Mentés',
    start: () => {
      open(<PasswordRow username="Steve_01" />)
      press('Jelszó módosítása')
      type('Jelenlegi jelszó', 'regi-jelszo-2026')
    },
  },
]

describe.each(forms)('$name', ({ first, again, submit, start }) => {
  async function submitDifferent() {
    start()
    type(first, 'jelszo-2062')
    type(again, 'jelszo-2026')
    press(submit)
    await screen.findByText(DIFFER)
  }
  const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)))

  it('the first field corrected, nothing says they differ', async () => {
    await submitDifferent()
    type(first, 'jelszo-2026')
    await settled()
    expect(screen.queryByText(DIFFER)).toBeNull()
  })

  it('the second field corrected, nothing says they differ', async () => {
    await submitDifferent()
    type(again, 'jelszo-2062')
    await settled()
    expect(screen.queryByText(DIFFER)).toBeNull()
  })
})
