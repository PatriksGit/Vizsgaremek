import type { Ref } from 'react'
import type { Control } from 'react-hook-form'

import { CodeField } from '@/features/auth/CodeField'
import { PasswordField } from '@/features/auth/fields'
import { TOTP_LENGTH, type CodeValues } from '@/features/auth/schemas'

import { StepHeading } from './TwoFactorStepper'

/** Step 3: the app's code, sent on the last digit. */
export function TwoFactorCodeStep({
  control,
  disabled,
  onComplete,
  password,
  passwordError,
  passwordRef,
  onPasswordChange,
}: {
  control: Control<CodeValues>
  disabled: boolean
  onComplete: () => void
  password: string
  passwordError: string | undefined
  passwordRef: Ref<HTMLInputElement>
  onPasswordChange: (password: string) => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <StepHeading
        description={`Add meg a jelenlegi jelszavad, majd az app ${TOTP_LENGTH}\u00a0jegyű kódját a RuneEmpire fióknál, mielőtt új kódra vált.`}
      >
        Írd be a kódot
      </StepHeading>
      <div className="mx-auto flex w-full max-w-sm flex-col gap-7">
        <PasswordField
          ref={passwordRef}
          label="Jelenlegi jelszó"
          autoComplete="current-password"
          value={password}
          onChange={(event) => onPasswordChange(event.target.value)}
          // Never disabled, not even while a code is checked: a wrong password takes the keyboard here, and a browser
          // refuses focus on a disabled input.
          error={passwordError}
        />
        <CodeField
          id="two-factor-setup-code"
          label="Kód az alkalmazásból"
          length={TOTP_LENGTH}
          control={control}
          disabled={disabled}
          onComplete={onComplete}
        />
      </div>
    </div>
  )
}
