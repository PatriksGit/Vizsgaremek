import { faRightToBracket } from '@fortawesome/free-solid-svg-icons'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useForm } from 'react-hook-form'
import { Link, useLocation } from 'react-router'

import { FieldGroup } from '@/components/ui/field'
import { applyApiError } from '@/lib/applyApiError'
import { toastMessage } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { NameField, PasswordField } from './fields'
import { useFromState } from './fromState'
import { LoginCodeStep } from './LoginCodeStep'
import { useLogin } from './queries'
import { loginSchema, type LoginValues } from './schemas'
import { quietLinkClass } from './styles'
import { SubmitButton } from './SubmitButton'

/** Router state the forgotten password panel leaves after a reset: the name to log in with. */
type ResetState = { username?: string } | null

export function LoginForm() {
  const login = useLogin()
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  })
  const { errors, isSubmitting } = form.formState
  // The password of a 2FA account checked out: the authenticator code comes next (2026-11-22).
  const [askingCode, setAskingCode] = useState(false)
  const fromState = useFromState()

  // This form stays mounted behind the other panels, so the name comes in later, not as a default.
  const location = useLocation()
  const resetUsername = (location.state as ResetState)?.username
  // One reset fills the form once: coming back to its history entry later (Back, Forward) is not another reset (AU-1).
  const [filled, setFilled] = useState<{ entry: string; username: string } | null>(null)
  if (resetUsername && location.key !== filled?.entry) {
    setFilled({ entry: location.key, username: resetUsername })
    // A reset also ends a code step the player left open (the browser's Back from it to the panel).
    setAskingCode(false)
  }
  useEffect(() => {
    if (!filled) return
    // The failed login that sent the player to the reset is over too.
    form.clearErrors()
    form.setValue('username', filled.username)
    form.setValue('password', '')
    form.setFocus('password')
  }, [filled, form])

  /** Back to the password: the player chose to, or the five minutes for the code ran out. */
  const backToPassword = (message?: string) => {
    // At once, so the password field is on the page when it takes the keyboard.
    flushSync(() => setAskingCode(false))
    form.setValue('password', '')
    form.setFocus('password')
    if (message) toastMessage(message)
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      // Logged in: the login page sends the player on to the home page.
      const result = await login.mutateAsync(values)
      if (result.twoFactorRequired) setAskingCode(true)
    } catch (error) {
      // Wrong credentials come back on the username, but they are about both: said under the password, the last one typed.
      applyApiError(error, form.setError, { username: 'password' })
    }
  })

  if (askingCode) return <LoginCodeStep onBack={backToPassword} />

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <NameField error={errors.username?.message} {...form.register('username')} />
        {/* A container: when "Jelszó" and the link no longer fit side by side (large browser text), the link goes under the
            input, past the error's place. */}
        <div className="@container relative flex flex-col">
          <PasswordField
            label="Jelszó"
            autoComplete="current-password"
            error={errors.password?.message}
            {...form.register('password')}
          />
          {/* The panel slides in on the same card, so what was typed here stays; the page asked for comes along.
              Beside the label like on Beállítások: under the input is the error's place. After it in the Tab order. */}
          <Link
            to="/forgot-password"
            state={fromState}
            className={cn(
              'absolute top-0 right-0 max-md:-top-3',
              quietLinkClass,
              'max-md:my-0 @max-[13.5rem]:static @max-[13.5rem]:mt-6 @max-[13.5rem]:self-end',
            )}
          >
            Elfelejtetted a jelszavad?
          </Link>
        </div>
        <SubmitButton icon={faRightToBracket} disabled={isSubmitting}>
          {isSubmitting ? 'Belépés…' : 'Belépés'}
        </SubmitButton>
      </FieldGroup>
    </form>
  )
}
