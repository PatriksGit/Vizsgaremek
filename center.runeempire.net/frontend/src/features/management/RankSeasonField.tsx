import { useId } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import { cn } from '@/lib/utils'

import { Segmented } from './controls'
import { LabeledField } from './LabeledField'
import { fieldLabelClass, inputClass } from './look'
import { SEASON_FIRST, SEASON_LAST, type RankFormValues } from './rankSchema'

/** When the rank sells: all year, or until a last day. */
export function RankSeasonField({ form, values }: { form: UseFormReturn<RankFormValues>; values: RankFormValues }) {
  const id = useId()

  function choose(choice: 'year' | 'season') {
    form.setValue('seasonal', choice === 'season', { shouldDirty: true })
    // The field the choice hides must not keep its old error.
    form.clearErrors('seasonEndsOn')
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span aria-hidden="true" className={fieldLabelClass}>
        Elérhetőség
      </span>
      <Segmented
        legend="Elérhetőség"
        name={`${id}-choice`}
        options={[
          { value: 'year', label: 'Egész évben kapható' },
          { value: 'season', label: 'Szezonális, lejárati dátummal' },
        ]}
        value={values.seasonal ? 'season' : 'year'}
        onChange={choose}
      />
      {values.seasonal && (
        <div className="drop-in mt-1.5">
          <LabeledField
            label="Szezon vége"
            hint="Eddig a napig vásárolható meg a rang."
            error={form.formState.errors.seasonEndsOn?.message}
          >
            {(field) => (
              <input
                {...field}
                type="date"
                min={SEASON_FIRST}
                max={SEASON_LAST}
                className={cn(inputClass, 'font-semibold tabular-nums')}
                {...form.register('seasonEndsOn')}
              />
            )}
          </LabeledField>
        </div>
      )}
    </div>
  )
}
