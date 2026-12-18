import { waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { expect, vi } from 'vitest'

/** Watches the error toasts from here on. Call it at the start of a test; the returned function waits for the last text. */
export function watchErrorToast() {
  const shown = vi.spyOn(toast, 'error').mockClear()
  return async () => {
    await waitFor(() => expect(shown).toHaveBeenCalled())
    return String(shown.mock.lastCall?.[0])
  }
}
