import { ApiError, NotSentError } from './api'

/** No answer, or a 5xx: what the request asked for may have been done all the same, so "try again" alone would mislead. */
export function mayHaveHappened(error: unknown): boolean {
  return error instanceof ApiError && !(error instanceof NotSentError) && (error.status === 0 || error.status >= 500)
}

/**
 * Whether the server's answer means that a rune write sent with its own id (a rank purchase, a transfer) was not made. A
 * 5xx or no answer never does. After an unknown try only an answer that looked for the write does (a 409, a 422): a 429
 * or a 404 says nothing about the earlier one, and a busy balance (`busyCode`) may be that very try, still being written.
 */
export function isRefusal(error: unknown, afterUnknown: boolean, busyCode: string): error is ApiError {
  // Never sent: this try was surely not made, but it says nothing about an earlier one that got no answer.
  if (error instanceof NotSentError) return !afterUnknown
  if (!(error instanceof ApiError) || error.status < 400 || error.status >= 500) return false
  if (!afterUnknown || error.status === 422) return true
  return error.status === 409 && error.code !== busyCode
}
