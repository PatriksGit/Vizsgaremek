import { faUserPlus } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useRef } from 'react'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { ApiError } from '@/lib/api'
import { mayHaveHappened } from '@/lib/refusal'
import { toastMessage } from '@/lib/toastError'

import { CodeField } from './CodeField'
import { useVerifyRegistration } from './queries'
import { CODE_LENGTH, codeSchema } from './schemas'
import { linkButtonClass } from './styles'
import { SubmitButton } from './SubmitButton'
import { useCodeForm } from './useCodeForm'
import { useResendCode } from './useResendCode'

/** The answer got lost: the account may be there already, and the same code would then be refused as a wrong one. */
const UNKNOWN_OUTCOME = 'Nem biztos, hogy létrejött a fiókod. Próbálj meg belépni.'

export type PendingRegistration = {
  email: string
  /** How long the code still works; null for a code mailed before a reload, whose time is not known here. */
  expiresInMinutes: number | null
}

type RegisterCodeStepProps = {
  pending: PendingRegistration
  /** Sends a fresh code to the same address; false when the details went back to be fixed. */
  onResend: () => Promise<boolean>
  onBack: () => void
  /** The name or the address got an account meanwhile: the backend dropped this registration, its code is dead. */
  onDropped?: () => void
}

export function RegisterCodeStep({ pending, onResend, onBack, onDropped }: RegisterCodeStepProps) {
  const verify = useVerifyRegistration()
  // Sent on the last digit like every other code field (review 2026-11-23 auth K1); a wrong code empties the boxes.
  const codeForm = useCodeForm({
    schema: codeSchema,
    // Leaving this step unmounts it, and "Javítsd ki" waits for the answer.
    active: true,
    send: async (code) => {
      // The account exists and the player is logged in: the login page sends them on.
      await verify.mutateAsync({ email: pending.email, code })
    },
    onRefused: (error) => {
      if (error instanceof ApiError && error.fieldErrors.email) onDropped?.()
      if (!mayHaveHappened(error)) return false
      toastMessage(UNKNOWN_OUTCOME)
      codeForm.focus()
      return true
    },
  })
  const { form, submit } = codeForm
  // Refused details took the player back to the details step: no code went out.
  const { resending, resend } = useResendCode(codeForm, onResend)
  const { isSubmitting } = form.formState
  // One action at a time: a resend invalidates the code being verified, and
  // going back mid-request would land its answer on the wrong step.
  const busy = isSubmitting || resending

  // The details form that had focus is gone: move focus to this step's heading,
  // so keyboard and screen reader users land on "Nézd meg az e-mailed".
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => headingRef.current?.focus(), [])

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-7">
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="font-heading text-2xl leading-tight text-foreground outline-none">
          {/* Never "e-" / "mailed" (320 px, review 2026-11-24 VI-7): a span, since Firefox ignores text-wrap: pretty and the
              no-break hyphen (U+2011) is not in Fraunces. */}
          Nézd meg az <span className="whitespace-nowrap">e-mailed</span>
        </h2>
        <p className="mt-2 text-muted-foreground">
          Küldtünk egy {CODE_LENGTH}&nbsp;jegyű kódot ide:{' '}
          <span className="font-medium wrap-anywhere text-foreground">{pending.email}</span>
        </p>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">
          {pending.expiresInMinutes === null
            ? 'Írd be a nemrég kapott kódot: a fiók azokkal az adatokkal jön létre, amelyekkel a kódot kérted.'
            : `${pending.expiresInMinutes} percig érvényes. Ha nem látod, nézd meg a spam mappát is.`}
        </p>
      </div>

      <CodeField
        id="registration-code"
        label="Megerősítő kód"
        control={form.control}
        disabled={busy}
        onComplete={() => void submit()}
      />

      <div className="flex flex-col gap-3 max-md:gap-6">
        <SubmitButton icon={faUserPlus} disabled={busy}>
          {isSubmitting ? 'Fiók létrehozása…' : 'Fiók létrehozása'}
        </SubmitButton>
        <p className="text-center text-sm text-muted-foreground">
          Nem jött meg?{' '}
          <button type="button" onClick={() => void resend()} disabled={busy} className={linkButtonClass}>
            <ButtonLabel text="Új kódot kérek" busyText="Küldés…" busy={resending} />
          </button>
        </p>
        {/* Balanced: at 320 px "adtál" and "meg?" went to two lines. */}
        <p className="text-center text-sm text-balance text-muted-foreground">
          Rossz e-mail címet adtál meg?{' '}
          <button type="button" onClick={onBack} disabled={busy} className={linkButtonClass}>
            Javítsd ki
          </button>
        </p>
      </div>
    </form>
  )
}
