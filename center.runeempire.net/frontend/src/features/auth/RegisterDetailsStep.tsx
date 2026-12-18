import { faEnvelope, faPaperPlane, faUser } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup } from '@/components/ui/field'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

import { applyApiError } from './errors'
import { CodeMayBeOutHint, HoneypotField, PasswordField, TextField } from './fields'
import { FormAlert } from './FormAlert'
import { LegalDialog } from './LegalDialog'
import { PASSWORD_HINT, registerFieldForKey, type RegisterValues } from './schemas'
import { submitButtonClass } from './styles'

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
      <FieldGroup className="gap-4">
        <FormAlert message={errors.root?.server?.message} />
        <CodeMayBeOutHint offeredFor={codeMayBeOut} typed={typedEmail} onEnter={onEnterCode} />
        <TextField
          label="Játékosnév"
          icon={faUser}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Játékosnév"
          description="3–16 karakter: betű, szám vagy aláhúzás. Ezzel a névvel lépsz be a szerverre is."
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label="E-mail cím"
          icon={faEnvelope}
          type="email"
          placeholder="pl. peldaemail@gmail.com"
          autoComplete="email"
          spellCheck={false}
          error={errors.email?.message}
          {...form.register('email')}
        />
        <HoneypotField {...form.register('newsletter')} />
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <PasswordField
            label="Jelszó"
            autoComplete="new-password"
            hintId={passwordHintId}
            error={errors.password?.message}
            {...form.register('password')}
          />
          {/* Under both fields where they stand side by side: in the narrow first column it took four lines. */}
          <FieldDescription id={passwordHintId} className="-mt-2 sm:order-last sm:col-span-2">
            {PASSWORD_HINT}
          </FieldDescription>
          <PasswordField
            label="Jelszó újra"
            autoComplete="new-password"
            error={errors.passwordConfirmation?.message}
            {...form.register('passwordConfirmation')}
          />
        </div>

        <div className="flex flex-col gap-3">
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

        <Button type="submit" disabled={isSubmitting} className={cn('mt-1', submitButtonClass)}>
          <FontAwesomeIcon icon={faPaperPlane} aria-hidden="true" />
          {isSubmitting ? 'Kód küldése…' : 'Kód küldése'}
        </Button>
      </FieldGroup>
    </form>
  )
}

type ConsentFieldProps = {
  name: 'termsAccepted' | 'ageConfirmed'
  /**
   * The sentence beside the box. `label` wraps the part that toggles the box;
   * the rest may hold links, which a <label> must not contain.
   */
  children: (label: (text: string) => ReactNode) => ReactNode
}

/** A required checkbox with its sentence; only validated, never stored. */
function ConsentField({ name, children }: ConsentFieldProps) {
  const form = useFormContext<RegisterValues>()
  const id = useId()

  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field orientation="horizontal" data-invalid={fieldState.error ? true : undefined}>
          <Checkbox
            id={id}
            checked={field.value}
            onCheckedChange={field.onChange}
            inputRef={field.ref}
            aria-labelledby={`${id}-text`}
            aria-describedby={fieldState.error ? `${id}-error` : undefined}
            aria-invalid={fieldState.error ? true : undefined}
            // The default border disappears on the dark glass.
            className="mt-0.5 size-5 border-white/40 bg-black/30 hover:border-white/60"
          />
          <FieldContent>
            <p id={`${id}-text`} className="text-sm leading-snug text-foreground">
              {children((text) => (
                <label htmlFor={id} className="cursor-pointer">
                  {text}
                </label>
              ))}
            </p>
            <FieldError id={`${id}-error`}>{fieldState.error?.message}</FieldError>
          </FieldContent>
        </Field>
      )}
    />
  )
}
