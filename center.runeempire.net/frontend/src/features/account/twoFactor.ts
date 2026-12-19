import { useQueryClient } from '@tanstack/react-query'

import type { Account } from '@/features/auth/api'
import { accountQueryKey, useAccount } from '@/features/auth/queries'
import { ApiError } from '@/lib/api'
import { mayHaveHappened } from '@/lib/refusal'

/**
 * Writes the new 2FA state into the cached account, so the card switches at
 * once without asking /api/auth/me again. Only into the account that asked: a late answer
 * after a logout and another login must not change the new account's card.
 */
export function useSetTwoFactorEnabled() {
  const queryClient = useQueryClient()
  const owner = useAccount().data?.uuid

  return (enabled: boolean) => {
    queryClient.setQueryData<Account | null>(accountQueryKey, (account) =>
      account && account.uuid === owner ? { ...account, two_factor_enabled: enabled } : account,
    )
    // A session check still on its way was answered before the switch: it would turn the card back.
    void queryClient.cancelQueries({ queryKey: accountQueryKey })
  }
}

/**
 * A 409 says 2FA is already in the other state (another tab, or staff switched it off by hand):
 * the card follows the server, as after a 204. No answer (a timeout, a 5xx) does not say whether it was switched: the
 * account is asked again. Used as the 2FA mutations' onError.
 */
export function useFollowTwoFactorConflict() {
  const queryClient = useQueryClient()
  const setTwoFactorEnabled = useSetTwoFactorEnabled()

  return (error: unknown) => {
    if (!(error instanceof ApiError)) return
    if (error.code === 'two_factor.already_enabled') setTwoFactorEnabled(true)
    if (error.code === 'two_factor.not_enabled') setTwoFactorEnabled(false)
    if (mayHaveHappened(error)) void queryClient.invalidateQueries({ queryKey: accountQueryKey })
  }
}
