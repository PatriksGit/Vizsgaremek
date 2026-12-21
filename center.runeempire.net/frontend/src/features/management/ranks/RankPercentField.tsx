import { useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import { NumberInput } from '@/components/app/NumberInput'
import { boxedInputClass, fieldBoxClass } from '@/features/management/shared/look'
import { cn } from '@/lib/utils'

import { priceForPercent, rowPercent, typedDays, typedRunes, type PriceRow } from './priceRows'
import type { RankFormValues } from './rankSchema'

/** A whole percent 0..99 as typed: the only kind the helper turns into a price. */
const WHOLE_PERCENT = /^\d{1,2}$/

type RankPercentFieldProps = {
  form: UseFormReturn<RankFormValues>
  /** Every row as typed, which of them is this one, and the shortest one (the base of every percent; null: none yet). */
  rows: PriceRow[]
  index: number
  shortest: number | null
  describedBy: string
  className?: string
}

/**
 * A price row's "Kedvezmény" %, on every row but the shortest: typing a whole 0..99 fills the row's price from the
 * shortest row's per-day price; otherwise the field shows the row's real saving, the shop's own badge. Only the price is
 * ever sent.
 */
export function RankPercentField({ form, rows, index, shortest, describedBy, className }: RankPercentFieldProps) {
  const row = rows[index]
  const days = typedDays(row.days)
  const base = shortest === null ? null : { days: typedDays(rows[shortest].days), runes: typedRunes(rows[shortest].runes) }
  const real = rowPercent(rows, index)
  const shown = row.percent || (real > 0 ? String(real) : '')
  // While the field is edited, until it loses the focus: the row's price when the edit began (an abandoned edit puts it
  // back) and the typed text. While that text is still the row's percent the field shows it, an emptied one too
  // (elsewhere an empty percent shows the real one, which would come back under the caret while the manager deletes to
  // type a new one).
  const [editing, setEditing] = useState<{ runes: string; text: string } | null>(null)

  /**
   * A whole 0..99 fills the price. Anything else (emptied, "x", "1.") puts back at once the price from before the edit:
   * Enter saves without leaving the field, and a price nobody typed must not be in it.
   */
  function type(text: string) {
    const before = editing?.runes ?? row.runes
    setEditing({ runes: before, text })
    form.setValue(`prices.${index}.percent`, text)
    if (base === null) return
    const percent = text.trim()
    form.setValue(
      `prices.${index}.runes`,
      WHOLE_PERCENT.test(percent) ? String(priceForPercent(base, days, Number(percent))) : before,
      { shouldDirty: true, shouldValidate: Boolean(form.formState.errors.prices?.[index]?.runes) },
    )
  }

  /** One that holds no whole 0..99 was an abandoned edit and shows the real percent again. */
  function leave() {
    setEditing(null)
    if (!WHOLE_PERCENT.test(form.getValues(`prices.${index}.percent`).trim())) form.setValue(`prices.${index}.percent`, '')
  }

  return (
    <label
      className={cn(fieldBoxClass, 'gap-1 px-2 has-disabled:border-border has-disabled:bg-card sm:gap-1.5 sm:px-2.5', className)}
    >
      <span className="hidden text-[13px] text-muted-foreground @max-3xs:inline">Kedvezmény</span>
      <NumberInput
        // Not registered (never sent); named, so a save's answer can give it the focus back like the others.
        name={`prices.${index}.percent`}
        aria-label={`${index + 1}. időtartam kedvezménye`}
        autoComplete="off"
        maxLength={2}
        aria-describedby={describedBy}
        disabled={base === null || base.runes === 0 || days === 0}
        value={editing?.text === row.percent ? row.percent : shown}
        onFocus={() => setEditing({ runes: row.runes, text: shown })}
        onBlur={leave}
        onChange={(event) => type(event.currentTarget.value)}
        className={cn(boxedInputClass, 'text-right font-semibold tabular-nums disabled:text-muted-foreground')}
      />
      <span className="text-[13px] text-muted-foreground">%</span>
    </label>
  )
}
