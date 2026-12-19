import { toast } from 'sonner'

import { EMAIL_PATTERN } from '@/features/auth/schemas'

/** The texts of the management sign-in errors, by the backend's stable code. The code itself is never shown. */
const GENERIC_ERROR_TEXT = 'A belépés nem sikerült.'

const ERROR_TEXTS: Record<string, string> = {
  'management.not_allowed': 'Ez az e-mail cím nem jogosult a belépésre.',
  'management.email_unverified': 'Ezt a Google-fiókot a Google nem igazolta, válassz egy másikat.',
  'management.google_failed': 'A Google-belépés most nem sikerült, próbáld újra.',
  'management.google_unavailable': 'A Google-belépés most nincs beállítva.',
  'management.forbidden': 'Ehhez nincs jogosultságod.',
  // The backend's generic 429 text, word for word.
  too_many_requests: 'Túl sok próbálkozás, próbáld újra később.',
}

/** A lookup only: an unknown (or hostile) code gets the fallback, by default the generic text. */
export function errorText(code: string | null | undefined, fallback = GENERIC_ERROR_TEXT): string {
  return (code && Object.hasOwn(ERROR_TEXTS, code) && ERROR_TEXTS[code]) || fallback
}

/**
 * The refused Google sign-in's toast, shared by the /management?error= landing and the popup's message
 * (one id, so the two never stack). `error` is only a lookup key; `email` is shown only for
 * management.not_allowed and only when it is an address (the backend's Account::EMAIL_PATTERN, ASCII only).
 */
export function toastSignInError(code: string | null, email: string | null): void {
  const address = code === 'management.not_allowed' && email !== null && EMAIL_PATTERN.test(email) ? email : null
  toast.error(errorText(code), {
    id: 'management-sign-in',
    description: address ? `Ezzel a címmel próbáltad: ${address}` : undefined,
  })
}
