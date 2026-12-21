import { faArrowLeft, faArrowRight, faShieldHalved } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type BaseSyntheticEvent, type Ref } from 'react'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { PopupHeader } from '@/components/app/PopupHeader'
import { Button } from '@/components/ui/button'
import { DialogDescription } from '@/components/ui/dialog'
import { useCodeForm } from '@/features/auth/useCodeForm'
import { ApiError, hasCode } from '@/lib/api'
import { toastMessage } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { enableTwoFactor, type TwoFactorSetupRequest } from './api'
import { useFollowTwoFactorConflict, useSetTwoFactorEnabled } from './twoFactor'
import { TwoFactorAppsStep } from './TwoFactorAppsStep'
import { TwoFactorCodeStep } from './TwoFactorCodeStep'
import { TwoFactorQrStep } from './TwoFactorQrStep'
import { TwoFactorStepper, type Step } from './TwoFactorStepper'

/**
 * The three steps of switching 2FA on, and the buttons that lead through them. It lives in the popup's content, so each
 * opening starts with a new one: at step 1, nothing typed.
 */
export function TwoFactorSetupForm({
  open,
  setup,
  titleRef,
  onClose,
  onDone,
}: {
  /** False as soon as the popup starts to close, while this is still on screen. */
  open: boolean
  /** The secret of this opening, asked by the popup. */
  setup: TwoFactorSetupRequest
  titleRef: Ref<HTMLHeadingElement>
  onClose: () => void
  onDone: () => void
}) {
  const setTwoFactorEnabled = useSetTwoFactorEnabled()
  // A mutation, so a 401 reaches the MutationCache and forgets the account (src/queryClient.ts).
  const enable = useMutation({ mutationFn: enableTwoFactor, onError: useFollowTwoFactorConflict() })
  // `moved` tells which way the step came, so it slides in from there; the first one only opens with the popup.
  const [{ step, moved }, setPlace] = useState<{ step: Step; moved?: 'on' | 'back' }>({ step: 1 })
  const setStep = (next: Step) => setPlace((place) => ({ step: next, moved: next < place.step ? 'back' : 'on' }))
  // The current password, asked with the code (owner, 2026-11-30): an open session alone must not switch 2FA on.
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string>()
  const passwordRef = useRef<HTMLInputElement>(null)
  // Closing (Mégse, Esc, X) ends this opening at once: a late answer shows nothing and asks no new secret.
  const { form: codeForm, submit: submitCode } = useCodeForm({
    active: open,
    send: async (code, isCurrent) => {
      await enable.mutateAsync({ code, password })
      // Switched on at the server either way; the success screen only for the opening that asked.
      setTwoFactorEnabled(true)
      if (isCurrent()) onDone()
    },
    onRefused: (error) => {
      // A wrong password: said on its own field (the code was not looked at, so it may be typed again).
      const wrongPassword = error instanceof ApiError ? error.fieldErrors.current_password : undefined
      if (wrongPassword) {
        setPasswordError(wrongPassword)
        passwordRef.current?.focus()
        return true
      }
      if (!hasCode(error, 'auth.two_factor_expired')) return false
      // The 15 minutes ran out: a new secret, to be scanned again. Said once it is here: a mutation's success takes
      // the error toast away (src/queryClient.ts), so said sooner it would vanish as the new QR code appears.
      setup.mutate(undefined, { onSuccess: () => toastMessage(`${error.message} Olvasd be az új QR-kódot.`) })
      setStep(2)
      return true
    },
  })

  // The code step takes the keyboard at once, on its first field: the password.
  useEffect(() => {
    if (step === 3) passwordRef.current?.focus()
  }, [step])

  // The code alone (its last digit, Enter, Bekapcsolás) is not sent without the password: that field is asked for.
  const submitWithPassword = (event?: BaseSyntheticEvent) => {
    if (password === '') {
      event?.preventDefault()
      setPasswordError('Add meg a jelenlegi jelszavad.')
      passwordRef.current?.focus()
      return
    }
    void submitCode(event)
  }

  const { isSubmitting } = codeForm.formState

  return (
    <form onSubmit={submitWithPassword} noValidate>
      <PopupHeader titleRef={titleRef} title="Kétlépcsős azonosítás bekapcsolása" />
      <DialogDescription className="sr-only">Három lépés: alkalmazás telepítése, a QR-kód beolvasása, végül a kód beírása.</DialogDescription>
      <div className="flex flex-col gap-7 p-6 max-sm:pb-8">
        <TwoFactorStepper current={step} />

        <div
          key={step}
          className={cn(
            // As tall as the QR step, the tallest one from sm: the centred popup does not jump between steps.
            'min-h-72 sm:min-h-83',
            // fade-in-0: the site's own .fade-in class would replace this animation.
            moved && 'animate-in fade-in-0 duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:animate-none',
            moved === 'on' && 'slide-in-from-right-3',
            moved === 'back' && 'slide-in-from-left-3',
          )}
        >
          {step === 1 && <TwoFactorAppsStep />}

          {step === 2 && <TwoFactorQrStep setup={setup} />}

          {step === 3 && (
            <TwoFactorCodeStep
              control={codeForm.control}
              disabled={isSubmitting}
              onComplete={() => submitWithPassword()}
              password={password}
              passwordError={passwordError}
              passwordRef={passwordRef}
              onPasswordChange={(value) => {
                setPassword(value)
                setPasswordError(undefined)
              }}
            />
          )}
        </div>
      </div>

      {/* In sight on a phone too, where the steps are taller than the window. */}
      <div className="sticky bottom-0 z-10 flex flex-wrap justify-between gap-2.5 border-t border-border bg-card px-6 py-4">
        {/* One button for both, so going back to step 1 does not drop the keyboard focus with it. */}
        <Button
          type="button"
          variant="outline"
          size="pill"
          onClick={() => (step === 1 ? onClose() : setStep((step - 1) as Step))}
          // Enter held down on "Vissza" would press "Mégse" too, and close the popup.
          onKeyDown={(event) => event.repeat && event.preventDefault()}
        >
          {step > 1 && <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" />}
          {step === 1 ? 'Mégse' : 'Vissza'}
        </Button>
        {/* Own keys: reusing the Tovább button as the submit button made the same click submit the form. */}
        {step < 3 ? (
          <Button
            key="next"
            type="button"
            disabled={step === 2 && !setup.data}
            // Pressed on step 1 before the secret is here, it keeps the keyboard focus while it waits.
            focusableWhenDisabled
            onClick={() => setStep((step + 1) as Step)}
            size="pill"
            className="data-disabled:pointer-events-none"
          >
            Tovább
            <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
          </Button>
        ) : (
          <Button key="submit" type="submit" size="pill" disabled={isSubmitting} className="ml-auto">
            <FontAwesomeIcon icon={faShieldHalved} aria-hidden="true" />
            <ButtonLabel text="Bekapcsolás" busyText="Bekapcsolás…" busy={isSubmitting} />
          </Button>
        )}
      </div>
    </form>
  )
}
