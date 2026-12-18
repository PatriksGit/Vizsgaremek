import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

import { ApiError, formMessage } from '@/lib/api'
import { toastMessage } from '@/lib/toastError'

/**
 * Puts a failed request's messages where they belong: each backend key under its form field (the first one takes the
 * focus), everything else (a key without a field, or no field errors at all) in the error toast.
 */
export function applyApiError<Values extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<Values>,
  fieldFor: Partial<Record<string, Path<Values>>>,
): void {
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : {}
  const unmatched: string[] = []
  let focused = false

  for (const [key, message] of Object.entries(fieldErrors)) {
    const field = fieldFor[key]
    if (field) {
      setError(field, { message }, { shouldFocus: !focused })
      focused = true
    } else {
      unmatched.push(message)
    }
  }

  if (Object.keys(fieldErrors).length === 0) unmatched.push(formMessage(error))
  if (unmatched.length > 0) toastMessage(unmatched.join(' '))
}
