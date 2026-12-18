import { ApiError } from './api'

/**
 * Whether the server's answer means that a rune write sent with its own id (a rank purchase, a transfer) was not made. A
 * 5xx or no answer never does. After an unknown try only an answer that looked for the write does (a 409, a 422): a 429
 * or a 404 says nothing about the earlier one, and a busy balance (`busyCode`) may be that very try, still being written.
 */
export function isRefusal(error: unknown, afterUnknown: boolean, busyCode: string): error is ApiError {
  if (!(error instanceof ApiError) || error.status < 400 || error.status >= 500) return false
  if (!afterUnknown || error.status === 422) return true
  return error.status === 409 && error.code !== busyCode
}
