import { useId, type ReactNode } from 'react'

import { FieldError } from '@/components/ui/field'
import { cn } from '@/lib/utils'

import { fieldLabelClass, hintClass } from './look'

/** What ties the input to its label, hint and error: spread it on the input. */
type FieldProps = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

/** A field: the label above it, the input, its hint, and what is wrong with it in the gap under them. */
export function LabeledField({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: string
  error?: string
  children: (field: FieldProps) => ReactNode
}) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className={fieldLabelClass}>
        {label}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {hint && (
        <p id={`${id}-hint`} className={cn(hintClass, 'leading-normal')}>
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  )
}
