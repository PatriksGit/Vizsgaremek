import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faEnvelope, faEye, faEyeSlash, faLock, faUser } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'

import { InputIcon } from '@/components/app/InputIcon'
import { textBoxLook } from '@/components/app/interactive'
import { NumberInput } from '@/components/app/NumberInput'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type TextFieldProps = Omit<ComponentProps<'input'>, 'id'> & {
  label: string
  /** Shown inside the input, at its left edge. */
  icon?: IconDefinition
  description?: ReactNode
  /** The id of a hint that stands elsewhere (one rule under two fields). */
  hintId?: string
  error?: string
  /** Placed inside the input, at its right edge. */
  trailing?: ReactNode
  /** A code from an app: only digits get in (and the space some apps show between them). */
  digitsOnly?: boolean
}

/**
 * The bot trap (owner, 2026-11-16): a checkbox no person sees, reaches with Tab
 * or hears from a screen reader. A form-filling bot that ticks it gets a
 * normal-looking answer from the backend, but nothing is mailed.
 */
export function HoneypotField(props: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] top-0 size-px overflow-hidden">
      <label>
        Kérek hírlevelet
        <input type="checkbox" tabIndex={-1} autoComplete="off" {...props} />
      </label>
    </div>
  )
}

/** A labelled input, with its hint and what is wrong with it below. */
export function TextField({
  label,
  icon,
  description,
  hintId: sharedHintId,
  error,
  trailing,
  digitsOnly = false,
  className,
  ...inputProps
}: TextFieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const Box = digitsOnly ? NumberInput : Input
  const describedBy = [error && errorId, description && hintId, sharedHintId].filter(Boolean).join(' ') || undefined

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        {icon && <InputIcon icon={icon} className="left-3.5" />}
        <Box
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(textBoxLook, 'h-11 bg-black/40 px-3.5 text-base', icon && 'pl-10', trailing && 'pr-12', className)}
          {...(digitsOnly && { spaces: true })}
          {...inputProps}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {/* The rules stay where they are; what is wrong comes in the gap under them. */}
      {description && <FieldDescription id={hintId}>{description}</FieldDescription>}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </Field>
  )
}

type PresetFieldProps = Omit<TextFieldProps, 'label' | 'icon'>

/** The player's name: the login and the registration. */
export function NameField(props: PresetFieldProps) {
  return (
    <TextField
      label="Játékosnév"
      icon={faUser}
      placeholder="Játékosnév"
      autoComplete="username"
      autoCapitalize="none"
      spellCheck={false}
      {...props}
    />
  )
}

/** The account's e-mail address: the registration and the forgotten password. */
export function EmailField(props: PresetFieldProps) {
  return (
    <TextField
      label="E-mail cím"
      icon={faEnvelope}
      type="email"
      placeholder="pl. peldaemail@gmail.com"
      autoComplete="email"
      spellCheck={false}
      // Locked (the code is on its way to it): quieter than a field to fill in.
      className="read-only:border-line read-only:text-muted-foreground"
      {...props}
    />
  )
}

type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'trailing' | 'icon'>

export function PasswordField(props: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <TextField
      placeholder="••••••••"
      {...props}
      icon={faLock}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? 'Jelszó elrejtése' : 'Jelszó megjelenítése'}
          className="grid size-10 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 max-md:size-11"
        >
          <FontAwesomeIcon icon={visible ? faEyeSlash : faEye} className="size-4" />
        </button>
      }
    />
  )
}
