import { faCircleCheck } from '@fortawesome/free-solid-svg-icons'

import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'

import { CodeField } from './CodeField'
import { SubmitButton } from './SubmitButton'
import type { CodeForm } from './useCodeForm'
import { useCountdown } from './useCountdown'

type ForgotCodeStepProps = {
  /** The panel's code form: it lives there, so the digits typed stay while the address is looked at again. */
  code: CodeForm
  /** The code checked out: it stays here in green, with nothing left to press. */
  verified: boolean
  /** From when a new code may be asked (epoch ms). */
  resendAt: number
  resending: boolean
  onResend: () => void
}

/** The forgotten password panel's second step: the mailed code, and a new one once the cooldown ran out. */
export function ForgotCodeStep({ code, verified, resendAt, resending, onResend }: ForgotCodeStepProps) {
  const secondsLeft = useCountdown(resendAt)
  const { isSubmitting } = code.form.formState
  const busy = isSubmitting || resending

  return (
    <form onSubmit={(event) => void code.submit(event)} noValidate>
      <FieldGroup>
        <CodeField
          id="reset-code"
          label="Kód az e-mailből"
          control={code.form.control}
          disabled={busy}
          success={verified}
          onComplete={() => void code.submit()}
        />
        {!verified && (
          <div className="flex flex-col gap-3">
            <SubmitButton icon={faCircleCheck} disabled={busy}>
              {isSubmitting ? 'Kód ellenőrzése…' : 'Kód ellenőrzése'}
            </SubmitButton>
            <Button
              type="button"
              variant="ghost"
              onClick={onResend}
              disabled={secondsLeft > 0 || busy}
              className="h-auto min-h-8 w-full py-1 whitespace-normal"
            >
              {secondsLeft > 0 ? `Új kód ${secondsLeft} mp múlva` : resending ? 'Küldés…' : 'Új kódot kérek'}
            </Button>
          </div>
        )}
      </FieldGroup>
    </form>
  )
}
