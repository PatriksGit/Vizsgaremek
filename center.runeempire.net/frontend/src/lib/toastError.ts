import { toast } from 'sonner'

import { formMessage } from '@/lib/api'

/** One error toast at a time: the same wrong press again replaces the last one, it does not pile up. */
const ERROR_TOAST = 'error'

/** When the last error was said (epoch ms). */
let saidAt = 0

/**
 * Says what went wrong with a request, when it is about no single field (those say it themselves, under the input).
 * Never a box inside the form: it pushed the fields down under the player's hand (owner, 2026-11-24). Eight seconds, so
 * "Próbáld újra 60 másodperc múlva." can be read. `description`: a quieter second line.
 */
export function toastMessage(message: string, description?: string) {
  saidAt = Date.now()
  toast.error(message, { id: ERROR_TOAST, duration: 8000, description })
}

/** Takes the error toast away: the player has found the way on. */
export function dismissError() {
  toast.dismiss(ERROR_TOAST)
}

/** The same for a request that worked, sent at `submittedAt`: an error said since then is about another request, so it stays. */
export function dismissErrorBefore(submittedAt: number) {
  if (saidAt <= submittedAt) dismissError()
}

/** A failed request as an error toast. */
export function toastError(error: unknown) {
  toastMessage(formMessage(error))
}
