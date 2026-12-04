import { faPlus, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useRef, useState } from 'react'
import { useFieldArray, type UseFormReturn } from 'react-hook-form'

import { cn } from '@/lib/utils'

import { boxedInputClass, errorClass, fieldBoxClass, fieldLabelClass, ghostButtonClass, inputClass } from './look'
import {
  MAX_PRICE_ROWS,
  priceForPercent,
  rowPercent,
  shortestRow,
  typedDays,
  typedRunes,
  type PriceRow,
} from './priceRows'
import type { RankFormValues } from './rankSchema'
import { IconButton } from './ui'

type RankPriceRowsProps = {
  form: UseFormReturn<RankFormValues>
  /** The rows as typed (the form's watched values). */
  rows: PriceRow[]
}

/**
 * One line per row, on phones too: "Nap" narrow, "Ár" flexible, "Kedvezmény" narrow, then the 44 px remove button. A
 * row without a % field or a remove button keeps the empty cell, so the columns stay put. Below sm the narrow columns
 * and gaps shrink so the price keeps room on a 320-390 px phone (the frame and the card leave ~74 px of padding).
 */
const rowGrid =
  'grid grid-cols-[3.25rem_minmax(0,1fr)_3.5rem_2.75rem] items-center gap-1.5 sm:grid-cols-[4rem_minmax(0,1fr)_4.75rem_2.75rem] sm:gap-2 md:grid-cols-[5rem_minmax(0,1fr)_6rem_2.75rem] md:gap-3'

const EMPTY_ROW: PriceRow = { days: '', runes: '', percent: '' }

/** A whole percent 0..99 as typed: the only kind the helper turns into a price. */
const WHOLE_PERCENT = /^\d{1,2}$/

/**
 * The rank's durations (the "Ár és elérhetőség" card; spec 2026-12-04-rank-durations-design.md): 1 to 4 rows of days
 * and price, and on every row but the shortest a "Kedvezmény" % helper. Typing a whole 0..99 % fills the row's price
 * from the shortest row's per-day price; otherwise the field shows the row's real saving, the shop's own badge. Only
 * the price is ever sent. Each input is named by its row ("2. időtartam ára rúnában"); the visible column labels are
 * one header above the rows.
 */
export function RankPriceRows({ form, rows }: RankPriceRowsProps) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'prices' })
  const errors = form.formState.errors.prices
  const id = useId()
  // The % field being edited, until it loses the focus: the row's price when the edit began (an abandoned edit puts it
  // back) and the typed text. While that text is still the row's percent the field shows it, an emptied one too
  // (elsewhere an empty percent shows the real one, which would come back under the caret while the manager deletes to
  // type a new one).
  const [editing, setEditing] = useState<{ index: number; runes: string; text: string } | null>(null)
  // A removed row takes its focused remove button with it: where the focus goes after the next render (a row's field id
  // for its remove button, or 'add' for "Időtartam"), so it never drops to the page's body.
  const removeButtons = useRef(new Map<string, HTMLButtonElement>())
  const addButton = useRef<HTMLButtonElement>(null)
  const focusAfterRemove = useRef<string | null>(null)

  useEffect(() => {
    const target = focusAfterRemove.current
    if (target === null) return
    const element = target === 'add' ? addButton.current : removeButtons.current.get(target)
    if (!element) return
    focusAfterRemove.current = null
    element.focus()
  })

  // The watched values may lag the field array by a render after an add or remove: never read a missing row.
  const current = fields.map((_, index) => ({ ...EMPTY_ROW, ...rows[index] }))
  const shortest = shortestRow(current)
  const base = shortest === null ? null : { days: typedDays(current[shortest].days), runes: typedRunes(current[shortest].runes) }

  function clearPercents() {
    form.getValues('prices').forEach((_, index) => form.setValue(`prices.${index}.percent`, ''))
  }

  /**
   * A row's days or price typed by hand: its typed % gives way to the real one. An edit of the shortest row, or one
   * that makes another row the shortest, changes every row's base, so every typed % goes.
   */
  function edited(index: number, part: 'days' | 'runes') {
    if (index === shortest || shortestRow(form.getValues('prices')) !== shortest) clearPercents()
    else form.setValue(`prices.${index}.percent`, '')
    // After a refused submit only the edited field is checked again: a duplicate line on another row must go too.
    if (part === 'days' && form.formState.isSubmitted) void form.trigger('prices')
  }

  function typePercent(index: number, typed: string) {
    setEditing((edit) => (edit?.index === index ? { ...edit, text: typed } : { index, runes: current[index].runes, text: typed }))
    form.setValue(`prices.${index}.percent`, typed)
    const percent = typed.trim()
    const days = typedDays(current[index].days)
    if (!WHOLE_PERCENT.test(percent) || base === null || base.runes === 0 || days === 0) return
    form.setValue(`prices.${index}.runes`, String(priceForPercent(base, days, Number(percent))), {
      shouldDirty: true,
      shouldValidate: Boolean(errors?.[index]?.runes),
    })
  }

  /**
   * Leaving a % field: a whole 0..99 keeps the price it gave. Anything else (emptied, "x", "1.") was an abandoned edit:
   * the price goes back to what it was when the edit began, and the field shows the real percent again.
   */
  function leavePercent(index: number) {
    const edit = editing
    setEditing(null)
    if (edit?.index !== index || WHOLE_PERCENT.test(form.getValues(`prices.${index}.percent`).trim())) return
    form.setValue(`prices.${index}.percent`, '')
    if (form.getValues(`prices.${index}.runes`) !== edit.runes) {
      form.setValue(`prices.${index}.runes`, edit.runes, {
        shouldDirty: true,
        shouldValidate: Boolean(errors?.[index]?.runes),
      })
    }
  }

  /** The next row's remove button, else the previous row's; with one row left there is none, so "Időtartam". */
  function removeRow(index: number) {
    const neighbour = fields[index + 1] ?? fields[index - 1]
    focusAfterRemove.current = fields.length - 1 > 1 && neighbour ? neighbour.id : 'add'
    remove(index)
    if (index === shortest) clearPercents()
  }

  const countError = errors?.root?.message ?? errors?.message

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div aria-hidden="true" className={cn(rowGrid, fieldLabelClass)}>
        <span>Nap</span>
        <span>Ár</span>
        <span className="col-span-2">Kedvezmény</span>
      </div>

      {fields.map((field, index) => {
        const n = index + 1
        const row = current[index]
        const rowErrors = errors?.[index]
        const ids = { days: `${id}-${field.id}-days`, runes: `${id}-${field.id}-runes` }
        const error = (part: keyof typeof ids) => `${ids[part]}-error`
        const real = rowPercent(current, index)
        const realText = real > 0 ? String(real) : ''
        const percentOff = base === null || base.runes === 0 || typedDays(row.days) === 0

        return (
          <div key={field.id} role="group" aria-label={`${n}. időtartam`} className="flex min-w-0 flex-col gap-1.5">
            <div className={rowGrid}>
              <input
                id={ids.days}
                aria-label={`${n}. időtartam napja`}
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={rowErrors?.days ? true : undefined}
                aria-describedby={rowErrors?.days ? error('days') : undefined}
                className={cn(inputClass, 'px-2 text-center font-semibold tabular-nums sm:px-2.5')}
                {...form.register(`prices.${index}.days`, { onChange: () => edited(index, 'days') })}
              />
              <div data-invalid={rowErrors?.runes ? '' : undefined} className={cn(fieldBoxClass, 'gap-1.5 px-2.5 sm:gap-2.5 sm:px-3')}>
                <input
                  id={ids.runes}
                  aria-label={`${n}. időtartam ára rúnában`}
                  inputMode="numeric"
                  autoComplete="off"
                  aria-invalid={rowErrors?.runes ? true : undefined}
                  aria-describedby={rowErrors?.runes ? error('runes') : undefined}
                  className={cn(boxedInputClass, 'font-semibold tabular-nums')}
                  {...form.register(`prices.${index}.runes`, { onChange: () => edited(index, 'runes') })}
                />
                {/* Under 360 px the unit gives its room to the digits ("Ár" above names the column). */}
                <span className="text-[13px] text-muted-foreground max-[360px]:hidden">rúna</span>
              </div>
              {index === shortest ? (
                // The shortest row is the base of every percent: nothing to compare it with.
                <span />
              ) : (
                <div
                  className={cn(fieldBoxClass, 'gap-1 px-2 has-disabled:border-border has-disabled:bg-card sm:gap-1.5 sm:px-2.5')}
                >
                  <input
                    aria-label={`${n}. időtartam kedvezménye`}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={2}
                    disabled={percentOff}
                    value={editing?.index === index && editing.text === row.percent ? row.percent : row.percent || realText}
                    onFocus={() => setEditing({ index, runes: row.runes, text: row.percent || realText })}
                    onBlur={() => leavePercent(index)}
                    onChange={(event) => typePercent(index, event.currentTarget.value)}
                    className={cn(boxedInputClass, 'text-right font-semibold tabular-nums disabled:text-muted-foreground')}
                  />
                  <span className="text-[13px] text-muted-foreground">%</span>
                </div>
              )}
              {fields.length > 1 ? (
                <IconButton
                  ref={(button) => {
                    if (button) removeButtons.current.set(field.id, button)
                    else removeButtons.current.delete(field.id)
                  }}
                  icon={faXmark}
                  label={`${n}. időtartam törlése`}
                  size="lg"
                  onClick={() => removeRow(index)}
                />
              ) : (
                <span />
              )}
            </div>
            {rowErrors?.days?.message && (
              <p id={error('days')} role="alert" className={errorClass}>
                {rowErrors.days.message}
              </p>
            )}
            {rowErrors?.runes?.message && (
              <p id={error('runes')} role="alert" className={errorClass}>
                {rowErrors.runes.message}
              </p>
            )}
          </div>
        )
      })}

      {countError && (
        <p role="alert" className={errorClass}>
          {countError}
        </p>
      )}
      {fields.length < MAX_PRICE_ROWS && (
        <button
          ref={addButton}
          type="button"
          onClick={() => append({ ...EMPTY_ROW })}
          className={cn(ghostButtonClass, '-ml-3.5 self-start')}
        >
          <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
          Időtartam
        </button>
      )}
    </div>
  )
}
