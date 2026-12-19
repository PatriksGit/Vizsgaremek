import { useId, type ReactNode } from 'react'
import { Controller, useFormContext } from 'react-hook-form'

import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldContent, FieldError } from '@/components/ui/field'

import type { RegisterValues } from './schemas'

type ConsentFieldProps = {
  name: 'termsAccepted' | 'ageConfirmed'
  /**
   * The sentence beside the box. `label` wraps the part that toggles the box;
   * the rest may hold links, which a <label> must not contain.
   */
  children: (label: (text: string) => ReactNode) => ReactNode
}

/** A required checkbox of the registration with its sentence; only validated, never stored. */
export function ConsentField({ name, children }: ConsentFieldProps) {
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
