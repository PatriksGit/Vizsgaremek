import { zodResolver } from '@hookform/resolvers/zod'
import { onlineManager, useMutation } from '@tanstack/react-query'
import { useEffect, useId, useRef } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { Button } from '@/components/ui/button'
import { FieldDescription, FieldGroup } from '@/components/ui/field'
import { changePassword } from '@/features/account/api'
import { PasswordField } from '@/features/auth/fields'
import { changePasswordSchema, type ChangePasswordValues } from '@/features/auth/schemas'
import { quietLinkClass } from '@/features/auth/styles'
import { signInWatchHoldsPause } from '@/features/management/popupSignIn'
import { useHere } from '@/hooks/useHere'
import { formMessage } from '@/lib/api'
import { applyApiError } from '@/lib/applyApiError'
import { mayHaveHappened } from '@/lib/refusal'
import { toastMessage } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { PasswordRules } from './PasswordRules'

/** No answer (a timeout, a 5xx): the change may have gone through, and then the old password is refused everywhere. */
const UNKNOWN_OUTCOME = 'Nem biztos, hogy megváltozott a jelszavad. Ha a régivel nem tudsz belépni, próbáld az újat.'

const empty: ChangePasswordValues = { currentPassword: '', password: '', passwordConfirmation: '' }

/**
 * The password change. It stays in the page while its row is closed (PasswordRow), so closing empties it: nothing of the
 * passwords stays there.
 */
export function PasswordForm({ username, open, onClose }: { username: string; open: boolean; onClose: () => void }) {
  const form = useForm<ChangePasswordValues>({ resolver: zodResolver(changePasswordSchema), defaultValues: empty })
  // A mutation, so a 401 reaches the MutationCache and forgets the account (src/queryClient.ts).
  const change = useMutation({
    // The change ends this browser's session and goes on under a new one: a request sent meanwhile would carry the old
    // one and come back as a guest's. The queries wait for it (as during the popup sign-in, popupSignIn.ts).
    // Only a pause it made itself is ended here, and not while a sign-in popup opened meanwhile holds its own; nor when
    // the browser is offline.
    mutationFn: async (values: ChangePasswordValues) => {
      const pausing = onlineManager.isOnline()
      if (pausing) onlineManager.setOnline(false)
      try {
        await changePassword(values)
      } finally {
        if (pausing && !signInWatchHoldsPause()) onlineManager.setOnline(navigator.onLine)
      }
    },
  })
  const newPassword = useWatch({ control: form.control, name: 'password' })
  const rulesId = useId()
  const { errors, isSubmitting } = form.formState
  // Bumped on every close: a refusal that arrives after Mégse belongs to no opening.
  const opening = useRef(0)
  const here = useHere()

  useEffect(() => {
    if (open) form.setFocus('currentPassword')
  }, [open, form])

  const close = () => {
    opening.current += 1
    onClose()
    form.reset(empty)
  }

  const onSubmit = async (values: ChangePasswordValues) => {
    const mine = opening.current
    try {
      await change.mutateAsync(values)
      // Changed either way; only the opening that asked closes (a later one, opened after Mégse, keeps its typing).
      if (mine === opening.current) close()
      toast.success('Megváltozott a jelszavad. A többi eszközödről kijelentkeztettünk.')
    } catch (error) {
      if (mayHaveHappened(error)) return toastMessage(UNKNOWN_OUTCOME)
      if (mine !== opening.current) return
      // Left the page: no field to say it on, and silence would look like a changed password.
      if (here.current === null) return toastMessage(`Nem változott meg a jelszavad. ${formMessage(error)}`)
      applyApiError(error, form.setError, {
        current_password: 'currentPassword',
        password: 'password',
      })
    }
  }

  return (
    <form onSubmit={(event) => void form.handleSubmit(onSubmit)(event)} noValidate className="pt-5 sm:pl-14">
      {/* For password managers: which account the new password belongs to. */}
      <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />

      <FieldGroup className="grid md:grid-cols-2 md:gap-x-5">
        {/* A container: when the label and the link no longer fit side by side (large browser text), the link goes under
            the input, past the error's place, like on the login card. */}
        <div className="@container relative flex flex-col md:col-span-2 md:max-w-[calc(50%-0.625rem)]">
          <PasswordField
            label="Jelenlegi jelszó"
            autoComplete="current-password"
            error={errors.currentPassword?.message}
            {...form.register('currentPassword', { deps: ['password'] })}
          />
          {/* Beside the label, outside it, so the label stays the field's whole name. */}
          <Link
            to="/forgot-password"
            className={cn(
              'absolute top-0 right-0 max-md:-top-3',
              quietLinkClass,
              'max-md:my-0 @max-[13.5rem]:static @max-[13.5rem]:mt-6 @max-[13.5rem]:self-end',
            )}
          >
            Elfelejtetted?
          </Link>
        </div>
        <PasswordField
          label="Új jelszó"
          autoComplete="new-password"
          hintId={rulesId}
          error={errors.password?.message}
          {...form.register('password', { deps: ['passwordConfirmation'] })}
        />
        {/* Under both fields where they stand side by side, like at the registration: between the field and its
            error the list put them 90 px apart. */}
        <FieldDescription id={rulesId} className="md:order-last md:col-span-2">
          <PasswordRules value={newPassword} />
        </FieldDescription>
        <PasswordField
          label="Új jelszó újra"
          autoComplete="new-password"
          error={errors.passwordConfirmation?.message}
          {...form.register('passwordConfirmation')}
          className="md:self-start"
        />
      </FieldGroup>

      {/* Wraps: with large browser text the two buttons no longer fit side by side, and Mégse ran off the left edge. */}
      <div className="mt-7 flex flex-wrap justify-end gap-2.5">
        <Button type="button" variant="outline" size="pill" onClick={close}>
          Mégse
        </Button>
        <Button type="submit" size="pill" disabled={isSubmitting} focusableWhenDisabled>
          <ButtonLabel text="Mentés" busyText="Mentés…" busy={isSubmitting} />
        </Button>
      </div>
    </form>
  )
}
