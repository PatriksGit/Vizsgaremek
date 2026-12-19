import { useState } from 'react'
import { toast } from 'sonner'

import { toastError } from '@/lib/toastError'

import { CODE_RESENT_MESSAGE } from './schemas'
import type { CodeForm } from './useCodeForm'

/**
 * A fresh e-mailed code (registration, forgotten password): the boxes empty, a toast says the old code is gone, and the
 * code field takes the keyboard. `send` asks for the code and resolves to whether one went out.
 */
export function useResendCode({ form, focus }: CodeForm, send: () => Promise<boolean>) {
  const [resending, setResending] = useState(false)

  const resend = async () => {
    form.clearErrors()
    setResending(true)
    try {
      if (!(await send())) return
      form.reset({ code: '' })
      focus()
      toast.success(CODE_RESENT_MESSAGE)
    } catch (error) {
      toastError(error)
    } finally {
      setResending(false)
    }
  }

  return { resending, resend }
}
