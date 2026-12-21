import { faPlus, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useRef, useState } from 'react'
import { useFieldArray, type UseFormReturn } from 'react-hook-form'

import { fieldLabelClass, hintClass } from '@/components/app/fieldText'
import { NumberInput } from '@/components/app/NumberInput'
import { FieldError } from '@/components/ui/field'
import { IconButton } from '@/features/management/shared/controls'
import { boxedInputClass, fieldBoxClass, ghostButtonClass, inputClass } from '@/features/management/shared/look'
import { cn } from '@/lib/utils'

import { MAX_PRICE_ROWS, shortestRow, type PriceRow } from './priceRows'
import { RankPercentField } from './RankPercentField'
import type { RankFormValues } from './rankSchema'

type RankPriceRowsProps = {
  form: UseFormReturn<RankFormValues>
  /** The rows as typed (the form's watched values). */
  rows: PriceRow[]
}

/**
 * One line per row: "Nap" narrow, "Ár" flexible, "Kedvezmény" narrow, then the 44 px remove button. A row without a %
 * field or a remove button keeps the empty cell, so the columns stay put. Below sm the narrow columns and gaps shrink so
 * the price keeps room on a 360-390 px phone (the frame and the card leave ~74 px of padding); the widest ones
 * follow the list, not the window: at 1024 px the editor's two columns leave the list 23rem. In a list narrower than
 * 16rem (a 320 px phone, or a large browser text size: 200% on a 390 px phone leaves under 8rem) one line cannot hold
 * all four: each row stacks (see narrow), so nothing sticks out and every field keeps its room.
 */
const rowGrid =
  'grid grid-cols-[3.25rem_minmax(0,1fr)_4rem_2.75rem] items-center gap-1.5 sm:grid-cols-[4rem_minmax(0,1fr)_4.75rem_2.75rem] sm:gap-2 @md:grid-cols-[5rem_minmax(0,1fr)_6rem_2.75rem] @md:gap-3 @max-3xs:grid-cols-[minmax(0,1fr)_2.75rem]'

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

/**
 * The rank's durations (the "Ár és elérhetőség" card; spec 2026-12-04-rank-durations-design.md): 1 to 4 rows of days
 * and price, and on every row but the shortest a "Kedvezmény" % helper (RankPercentField). Each input is named by its
 * row ("2. időtartam ára rúnában"); the visible column labels are one header above the rows. What is wrong stands in one
 * line under the list, in the hint's place, so nothing moves: the first wrong field by its row; every wrong field has its
 * red edge, and its own text for a screen reader.
 */
export function RankPriceRows({ form, rows }: RankPriceRowsProps) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'prices' })
  const errors = form.formState.errors.prices
  const id = useId()
  const hintId = `${id}-percent-hint`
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
        const rowErrors = errors?.[index]
        const ids = { days: `${id}-${field.id}-days`, runes: `${id}-${field.id}-runes` }
        const error = (part: keyof typeof ids) => `${ids[part]}-error`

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
              <NumberInput
                id={ids.days}
                aria-label={`${n}. időtartam napja`}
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
                <NumberInput
                  id={ids.runes}
                  aria-label={`${n}. időtartam ára rúnában`}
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
                <RankPercentField
                  form={form}
                  rows={current}
                  index={index}
                  shortest={shortest}
                  describedBy={hintId}
                  className={narrow.percent}
                />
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
