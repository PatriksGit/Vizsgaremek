import { faLock } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form'

import { focusRing } from '@/components/app/interactive'
import { FormAlert } from '@/features/auth/FormAlert'
import { discountPercent, HEX_COLOR } from '@/features/ranks/shop'
import { cn } from '@/lib/utils'

import { fieldLabelClass, hintClass, inputClass, readOnlyInputClass } from './look'
import { RankPreviewDialog } from './RankPreviewDialog'
import { PICKER_START, rankSchema, typedRunes, type RankFormValues } from './rankSchema'
import { FormCard, Segmented } from './ui'

type RankFormProps = {
  /** Read once, when the form mounts: a later value never touches typed text (only the caller's form.reset does). */
  defaults: RankFormValues
  /** The LuckPerms group is chosen when the rank is made (the create page); afterwards it is shown read-only. */
  group: { editable: boolean }
  /** LuckPerms' meta colour of the stored rank; null when it has none, or on the create page (no rank yet). */
  luckpermsColor: string | null
  /** The images the preview shows: the saved rank's addresses, or the create page's picked files' object URLs. */
  previewImages: { gifUrl: string | null; prefixUrl: string | null }
  onSubmit: (values: RankFormValues, form: UseFormReturn<RankFormValues>) => Promise<void>
  /**
   * The bottom bar: the page's own actions. `busy` is the form's own sending flag; `openPreview` opens the "Előnézet"
   * popup (the page's "Előnézet" button sits between "Elvetés" and the submit button).
   */
  footer: (form: UseFormReturn<RankFormValues>, busy: boolean, openPreview: () => void) => ReactNode
  /** The Képek card's content (the page's own image tiles), given the form as typed. */
  children: (values: RankFormValues) => ReactNode
}

/** The grid of two fields side by side, each at least 220 px wide (one under the other when narrower), as drawn. */
const fieldPair = 'grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] items-start gap-4'

/**
 * A field's box when something sits inside it beside the input (the "rúna" suffix, the colour swatch): the input's
 * look on the wrapper, its focus ring when the input inside has the focus, a red edge when the field is refused.
 */
const fieldBoxClass =
  'flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-[10px] border border-line bg-background px-3.5 transition-colors focus-within:border-primary/60 focus-within:ring-3 focus-within:ring-primary/20 data-invalid:border-danger'

/** The input inside such a box: no look of its own, 16 px text on phones (no zoom on focus). */
const boxedInputClass = 'h-10.5 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm'

/** A refusal under its field (also under the image tiles, RankImageFields). */
export const errorClass = 'text-[12.5px] text-danger'

/**
 * The bottom bar's buttons, both pages (artboards RangSzerkeszto, UjRang): 10 px apart on the right; on phones one row
 * of equal buttons across the width, 8 px apart (MobilRangSzerkeszto, MobilUjRang). The edit page puts it beside
 * "Rang törlése", the create page alone in the bar.
 */
export const barActionsClass =
  'flex flex-wrap items-center justify-end gap-2.5 max-md:w-full max-md:gap-2 max-md:*:flex-1 max-md:*:px-2'

/** The ids that describe a field (its hint, its error), or undefined when there are none. */
function describedBy(...ids: Array<string | false | undefined>) {
  return ids.filter(Boolean).join(' ') || undefined
}

/** A field: the label above it (13 px, muted), the field, its hint and its refusal under it. */
function LabeledField({
  label,
  htmlFor,
  hint,
  hintId,
  error,
  errorId,
  children,
}: {
  label: string
  htmlFor: string
  hint?: ReactNode
  hintId?: string
  error?: string
  errorId: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={htmlFor} className={fieldLabelClass}>
        {label}
      </label>
      {children}
      {hint && (
        <p id={hintId} className={cn(hintClass, 'leading-normal')}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className={errorClass}>
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * A rank's text, prices, season, colour and images (the edit and create pages; artboards RangSzerkeszto,
 * RangSzerkesztoSzezon, UjRang and their phone versions, 2026-12-03 restyle). From lg two columns: LEFT the cards
 * Alapadatok, Ár és elérhetőség and Képek (the page's tiles), RIGHT one tall card "Mit kap a játékos?"; on phones they
 * stack in that order. Then the form's error line and the page's bottom bar. "Előnézet" in the bar opens the popup
 * with the shop's card built from the typed values (RankPreviewDialog), rendered beside the <form>, never in it.
 */
export function RankForm({ defaults, group, luckpermsColor, previewImages, onSubmit, footer, children }: RankFormProps) {
  const form = useForm<RankFormValues>({ resolver: zodResolver(rankSchema), defaultValues: defaults })
  // The whole form as typed: the preview, the two choices. (form.watch() trips the react-hooks lint.)
  const values: RankFormValues = { ...defaults, ...useWatch({ control: form.control }) }
  const { errors } = form.formState
  // isSubmitting goes false when a second, refused submit ends: a ref set before the request, and our own busy flag.
  const sending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  // A half-typed date reads as '' (validity.badInput): zod cannot tell it from an emptied field, the input can.
  const dateInput = useRef<HTMLInputElement | null>(null)
  const season = form.register('seasonEndsOn')
  const id = useId()
  const ids = {
    name: `${id}-name`,
    group: `${id}-group`,
    hex: `${id}-hex`,
    price30: `${id}-price30`,
    price90: `${id}-price90`,
    discount: `${id}-discount`,
    season: `${id}-season`,
    details: `${id}-details`,
  }
  const hint = (field: string) => `${field}-hint`
  const error = (field: string) => `${field}-error`

  async function send(checked: RankFormValues) {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    try {
      await onSubmit(checked, form)
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  function refused() {
    // A seasonal rank's half-typed date reads as '', which zod calls missing: name the real problem instead (set after
    // zod's errors, so it is not cleared by them). Sending '' would have cleared the season.
    if (dateInput.current?.validity.badInput) {
      form.setError('seasonEndsOn', { message: 'Szezon vége formátuma érvénytelen.' }, { shouldFocus: true })
    }
  }

  // The two choices. The field a choice hides or stops sending must not keep its old error.
  function chooseColor(mode: RankFormValues['colorMode']) {
    form.setValue('colorMode', mode, { shouldDirty: true })
    form.clearErrors('color')
  }

  function chooseSeason(seasonal: boolean) {
    form.setValue('seasonal', seasonal, { shouldDirty: true })
    form.clearErrors('seasonEndsOn')
  }

  const own = values.colorMode === 'own'
  // The create page has no rank yet, so no LuckPerms colour to name; the edit page names it with a swatch, or "(nincs)".
  const lpLabel: ReactNode = group.editable ? (
    'LuckPerms színe'
  ) : luckpermsColor ? (
    <>
      <span aria-hidden="true" className="size-3.5 shrink-0 rounded-[4px]" style={{ backgroundColor: luckpermsColor }} />
      LuckPerms színe{' '}
      <span className="font-mono text-xs font-medium text-soft">{luckpermsColor}</span>
    </>
  ) : (
    'LuckPerms színe (nincs)'
  )
  // An <input type="color"> takes only a full lower-case hex; anything half-typed would show black.
  const picker = (HEX_COLOR.test(values.color.trim()) ? values.color.trim() : PICKER_START).toLowerCase()
  // The 90-day price's real saving a day against three times 30 days (the shop's own sum), once both are whole prices.
  const price30 = typedRunes(values.price30)
  const price90 = typedRunes(values.price90)
  const discount =
    price30 > 0 && price90 > 0
      ? discountPercent(
          [
            { days: 30, runes: price30 },
            { days: 90, runes: price90 },
          ],
          90,
        )
      : 0

  return (
    <>
      <form
        onSubmit={(event: FormEvent) => void form.handleSubmit(send, refused)(event)}
        noValidate
        className="flex min-w-0 flex-col gap-4 md:gap-5"
      >
        <div className="grid items-stretch gap-4 md:gap-5 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4 md:gap-5">
            <FormCard title="Alapadatok">
              <div className={fieldPair}>
                <LabeledField label="Név" htmlFor={ids.name} error={errors.name?.message} errorId={error(ids.name)}>
                  <input
                    id={ids.name}
                    autoComplete="off"
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={describedBy(errors.name && error(ids.name))}
                    className={inputClass}
                    {...form.register('name')}
                  />
                </LabeledField>
                <LabeledField
                  label="LuckPerms csoport"
                  htmlFor={ids.group}
                  hint={group.editable ? 'A LuckPerms csoport neve, ahogy a játékban van. Később nem módosítható.' : undefined}
                  hintId={hint(ids.group)}
                  error={errors.group?.message}
                  errorId={error(ids.group)}
                >
                  {group.editable ? (
                    <input
                      id={ids.group}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={errors.group ? true : undefined}
                      aria-describedby={describedBy(hint(ids.group), errors.group && error(ids.group))}
                      className={cn(inputClass, 'font-mono md:text-[13px]')}
                      {...form.register('group')}
                    />
                  ) : (
                    // Read-only, with a lock: the group is fixed once the rank is made.
                    <div className={cn(readOnlyInputClass, 'focus-within:ring-3 focus-within:ring-primary/20')}>
                      <input
                        id={ids.group}
                        readOnly
                        className="h-10.5 min-w-0 flex-1 bg-transparent outline-none max-md:text-base"
                        {...form.register('group')}
                      />
                      <FontAwesomeIcon icon={faLock} className="size-3.5 shrink-0" aria-hidden="true" />
                    </div>
                  )}
                </LabeledField>
              </div>

              <div className="flex min-w-0 flex-col gap-2">
                {/* The visible label; the radio group is named by Segmented's own (visually hidden) legend. */}
                <span aria-hidden="true" className={fieldLabelClass}>
                  Szín
                </span>
                <Segmented
                  legend="Szín"
                  name={`${id}-color`}
                  options={[
                    { value: 'luckperms', label: lpLabel },
                    { value: 'own', label: 'Saját szín' },
                  ]}
                  value={values.colorMode}
                  onChange={chooseColor}
                />
                {own && (
                  <>
                    <div data-invalid={errors.color ? '' : undefined} className={cn(fieldBoxClass, 'mt-1')}>
                      {/* The swatch IS the picker, bound to the same field as the hex: a pick writes the hex, a typed hex
                          moves the swatch. Drawn 20 px, its tap area 44 px. */}
                      <input
                        type="color"
                        aria-label="Színválasztó"
                        value={picker}
                        onChange={(event) =>
                          form.setValue('color', event.currentTarget.value.toUpperCase(), {
                            shouldDirty: true,
                            shouldValidate: Boolean(errors.color),
                          })
                        }
                        className={cn(
                          '-my-px -mr-3 -ml-3 size-11 shrink-0 cursor-pointer rounded-[10px] border-0 bg-transparent p-3 [&::-moz-color-swatch]:rounded-[6px] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[6px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0',
                          focusRing,
                        )}
                      />
                      <input
                        id={ids.hex}
                        aria-label="Saját szín hex kódja"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={7}
                        placeholder="#RRGGBB"
                        aria-invalid={errors.color ? true : undefined}
                        aria-describedby={describedBy(errors.color && error(ids.hex))}
                        className={cn(boxedInputClass, 'font-mono md:text-[13px]')}
                        {...form.register('color')}
                      />
                    </div>
                    {errors.color?.message && (
                      <p id={error(ids.hex)} role="alert" className={errorClass}>
                        {errors.color.message}
                      </p>
                    )}
                  </>
                )}
              </div>
            </FormCard>

            <FormCard title="Ár és elérhetőség">
              <div className={fieldPair}>
                <LabeledField label="30 nap" htmlFor={ids.price30} error={errors.price30?.message} errorId={error(ids.price30)}>
                  <div data-invalid={errors.price30 ? '' : undefined} className={fieldBoxClass}>
                    <input
                      id={ids.price30}
                      aria-label="30 napos ár rúnában"
                      inputMode="numeric"
                      autoComplete="off"
                      aria-invalid={errors.price30 ? true : undefined}
                      aria-describedby={describedBy(errors.price30 && error(ids.price30))}
                      className={cn(boxedInputClass, 'font-semibold tabular-nums')}
                      {...form.register('price30')}
                    />
                    <span className="text-[13px] text-muted-foreground">rúna</span>
                  </div>
                </LabeledField>
                <LabeledField
                  label="90 nap"
                  htmlFor={ids.price90}
                  hint={
                    discount > 0 && (
                      <>
                        <span className="font-bold text-ok">{`−${discount}%`}</span> a 3 × 30 naphoz képest
                      </>
                    )
                  }
                  hintId={ids.discount}
                  error={errors.price90?.message}
                  errorId={error(ids.price90)}
                >
                  <div data-invalid={errors.price90 ? '' : undefined} className={fieldBoxClass}>
                    <input
                      id={ids.price90}
                      aria-label="90 napos ár rúnában"
                      inputMode="numeric"
                      autoComplete="off"
                      aria-invalid={errors.price90 ? true : undefined}
                      aria-describedby={describedBy(discount > 0 && ids.discount, errors.price90 && error(ids.price90))}
                      className={cn(boxedInputClass, 'font-semibold tabular-nums')}
                      {...form.register('price90')}
                    />
                    <span className="text-[13px] text-muted-foreground">rúna</span>
                  </div>
                </LabeledField>
              </div>

              <div className="flex min-w-0 flex-col gap-2">
                <span aria-hidden="true" className={fieldLabelClass}>
                  Elérhetőség
                </span>
                <Segmented
                  legend="Elérhetőség"
                  name={`${id}-season-choice`}
                  options={[
                    { value: 'year', label: 'Egész évben kapható' },
                    { value: 'season', label: 'Szezonális, lejárati dátummal' },
                  ]}
                  value={values.seasonal ? 'season' : 'year'}
                  onChange={(choice) => chooseSeason(choice === 'season')}
                />
                {values.seasonal && (
                  <div className="mt-1.5">
                    <LabeledField
                      label="Szezon vége"
                      htmlFor={ids.season}
                      hint="Eddig a napig vásárolható meg a rang."
                      hintId={hint(ids.season)}
                      error={errors.seasonEndsOn?.message}
                      errorId={error(ids.season)}
                    >
                      <input
                        id={ids.season}
                        type="date"
                        min="2000-01-01"
                        max="2037-12-31"
                        aria-invalid={errors.seasonEndsOn ? true : undefined}
                        aria-describedby={describedBy(hint(ids.season), errors.seasonEndsOn && error(ids.season))}
                        className={cn(inputClass, 'font-semibold tabular-nums')}
                        {...season}
                        ref={(element: HTMLInputElement | null) => {
                          season.ref(element)
                          dateInput.current = element
                        }}
                      />
                    </LabeledField>
                  </div>
                )}
              </div>
            </FormCard>

            <FormCard title="Képek" className="flex-1">
              {children(values)}
            </FormCard>
          </div>

          <FormCard title="Mit kap a játékos?">
            <div className="flex flex-1 flex-col gap-2">
              <textarea
                id={ids.details}
                rows={10}
                aria-label="Leírás"
                aria-invalid={errors.details ? true : undefined}
                aria-describedby={describedBy(hint(ids.details), errors.details && error(ids.details))}
                className={cn(inputClass, 'min-h-65 flex-1 resize-y py-3 font-mono leading-relaxed md:text-[13px]')}
                {...form.register('details')}
              />
              <p id={hint(ids.details)} className={hintClass}>
                Markdown: # címsor, - lista, **félkövér**.
              </p>
              {errors.details?.message && (
                <p id={error(ids.details)} role="alert" className={errorClass}>
                  {errors.details.message}
                </p>
              )}
            </div>
          </FormCard>
        </div>

        <FormAlert message={errors.root?.server?.message} />
        {footer(form, busy, () => setPreviewOpen(true))}
      </form>

      <RankPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        values={values}
        group={values.group}
        luckpermsColor={luckpermsColor}
        gifUrl={previewImages.gifUrl}
        prefixUrl={previewImages.prefixUrl}
      />
    </>
  )
}
