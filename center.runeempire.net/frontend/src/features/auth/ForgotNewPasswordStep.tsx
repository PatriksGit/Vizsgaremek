import { faKey, faShieldHalved } from '@fortawesome/free-solid-svg-icons'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { FieldGroup } from '@/components/ui/field'
import { useHere } from '@/hooks/useHere'
import { ApiError } from '@/lib/api'
import { applyApiError } from '@/lib/applyApiError'
import { mayHaveHappened } from '@/lib/refusal'
import { toastMessage } from '@/lib/toastError'

import { PasswordField, TextField } from './fields'
import { useFromState } from './fromState'
import { useResetPassword } from './queries'
import { newPasswordSchema, PASSWORD_HINT, TOTP_LENGTH, totpSchema, type NewPasswordValues } from './schemas'
import { SubmitButton } from './SubmitButton'

/** The answer got lost: the password may be the new one already, and a second try would only say that the reset ran out. */
const UNKNOWN_OUTCOME = 'Nem biztos, hogy megváltozott a jelszavad. Próbálj meg belépni az újjal.'

type ForgotNewPasswordStepProps = {
  /** The verified account has 2FA: its authenticator code is asked too (2026-11-22). */
  twoFactorRequired: boolean
  /** The password changed: the panel starts over empty. */
  onDone: () => void
  /** The permission ran out (auth.reset_expired): back to the address, with the backend's message. */
  onExpired: (message: string) => void
}

/**
 * The forgotten password panel's last step: the new password twice (and the 2FA code). It is on
 * screen only after the code checked out, so nothing typed here outlives the step.
 */
export function ForgotNewPasswordStep({ twoFactorRequired, onDone, onExpired }: ForgotNewPasswordStepProps) {
  const navigate = useNavigate()
  // The page the player is on, null once the step is gone: a reset answered after they moved on does not pull them back (AU-2).
  const here = useHere()
  const resetPassword = useResetPassword()
  const fromState = useFromState()
  const form = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', passwordConfirmation: '', twoFactorCode: '' },
  })
  const { errors, isSubmitting } = form.formState
  // Set before a request starts, so a second submit in the same moment sends nothing.
  const saving = useRef(false)
  // 2FA may be switched on after the mailed code checked out: the server's ask for the code brings the field (B3-1).
  const [codeAsked, setCodeAsked] = useState(twoFactorRequired)

  // The step appears once the code checked out: the keyboard goes to the new password.
  useEffect(() => form.setFocus('password'), [form])
  // The field the server asked for arrives with its error: the keyboard goes there.
  useEffect(() => {
    if (codeAsked && !twoFactorRequired) form.setFocus('twoFactorCode')
  }, [codeAsked, twoFactorRequired, form])

  const onPassword = async (values: NewPasswordValues) => {
    if (saving.current) return
    const twoFactorCode = values.twoFactorCode?.replace(/\s/g, '') ?? ''
    if (codeAsked && !totpSchema.safeParse({ code: twoFactorCode }).success) {
      form.setError('twoFactorCode', { message: `Írd be mind a ${TOTP_LENGTH} számjegyet.` }, { shouldFocus: true })
      return
    }
    saving.current = true
    const from = here.current
    try {
      const { username } = await resetPassword.mutateAsync({
        password: values.password,
        passwordConfirmation: values.passwordConfirmation,
        ...(codeAsked ? { twoFactorCode } : {}),
      })
      // Read before onDone: starting over unmounts this step, and its cleanup forgets the page.
      const stayed = here.current === from
      // The panel stays mounted beside the login: nothing of this reset, the new password least of all, stays in it.
      onDone()
      toast.success('Megváltozott a jelszavad, most már beléphetsz.')
      if (!stayed) return
      // Nobody is logged in here (the code ended any login): log in with the new password.
      // A guest keeps the page they asked for before the login (auth K2).
      navigate('/login', { state: { ...fromState, username } })
    } catch (error) {
      if (error instanceof ApiError && error.code === 'auth.reset_expired') {
        // The permission ran out: start again from the address.
        onExpired(error.message)
        return
      }
      if (mayHaveHappened(error)) return toastMessage(UNKNOWN_OUTCOME)
      if (error instanceof ApiError && error.fieldErrors.two_factor_code) setCodeAsked(true)
      applyApiError(error, form.setError, { password: 'password', two_factor_code: 'twoFactorCode' })
    } finally {
      saving.current = false
    }
  }

  return (
    <form onSubmit={(event) => void form.handleSubmit(onPassword)(event)} noValidate>
      <FieldGroup>
        <PasswordField
          label="Új jelszó"
          autoComplete="new-password"
          description={PASSWORD_HINT}
          error={errors.password?.message}
          {...form.register('password', { deps: ['passwordConfirmation'] })}
        />
        <PasswordField
          label="Új jelszó újra"
          autoComplete="new-password"
          error={errors.passwordConfirmation?.message}
          {...form.register('passwordConfirmation')}
        />
        {codeAsked && (
          <TextField
            label="Kód a hitelesítő alkalmazásból"
            icon={faShieldHalved}
            digitsOnly
            autoComplete="one-time-code"
            maxLength={TOTP_LENGTH + 1}
            placeholder="000000"
            description="A fiókodon kétlépcsős azonosítás van bekapcsolva, ezért a kódját is kérjük."
            error={errors.twoFactorCode?.message}
            {...form.register('twoFactorCode')}
          />
        )}
        <SubmitButton icon={faKey} disabled={isSubmitting}>
          {isSubmitting ? 'Mentés…' : 'Jelszó mentése'}
        </SubmitButton>
      </FieldGroup>
    </form>
  )
}
