import { useId, type ReactNode } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import { focusRing } from '@/components/app/interactive'
import { FieldError } from '@/components/ui/field'
import { HEX_COLOR } from '@/features/ranks/shop'
import { cn } from '@/lib/utils'

import { Segmented } from './controls'
import { boxedInputClass, fieldBoxClass, fieldLabelClass } from './look'
import { PICKER_START, type RankFormValues } from './rankSchema'

/** The rank's colour: LuckPerms' own (`luckpermsLabel` names it), or its own hex, typed or picked. */
export function RankColorField({
  form,
  values,
  luckpermsLabel,
}: {
  form: UseFormReturn<RankFormValues>
  values: RankFormValues
  luckpermsLabel: ReactNode
}) {
  const id = useId()
  const error = form.formState.errors.color?.message
  const typed = values.color.trim()
  // An <input type="color"> takes only a full lower-case hex; anything half-typed would show black.
  const picker = (HEX_COLOR.test(typed) ? typed : PICKER_START).toLowerCase()

  function choose(mode: RankFormValues['colorMode']) {
    form.setValue('colorMode', mode, { shouldDirty: true })
    // The field the choice hides must not keep its old error.
    form.clearErrors('color')
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* The visible label; the radio group is named by Segmented's own (visually hidden) legend. */}
      <span aria-hidden="true" className={fieldLabelClass}>
        Szín
      </span>
      <Segmented
        legend="Szín"
        name={`${id}-mode`}
        options={[
          { value: 'luckperms', label: luckpermsLabel },
          { value: 'own', label: 'Saját szín' },
        ]}
        value={values.colorMode}
        onChange={choose}
      />
      {values.colorMode === 'own' && (
        <>
          <div data-invalid={error ? '' : undefined} className={cn(fieldBoxClass, 'drop-in mt-1')}>
            {/* The swatch IS the picker, bound to the same field as the hex: a pick writes the hex, a typed hex moves
                the swatch. Drawn 20 px, its tap area 44 px. */}
            <input
              type="color"
              aria-label="Színválasztó"
              value={picker}
              onChange={(event) =>
                form.setValue('color', event.currentTarget.value.toUpperCase(), { shouldDirty: true, shouldValidate: Boolean(error) })
              }
              className={cn(
                '-my-px -mr-3 -ml-3 size-11 shrink-0 cursor-pointer rounded-[10px] border-0 bg-transparent p-3 [&::-moz-color-swatch]:rounded-[6px] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[6px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0',
                focusRing,
              )}
            />
            <input
              aria-label="Saját szín hex kódja"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={7}
              placeholder="#RRGGBB"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              className={cn(boxedInputClass, 'font-mono md:pointer-fine:text-[13px]')}
              {...form.register('color')}
            />
          </div>
          <FieldError id={`${id}-error`}>{error}</FieldError>
        </>
      )}
    </div>
  )
}
