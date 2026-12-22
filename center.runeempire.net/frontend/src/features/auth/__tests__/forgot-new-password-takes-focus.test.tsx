/**
 * The forgotten password panel's new password step became its own
 * component (ForgotNewPasswordStep), and the keyboard moved from the parent's focus request to the step's mount
 * effect. No test pinned that focus move, so this one does: a verified code gives "Új jelszó" the keyboard.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'

import { ForgotPasswordForm } from '@/features/auth/ForgotPasswordForm'
import { reachNewPassword, resetCodeSent } from '@/test/authForms'
import { installFakeBackend } from '@/test/fakeBackend'

it('after the code checks out, the focus is in "Új jelszó"', async () => {
  installFakeBackend({
    'POST /auth/password/forgot': () => resetCodeSent(),
    'POST /auth/password/forgot/verify': () => ({ status: 200, data: { data: { two_factor_required: false } } }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const password = await reachNewPassword()
  await waitFor(() => expect(document.activeElement).toBe(password))
})
