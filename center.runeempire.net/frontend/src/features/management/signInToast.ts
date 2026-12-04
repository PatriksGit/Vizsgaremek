import { toast } from 'sonner'

import { errorText, isEmailAddress } from './wording'

/**
 * The refused Google sign-in's toast, shared by the /management?error= landing and the popup's message
 * (one id, so the two never stack). `error` is only a lookup key into wording.ts; `email` is shown only for
 * management.not_allowed and only when it is an address.
 */
export function toastSignInError(code: string | null, email: string | null): void {
  const address = code === 'management.not_allowed' && email !== null && isEmailAddress(email) ? email : null
  toast.error(errorText(code), {
    id: 'management-sign-in',
    description: address ? `Ezzel a címmel próbáltad: ${address}` : undefined,
  })
}
