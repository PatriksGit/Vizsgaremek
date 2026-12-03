import { useState } from 'react'

/**
 * The last failure of a query, kept while the failed query is asked again. TanStack v5 clears `error` while a query
 * without data refetches, so a card showing "429: wait a bit" would turn into the generic text until the answer
 * (review A2-3; the same pattern as App.tsx's RootLayout). Only read it while the query has no data.
 */
export function useLastError(query: { error: unknown }) {
  const [lastError, setLastError] = useState(query.error)
  if (query.error && query.error !== lastError) setLastError(query.error)
  return query.error ?? lastError
}
