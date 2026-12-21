import { useState } from 'react'
import { toast } from 'sonner'

import { toastError } from '@/lib/toastError'

import { CODE_RESENT_MESSAGE } from './schemas'
import type { CodeForm } from './useCodeForm'

/**
 * A fresh e-mailed code (registration, forgotten password): the boxes empty and a toast says the old code is gone. Sent or
 * refused, the code field takes the keyboard: the pressed button lost it while it was disabled. `send` asks for the code
 * and resolves to whether one went out.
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
      focus()
      toastError(error)
    } finally {
      setResending(false)
    }
  }

  return { resending, resend }
}
