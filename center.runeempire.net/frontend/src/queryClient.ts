import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { accountQueryKey } from '@/features/auth/queries'
import { handOffOnSignInRequired } from '@/features/management/api'
import { ApiError } from '@/lib/api'
import { dismissErrorBefore } from '@/lib/toastError'

/** Any request answered with 401 means the session is gone: forget the account, and the guards send the player to login. */
function forgetAccountOnUnauthorized(error: unknown) {
  if (error instanceof ApiError && error.status === 401) {
    queryClient.setQueryData(accountQueryKey, null)
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      forgetAccountOnUnauthorized(error)
      handOffOnSignInRequired(queryClient, error)
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _result, mutation) => {
      handOffOnSignInRequired(queryClient, error)
      // Sent before the account changed: its 401 is about the session before this one (setAccount cannot cancel a mutation).
      const accountSince = queryClient.getQueryState(accountQueryKey)?.dataUpdatedAt ?? 0
      if (mutation.state.submittedAt >= accountSince) forgetAccountOnUnauthorized(error)
    },
    // The second try worked: the first one's error toast does not stay beside it.
    onSuccess: (_answer, _variables, _result, mutation) => dismissErrorBefore(mutation.state.submittedAt),
  }),
  defaultOptions: {
    queries: {
      // A 4xx answer will not change on its own; retry only network errors and 5xx.
      retry: (failureCount, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 2,
    },
    mutations: {
      // Offline a press fails at once. By default it would wait, and buy, send or save whenever the connection comes back.
      networkMode: 'always',
    },
  },
})

// TanStack asks again on visibilitychange only, and a window beside another one never turns hidden: coming back to it
// fires only `focus`. The account is asked then too (useAccount): another account may have logged in in that window.
// On a tab switch both fire, and the second joins the first's request.
window.addEventListener('focus', () => {
  void queryClient.refetchQueries({ queryKey: accountQueryKey, type: 'active' }, { cancelRefetch: false })
})
