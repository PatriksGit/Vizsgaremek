import type { UseMutationResult } from '@tanstack/react-query'

import { http } from '@/lib/api'
import { postData } from '@/lib/resource'

/*
 * The Beállítások page's calls: only features/account uses them (review 2026-11-23 AUTH-S2).
 * Each goes through useMutation in its caller, so a 401 forgets the account (src/queryClient.ts).
 */

/**
 * Changes the logged-in player's password. This browser stays logged in (under a
 * new session id); every other session of the account ends on its next request.
 */
export async function changePassword(request: { currentPassword: string; password: string; passwordConfirmation: string }): Promise<void> {
  await http.put('/auth/password', {
    current_password: request.currentPassword,
    password: request.password,
    password_confirmation: request.passwordConfirmation,
  })
}

/** A 2FA secret to switch on, kept on the server until a code from the app confirms it. */
export type TwoFactorSetup = { secret: string; otpauthUrl: string }

/** The ask for that secret, as the setup popup hands it to its steps. */
export type TwoFactorSetupRequest = UseMutationResult<TwoFactorSetup, unknown, void>

export async function startTwoFactorSetup(): Promise<TwoFactorSetup> {
  const setup = await postData<{ secret: string; otpauth_url: string }>('/auth/two-factor/setup')
  return { secret: setup.secret, otpauthUrl: setup.otpauth_url }
}

/** Switching 2FA on asks the current password too (owner, 2026-11-30): an open session alone must not do it. */
export async function enableTwoFactor({ code, password }: { code: string; password: string }): Promise<void> {
  await http.post('/auth/two-factor/enable', { current_password: password, code })
}

export async function disableTwoFactor(code: string): Promise<void> {
  await http.post('/auth/two-factor/disable', { code })
}
