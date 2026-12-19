import { faArrowLeft, faRightToBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect } from 'react'

import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

import { CodeField } from './CodeField'
import { useLoginWithTwoFactor } from './queries'
import { TOTP_LENGTH } from './schemas'
import { quietLinkClass, submitButtonClass } from './styles'
import { useCodeForm } from './useCodeForm'

type LoginCodeStepProps = {
  /** Back to the password: the player chose to, or the five minutes for the code ran out (the backend's message). */
  onBack: (message?: string) => void
}

/** The login's second step for a 2FA account: the authenticator app's code. */
export function LoginCodeStep({ onBack }: LoginCodeStepProps) {
  const loginWithTwoFactor = useLoginWithTwoFactor()
  const { form, submit } = useCodeForm({
    // Leaving this step unmounts it, which drops the answer to a code still on its way (AUTH-2).
    active: true,
    // Logged in: the login page sends the player on to the home page.
    send: async (code) => {
      await loginWithTwoFactor.mutateAsync(code)
    },
    onRefused: (error) => {
      if (!(error instanceof ApiError && error.code === 'auth.two_factor_expired')) return false
      onBack(error.message)
      return true
    },
  })
  const { isSubmitting } = form.formState

  useEffect(() => form.setFocus('code'), [form])

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <FieldGroup>
        <div className="flex flex-col gap-1.5">
          <h2 className="font-heading text-xl font-bold text-foreground">Kétlépcsős azonosítás</h2>
          <p className="text-sm text-muted-foreground">Írd be a hitelesítő alkalmazásodban látható {TOTP_LENGTH} jegyű kódot.</p>
        </div>
        <CodeField
          id="login-two-factor-code"
          label="Kód az alkalmazásból"
          length={TOTP_LENGTH}
          control={form.control}
          disabled={isSubmitting}
          onComplete={() => void submit()}
        />
        <Button type="submit" disabled={isSubmitting} className={cn('mt-2', submitButtonClass)}>
          <FontAwesomeIcon icon={faRightToBracket} aria-hidden="true" />
          {isSubmitting ? 'Belépés…' : 'Belépés'}
        </Button>
        <button type="button" onClick={() => onBack()} className={cn('inline-flex items-center gap-2 self-center', quietLinkClass)}>
          <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" className="size-3" />
          Vissza a jelszóhoz
        </button>
      </FieldGroup>
    </form>
  )
}
