import { faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useId, useState } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'

import { FieldDescription, FieldGroup } from '@/components/ui/field'
import { ApiError } from '@/lib/api'
import { applyApiError } from '@/lib/applyApiError'

import { CodeMayBeOutHint } from './CodeMayBeOutHint'
import { ConsentField } from './ConsentField'
import { EmailField, HoneypotField, NameField, PasswordField } from './fields'
import { LegalDialog } from './LegalDialog'
import { PASSWORD_HINT, registerFieldForKey, type RegisterValues } from './schemas'
import { SubmitButton } from './SubmitButton'

type RegisterDetailsStepProps = {
  /** Sends the details; resolves once the code is on its way. */
  onSubmit: (values: RegisterValues) => Promise<void>
  /** Back from the code step to fix the address: focus lands on the e-mail field. */
  focusEmail?: boolean
  /** Opens the code step for a code already mailed to this address (after a reload, within the cooldown). */
  onEnterCode: (email: string) => void
}

/** The details form; its values live in the parent's form, so they survive the code step. */
export function RegisterDetailsStep({ onSubmit, focusEmail = false, onEnterCode }: RegisterDetailsStepProps) {
  const form = useFormContext<RegisterValues>()
  const { errors, isSubmitting } = form.formState
  const passwordHintId = useId()
  // A code went to this address a moment ago (not just any 429: a per-IP throttle says nothing about the mailbox).
  // The address it came for: "Írd be" belongs to that address only, not to one typed after it.
  const [codeMayBeOut, setCodeMayBeOut] = useState<string | null>(null)
  const typedEmail = useWatch({ control: form.control, name: 'email' })

  useEffect(() => {
    if (focusEmail) form.setFocus('email')
  }, [focusEmail, form])

  const submit = form.handleSubmit(async (values) => {
    try {
      // On success the parent moves on to the code step, which unmounts this form.
      setCodeMayBeOut(null)
      await onSubmit(values)
    } catch (error) {
      setCodeMayBeOut(error instanceof ApiError && error.code === 'auth.code_recently_sent' ? values.email.toLowerCase() : null)
      applyApiError(error, form.setError, registerFieldForKey)
    }
  })

  return (
    <form onSubmit={submit} noValidate>
      <FieldGroup>
        <NameField
          description="3–16 karakter: betű, szám vagy aláhúzás. Ezzel a névvel lépsz be a szerverre is."
          error={errors.name?.message}
          {...form.register('name')}
        />
        <EmailField error={errors.email?.message} {...form.register('email')} />
        <HoneypotField {...form.register('newsletter')} />
        <div className="grid items-start gap-x-4 gap-y-7 sm:max-md:grid-cols-2 lg:grid-cols-2">
          <PasswordField
            label="Jelszó"
            autoComplete="new-password"
            hintId={passwordHintId}
            error={errors.password?.message}
            {...form.register('password', { deps: ['passwordConfirmation'] })}
          />
          {/* Under both fields where they stand side by side (not from md to lg: half of the halved card cut the texts): in the
              narrow first column it took four lines. */}
          <FieldDescription id={passwordHintId} className="sm:max-md:order-last sm:max-md:col-span-2 lg:order-last lg:col-span-2">
            {PASSWORD_HINT}
          </FieldDescription>
          <PasswordField
            label="Jelszó újra"
            autoComplete="new-password"
            error={errors.passwordConfirmation?.message}
            {...form.register('passwordConfirmation')}
          />
        </div>

        <div className="flex flex-col gap-7">
          <ConsentField name="termsAccepted">
            {(label) => (
              <>
                {label('Elfogadom')} az <LegalDialog title="Általános Szerződési Feltételek">ÁSZF-et</LegalDialog> és az{' '}
                <LegalDialog title="Adatkezelési tájékoztató">Adatkezelési tájékoztatót</LegalDialog>.
              </>
            )}
          </ConsentField>
          <ConsentField name="ageConfirmed">
            {(label) => label('Elmúltam 16 éves, vagy a szülőm hozzájárult a regisztrációhoz.')}
          </ConsentField>
        </div>

        <SubmitButton icon={faPaperPlane} disabled={isSubmitting}>
          {isSubmitting ? 'Kód küldése…' : 'Kód küldése'}
        </SubmitButton>
        <CodeMayBeOutHint offeredFor={codeMayBeOut} typed={typedEmail} onEnter={onEnterCode} />
      </FieldGroup>
    </form>
  )
}
