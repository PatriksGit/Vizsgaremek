import { faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { TextField } from '@/features/auth/fields'
import { FormAlert } from '@/features/auth/FormAlert'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { HEX_COLOR, PICKER_START, rankSchema, type RankFormValues } from './rankSchema'
import { Card } from './ui'

type RankFormProps = {
  /** Read once, when the form mounts: a later value never touches typed text (only the caller's form.reset does). */
  defaults: RankFormValues
  /** The LuckPerms group is chosen when the rank is made; afterwards it is shown read-only. */
  group: { editable: boolean }
  /** LuckPerms' meta colour of the stored rank (null: it has none); undefined on the create page, with no rank yet. */
  luckpermsColor?: string | null
  onSubmit: (values: RankFormValues, form: UseFormReturn<RankFormValues>) => Promise<void>
  /** The live preview beside the form (below it on phones), given the form as typed. */
  preview: (values: RankFormValues) => ReactNode
  /** The bottom row: the submit button and the page's own actions. `busy` is the form's own sending flag. */
  footer: (form: UseFormReturn<RankFormValues>, busy: boolean) => ReactNode
  /** The Képek card's content: the page's own image pickers. */
  children: ReactNode
}

/** TextField's input look, for the fields composed by hand here (the textarea, the hex beside the picker). */
const inputLook =
  'rounded-lg border border-white/10 bg-black/40 px-3.5 text-base text-foreground shadow-[inset_0_1px_3px_rgb(0_0_0/0.35)] transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20'

const cardBody = 'flex flex-col gap-4 px-5 pb-5'

/** "Vissza a rangokhoz" above both rank pages, on every width (the frame's menu is a tap away only on desktop). */
export function BackToRanks() {
  return (
    <Link
      to={MANAGEMENT_PAGES.ranks}
      onClick={blurAfterPointerClick}
      className={cn(
        'inline-flex items-center gap-2 self-start rounded-md text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground max-md:-my-3 max-md:min-h-11',
        focusRing,
      )}
    >
      <FontAwesomeIcon icon={faArrowLeft} className="size-3.5" aria-hidden="true" />
      Vissza a rangokhoz
    </Link>
  )
}

/** One of a two-way choice (the colour, the season): a bordered row, gold-edged while chosen, at least 48 px tall. */
function Choice({ name, checked, onChoose, children }: { name: string; checked: boolean; onChoose: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-12 min-w-0 flex-[1_1_13.75rem] cursor-pointer items-center gap-2.5 rounded-lg border border-line px-3.5 font-bold text-foreground transition-colors has-checked:border-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      <input type="radio" name={name} checked={checked} onChange={onChoose} className="size-4.5 shrink-0 accent-primary outline-none" />
      {children}
    </label>
  )
}

/**
 * A rank's text, prices, season and colour (edit and create pages; artboard RankEdit): from lg two columns, the form's
 * cards (3/5) and the live preview (2/5); on phones the preview comes below the form. Cards: Alapadatok (Név, LuckPerms
 * csoport, Szín), Ár és elérhetőség, Mit kap a játékos?, Képek (the page's pickers); then the page's bottom row.
 */
export function RankForm({ defaults, group, luckpermsColor, onSubmit, preview, footer, children }: RankFormProps) {
  const form = useForm<RankFormValues>({ resolver: zodResolver(rankSchema), defaultValues: defaults })
  // The whole form as typed: the preview, the two choices. (form.watch() trips the react-hooks lint.)
  const values: RankFormValues = { ...defaults, ...useWatch({ control: form.control }) }
  const { errors } = form.formState
  // isSubmitting goes false when a second, refused submit ends: a ref set before the request, and our own busy flag.
  const sending = useRef(false)
  const [busy, setBusy] = useState(false)
  // A half-typed date reads as '' (validity.badInput): zod cannot tell it from an emptied field, the input can.
  const dateInput = useRef<HTMLInputElement | null>(null)
  const season = form.register('seasonEndsOn')
  const colorName = useId()
  const seasonName = useId()
  const hexId = useId()
  const detailsId = useId()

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
  const lpLabel = luckpermsColor === undefined ? 'LuckPerms színe' : `LuckPerms színe (${luckpermsColor ?? 'nincs'})`
  // An <input type="color"> takes only a full lower-case hex; anything half-typed would show black.
  const picker = (HEX_COLOR.test(values.color.trim()) ? values.color.trim() : PICKER_START).toLowerCase()

  return (
    <div className="grid items-start gap-4 lg:grid-cols-5">
      <form
        onSubmit={(event: FormEvent) => void form.handleSubmit(send, refused)(event)}
        noValidate
        className="flex min-w-0 flex-col gap-4 lg:col-span-3"
      >
        <Card title="Alapadatok">
          <div className={cardBody}>
            <div className="grid gap-4 md:grid-cols-2 md:gap-x-5">
              <TextField label="Név" autoComplete="off" error={errors.name?.message} {...form.register('name')} />
              <TextField
                label="LuckPerms csoport"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                readOnly={!group.editable}
                description={group.editable ? 'A LuckPerms csoport neve, ahogy a játékban van. Később nem módosítható.' : undefined}
                error={errors.group?.message}
                {...form.register('group')}
                className={cn('font-mono', !group.editable && 'text-muted-foreground')}
              />
            </div>
            <fieldset className="flex min-w-0 flex-col gap-3">
              <legend className="mb-3 text-sm leading-snug font-medium text-foreground">Szín</legend>
              <div className="flex flex-wrap gap-3">
                <Choice name={colorName} checked={!own} onChoose={() => chooseColor('luckperms')}>
                  {luckpermsColor && (
                    <span aria-hidden="true" className="size-4 shrink-0 rounded-sm border border-line" style={{ backgroundColor: luckpermsColor }} />
                  )}
                  {lpLabel}
                </Choice>
                <Choice name={colorName} checked={own} onChoose={() => chooseColor('own')}>
                  Saját szín
                </Choice>
              </div>
              {own && (
                <Field data-invalid={errors.color ? true : undefined}>
                  <FieldLabel htmlFor={hexId} className="text-foreground">
                    Színkód
                  </FieldLabel>
                  <div className="flex items-center gap-2.5">
                    {/* Bound to the same field as the hex box: a pick writes the hex, a typed hex moves the picker. */}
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
                      className="size-11 shrink-0 cursor-pointer rounded-lg border border-line bg-sunken p-0.5"
                    />
                    <Input
                      id={hexId}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={7}
                      placeholder="#RRGGBB"
                      aria-invalid={errors.color ? true : undefined}
                      aria-describedby={errors.color ? `${hexId}-error` : undefined}
                      className={cn(inputLook, 'h-11 max-w-40 font-mono md:h-10 md:text-base')}
                      {...form.register('color')}
                    />
                  </div>
                  <FieldError id={`${hexId}-error`}>{errors.color?.message}</FieldError>
                </Field>
              )}
            </fieldset>
          </div>
        </Card>

        <Card title="Ár és elérhetőség">
          <div className={cardBody}>
            <div className="grid gap-4 md:grid-cols-2 md:gap-x-5">
              <TextField label="30 nap (rúna)" inputMode="numeric" autoComplete="off" error={errors.price30?.message} {...form.register('price30')} />
              <TextField label="90 nap (rúna)" inputMode="numeric" autoComplete="off" error={errors.price90?.message} {...form.register('price90')} />
            </div>
            <fieldset className="flex min-w-0 flex-wrap gap-3">
              <legend className="sr-only">Meddig kapható</legend>
              <Choice name={seasonName} checked={!values.seasonal} onChoose={() => chooseSeason(false)}>
                Egész évben kapható
              </Choice>
              <Choice name={seasonName} checked={values.seasonal} onChoose={() => chooseSeason(true)}>
                Szezonális, lejárati dátummal
              </Choice>
            </fieldset>
            {values.seasonal && (
              <div className="grid gap-4 md:grid-cols-2 md:gap-x-5">
                <TextField
                  label="Szezon vége"
                  type="date"
                  min="2000-01-01"
                  max="2037-12-31"
                  error={errors.seasonEndsOn?.message}
                  {...season}
                  ref={(element: HTMLInputElement | null) => {
                    season.ref(element)
                    dateInput.current = element
                  }}
                />
              </div>
            )}
          </div>
        </Card>

        <Card title="Mit kap a játékos?">
          <div className={cardBody}>
            <Field data-invalid={errors.details ? true : undefined}>
              <textarea
                id={detailsId}
                rows={10}
                aria-label="Leírás"
                aria-invalid={errors.details ? true : undefined}
                aria-describedby={errors.details ? `${detailsId}-hint ${detailsId}-error` : `${detailsId}-hint`}
                className={cn(inputLook, 'min-h-60 w-full resize-y py-2.5 leading-relaxed')}
                {...form.register('details')}
              />
              <FieldDescription id={`${detailsId}-hint`}>Markdown: # címsor, - lista, **félkövér**.</FieldDescription>
              <FieldError id={`${detailsId}-error`}>{errors.details?.message}</FieldError>
            </Field>
          </div>
        </Card>

        <Card title="Képek">
          <div className={cardBody}>{children}</div>
        </Card>

        <FormAlert message={errors.root?.server?.message} />
        {footer(form, busy)}
      </form>

      {/* Beside the <form>, not in it: Enter on the preview's duration switch must not submit the form. */}
      <div className="min-w-0 lg:col-span-2">{preview(values)}</div>
    </div>
  )
}
