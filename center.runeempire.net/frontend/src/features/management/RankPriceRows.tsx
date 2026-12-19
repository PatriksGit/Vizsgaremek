import { faPlus, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useRef, useState } from 'react'
import { useFieldArray, type UseFormReturn } from 'react-hook-form'

import { FieldError } from '@/components/ui/field'
import { cn } from '@/lib/utils'

import { boxedInputClass, fieldBoxClass, fieldLabelClass, ghostButtonClass, hintClass, inputClass } from './look'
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
import { IconButton } from './controls'

type RankPriceRowsProps = {
  form: UseFormReturn<RankFormValues>
  /** The rows as typed (the form's watched values). */
  rows: PriceRow[]
}

/**
 * One line per row: "Nap" narrow, "Ár" flexible, "Kedvezmény" narrow, then the 44 px remove button. A row without a %
 * field or a remove button keeps the empty cell, so the columns stay put. Below sm the narrow columns and gaps shrink so
 * the price keeps room on a 360-390 px phone (the frame and the card leave ~74 px of padding). In a list narrower than
 * 16rem (a 320 px phone, or a large browser text size: 200% on a 390 px phone leaves under 8rem) one line cannot hold
 * all four: each row stacks (see narrow), so nothing sticks out and every field keeps its room.
 */
const rowGrid =
  'grid grid-cols-[3.25rem_minmax(0,1fr)_4rem_2.75rem] items-center gap-1.5 sm:grid-cols-[4rem_minmax(0,1fr)_4.75rem_2.75rem] sm:gap-2 md:grid-cols-[5rem_minmax(0,1fr)_6rem_2.75rem] md:gap-3 @max-3xs:grid-cols-[minmax(0,1fr)_2.75rem]'

/**
 * The stacked row of a narrow list (a container query on the list's @container): the days and the remove button on the
 * first line, then the price and the % field (with its own "Kedvezmény" label) each across the whole width. The header
 * keeps only "Nap": the price box says "rúna"; the shortest row's empty % cell and a lone row's empty remove cell drop.
 */
const narrow = {
  header: '@max-3xs:hidden',
  price: '@max-3xs:col-span-2',
  percent: '@max-3xs:col-span-2',
  remove: '@max-3xs:col-start-2 @max-3xs:row-start-1',
  empty: '@max-3xs:hidden',
}

const EMPTY_ROW: PriceRow = { days: '', runes: '', percent: '' }

/** A whole percent 0..99 as typed: the only kind the helper turns into a price. */
const WHOLE_PERCENT = /^\d{1,2}$/

/**
 * The rank's durations (the "Ár és elérhetőség" card; spec 2026-12-04-rank-durations-design.md): 1 to 4 rows of days
 * and price, and on every row but the shortest a "Kedvezmény" % helper. Typing a whole 0..99 % fills the row's price
 * from the shortest row's per-day price; otherwise the field shows the row's real saving, the shop's own badge. Only
 * the price is ever sent. Each input is named by its row ("2. időtartam ára rúnában"); the visible column labels are
 * one header above the rows. What is wrong stands in one line under the list, in the hint's place, so nothing moves: the
 * first wrong field by its row; every wrong field has its red edge, and its own text for a screen reader.
 */
export function RankPriceRows({ form, rows }: RankPriceRowsProps) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'prices' })
  const errors = form.formState.errors.prices
  const id = useId()
  const hintId = `${id}-percent-hint`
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
  // The row "Időtartam" just added: it drops in (drop-in) once, then this clears -- why: a save's form.reset gives every
  // row a new field id and remounts it, so an animation keyed to the mount alone would replay on each Mentés.
  const [added, setAdded] = useState<number | null>(null)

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

  /**
   * A whole 0..99 fills the price. Anything else (emptied, "x", "1.") puts back at once the price from before the edit:
   * Enter saves without leaving the field, and a price nobody typed must not be in it.
   */
  function typePercent(index: number, typed: string) {
    const before = editing?.index === index ? editing.runes : current[index].runes
    setEditing({ index, runes: before, text: typed })
    form.setValue(`prices.${index}.percent`, typed)
    if (base === null) return
    const percent = typed.trim()
    const filled = () => String(priceForPercent(base, typedDays(current[index].days), Number(percent)))
    form.setValue(`prices.${index}.runes`, WHOLE_PERCENT.test(percent) ? filled() : before, {
      shouldDirty: true,
      shouldValidate: Boolean(errors?.[index]?.runes),
    })
  }

  /** Leaving a % field: one that holds no whole 0..99 was an abandoned edit and shows the real percent again. */
  function leavePercent(index: number) {
    setEditing(null)
    if (!WHOLE_PERCENT.test(form.getValues(`prices.${index}.percent`).trim())) form.setValue(`prices.${index}.percent`, '')
  }

  /** The next row's remove button, else the previous row's; with one row left there is none, so "Időtartam". */
  function removeRow(index: number) {
    const neighbour = fields[index + 1] ?? fields[index - 1]
    focusAfterRemove.current = fields.length - 1 > 1 && neighbour ? neighbour.id : 'add'
    remove(index)
    if (index === shortest) clearPercents()
  }

  const countError = errors?.root?.message ?? errors?.message
  const wrongRow = fields.findIndex((_, index) => errors?.[index]?.days ?? errors?.[index]?.runes)
  const wrongField = errors?.[wrongRow]?.days ?? errors?.[wrongRow]?.runes

  return (
    <div className="@container flex min-w-0 flex-col gap-2">
      <div aria-hidden="true" className={cn(rowGrid, fieldLabelClass)}>
        <span>Nap</span>
        <span className={narrow.header}>Ár</span>
        <span className={cn('col-span-2', narrow.header)}>Kedvezmény</span>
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
          <div
            key={field.id}
            role="group"
            aria-label={`${n}. időtartam`}
            onAnimationEnd={index === added ? () => setAdded(null) : undefined}
            className={cn(
              'flex min-w-0 flex-col gap-1.5',
              // Stacked rows need a seam between them, or one duration's lines run into the next one's.
              index > 0 && '@max-3xs:mt-1 @max-3xs:border-t @max-3xs:border-border @max-3xs:pt-3',
              index === added && 'drop-in',
            )}
          >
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
              {/* A label, so a tap anywhere in the box (the unit too) lands in the field. */}
              <label
                data-invalid={rowErrors?.runes ? '' : undefined}
                className={cn(fieldBoxClass, 'gap-1.5 px-2.5 sm:gap-2.5 sm:px-3', narrow.price)}
              >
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
                {/* In a one-line list under 18rem (a 330-360 px phone) the unit gives its room to the digits ("Ár" above
                    names the column); a stacked row has the room, and no "Ár" above it. */}
                <span className="text-[13px] text-muted-foreground @min-3xs:@max-[18rem]:hidden">rúna</span>
              </label>
              {index === shortest ? (
                // The shortest row is the base of every percent: nothing to compare it with.
                <span className={narrow.empty} />
              ) : (
                <label
                  className={cn(
                    fieldBoxClass,
                    'gap-1 px-2 has-disabled:border-border has-disabled:bg-card sm:gap-1.5 sm:px-2.5',
                    narrow.percent,
                  )}
                >
                  <span className="hidden text-[13px] text-muted-foreground @max-3xs:inline">Kedvezmény</span>
                  <input
                    // Not registered (never sent); named, so a save's answer can give it the focus back like the others.
                    name={`prices.${index}.percent`}
                    aria-label={`${n}. időtartam kedvezménye`}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={2}
                    aria-describedby={hintId}
                    disabled={percentOff}
                    value={editing?.index === index && editing.text === row.percent ? row.percent : row.percent || realText}
                    onFocus={() => setEditing({ index, runes: row.runes, text: row.percent || realText })}
                    onBlur={() => leavePercent(index)}
                    onChange={(event) => typePercent(index, event.currentTarget.value)}
                    className={cn(boxedInputClass, 'text-right font-semibold tabular-nums disabled:text-muted-foreground')}
                  />
                  <span className="text-[13px] text-muted-foreground">%</span>
                </label>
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
                  className={narrow.remove}
                />
              ) : (
                <span className={narrow.empty} />
              )}
            </div>
            {rowErrors?.days?.message && (
              <FieldError id={error('days')} className="sr-only">
                {rowErrors.days.message}
              </FieldError>
            )}
            {rowErrors?.runes?.message && (
              <FieldError id={error('runes')} className="sr-only">
                {rowErrors.runes.message}
              </FieldError>
            )}
          </div>
        )
      })}

      {/* One cell for both, so the hint keeps its room (two lines on a phone) under what is wrong. */}
      <div className="grid min-h-5 *:col-start-1 *:row-start-1">
        {fields.length > 1 && (
          <p id={hintId} className={cn(hintClass, (countError || wrongField) && 'invisible')}>
            A kedvezmény a legrövidebb időtartam napi árához képest számol.
          </p>
        )}
        {countError ? (
          <FieldError className="m-0">{countError}</FieldError>
        ) : (
          wrongField && (
            <p aria-hidden="true" className="text-[13px] leading-4 font-medium text-danger">
              {`${wrongRow + 1}. időtartam: ${wrongField.message}`}
            </p>
          )
        )}
      </div>
      {fields.length < MAX_PRICE_ROWS && (
        <button
          ref={addButton}
          type="button"
          onClick={() => {
            setAdded(fields.length)
            append({ ...EMPTY_ROW })
          }}
          className={cn(ghostButtonClass, '-ml-3.5 self-start')}
        >
          <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
          Időtartam
        </button>
      )}
    </div>
  )
}
