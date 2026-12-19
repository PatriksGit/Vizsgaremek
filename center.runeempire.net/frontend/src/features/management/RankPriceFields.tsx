import { useId } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import { Checkbox } from '@/components/ui/checkbox'
import { FieldError } from '@/components/ui/field'
import { cn } from '@/lib/utils'

import { boxedInputClass, fieldBoxClass, fieldLabelClass, hintClass } from './look'
import { RankPriceRows } from './RankPriceRows'
import type { RankFormValues } from './rankSchema'

/**
 * How the rank sells (owner, 2026-12-19): the "Örök rang" checkbox, then either its one price (no days to type) or the
 * durations (RankPriceRows). The hidden half keeps what was typed, so unticking the box brings the durations back.
 */
export function RankPriceFields({ form, values }: { form: UseFormReturn<RankFormValues>; values: RankFormValues }) {
  const id = useId()
  const error = form.formState.errors.permanentRunes?.message

  function choosePermanent(permanent: boolean) {
    form.setValue('permanent', permanent, { shouldDirty: true })
    // The half the choice hides must not keep its old errors.
    form.clearErrors(['prices', 'permanentRunes'])
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 self-start">
        <Checkbox
          id={id}
          checked={values.permanent}
          onCheckedChange={choosePermanent}
          aria-labelledby={`${id}-text`}
          aria-describedby={`${id}-hint`}
          className="size-5 border-field-line bg-background"
        />
        <span className="flex min-w-0 flex-col">
          <span id={`${id}-text`} className="text-sm font-semibold text-foreground">
            Örök rang
          </span>
          <span id={`${id}-hint`} className={hintClass}>
            Nem jár le, ezért egyetlen ára van.
          </span>
        </span>
      </label>

      {values.permanent ? (
        <div className="drop-in flex min-w-0 flex-col gap-2">
          <label htmlFor={`${id}-runes`} className={fieldLabelClass}>
            Ár
          </label>
          {/* A label, so a tap anywhere in the box (the unit too) lands in the field. */}
          <label data-invalid={error ? '' : undefined} className={fieldBoxClass}>
            <input
              id={`${id}-runes`}
              aria-label="Az örök rang ára rúnában"
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-runes-error` : undefined}
              className={cn(boxedInputClass, 'font-semibold tabular-nums')}
              {...form.register('permanentRunes')}
            />
            <span className="text-[13px] text-muted-foreground">rúna</span>
          </label>
          {error && <FieldError id={`${id}-runes-error`}>{error}</FieldError>}
        </div>
      ) : (
        <RankPriceRows form={form} rows={values.prices} />
      )}
    </div>
  )
}
