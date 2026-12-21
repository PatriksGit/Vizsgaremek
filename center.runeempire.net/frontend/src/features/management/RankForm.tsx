import { faLock } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState, type BaseSyntheticEvent, type ReactNode } from 'react'
import { useForm, useWatch, type FieldErrors, type UseFormReturn } from 'react-hook-form'

import { dismissError } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { FormCard } from './cards'
import { PopupDialog } from './dialogs'
import { LabeledField } from './LabeledField'
import { inputClass, readOnlyInputClass } from './look'
import { RankColorField } from './RankColorField'
import { RankDetailsCard, type DetailsView } from './RankDetailsCard'
import { RankLivePreview } from './RankLivePreview'
import { RankPriceFields } from './RankPriceFields'
import { rankSchema, type RankFormValues } from './rankSchema'
import { RankSeasonField } from './RankSeasonField'

type RankFormProps = {
  /** Read once, when the form mounts: a later value never touches typed text (only the caller's form.reset does). */
  defaults: RankFormValues
  /** The create page: the LuckPerms group is chosen now; afterwards it is shown read-only. */
  isNew?: boolean
  /** LuckPerms' meta colour of the stored rank; null when it has none, or on the create page (no rank yet). */
  luckpermsColor: string | null
  /** The images the preview shows: the saved rank's addresses, or the create page's picked files' object URLs. */
  previewImages: { gifUrl: string | null; prefixUrl: string | null }
  onSubmit: (values: RankFormValues, form: UseFormReturn<RankFormValues>) => Promise<void>
  /** The bottom bar (StickyActions, RankActions). `busy` is the form's own sending flag; `openPreview` opens the popup. */
  footer: (form: UseFormReturn<RankFormValues>, busy: boolean, openPreview: () => void) => ReactNode
  /** The Képek card's content (the page's own image tiles), given the form as typed. */
  children: (values: RankFormValues) => ReactNode
}

/** LuckPerms' colour in the colour choice: a stored rank's is named with a swatch, or "(nincs)"; a new rank has none yet. */
function luckpermsLabel(isNew: boolean, color: string | null): ReactNode {
  if (isNew) return 'LuckPerms színe'
  if (!color) return 'LuckPerms színe (nincs)'
  return (
    <span className="min-w-0">
      LuckPerms színe{' '}
      {/* The swatch stays with the code it shows when the label takes two lines. */}
      <span className="ml-1 inline-flex items-center gap-1.5 font-mono text-xs font-medium whitespace-nowrap text-soft">
        <span aria-hidden="true" className="size-3.5 shrink-0 rounded-[4px]" style={{ backgroundColor: color }} />
        {color}
      </span>
    </span>
  )
}

/**
 * A rank's text, prices, season, colour and images (the edit and create pages; artboards RangSzerkeszto,
 * RangSzerkesztoSzezon, UjRang and their phone versions, 2026-12-03 restyle). From lg two columns: LEFT the cards
 * Alapadatok, Ár és elérhetőség and Képek (the page's tiles), RIGHT one tall card "Mit kap a játékos?"; on phones they
 * stack in that order. Then the page's bottom bar. "Előnézet" in the bar opens the popup with the shop's card built from
 * the typed values (RankLivePreview), rendered beside the <form>, never in it: Enter on the card's duration switch must
 * not submit the form.
 */
export function RankForm({
  defaults,
  isNew = false,
  luckpermsColor,
  previewImages,
  onSubmit,
  footer,
  children,
}: RankFormProps) {
  const form = useForm<RankFormValues>({ resolver: zodResolver(rankSchema), defaultValues: defaults })
  // The whole form as typed: the preview, the two choices. (form.watch() trips the react-hooks lint.) Partial only to
  // TypeScript: every field has a default value, and no field is ever unregistered.
  const values = useWatch({ control: form.control }) as RankFormValues
  // formState is a proxy: isDirty must be read during render to be subscribed to (the page's footer reads it too).
  const { errors } = form.formState
  // isSubmitting goes false when a second, refused submit ends: a ref set before the request, and our own busy flag.
  const sending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [detailsView, setDetailsView] = useState<DetailsView>('text')

  async function send(checked: RankFormValues) {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    // What the last try said must not stand beside this one's answer.
    dismissError()
    try {
      await onSubmit(checked, form)
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  function refused(errors: FieldErrors<RankFormValues>, event?: BaseSyntheticEvent) {
    // The hidden textarea cannot take the focus react-hook-form gives it: show it first (the focus follows in its timeout).
    if (errors.details) setDetailsView('text')
    // A half-typed date reads as '', which zod calls missing; only the input itself can tell (validity.badInput). Name
    // the real problem instead (set after zod's errors, so it is not cleared by them).
    const date = (event?.target as HTMLFormElement).elements.namedItem('seasonEndsOn')
    if (date instanceof HTMLInputElement && date.validity.badInput) {
      form.setError('seasonEndsOn', { message: 'Szezon vége formátuma érvénytelen.' }, { shouldFocus: true })
    }
  }

  return (
    <>
      <form onSubmit={(event) => void form.handleSubmit(send, refused)(event)} noValidate className="flex min-w-0 flex-col gap-4 md:gap-5">
        <div className="grid items-stretch gap-4 md:gap-5 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4 md:gap-5">
            <FormCard title="Alapadatok">
              {/* Two fields side by side, each at least 220 px wide (one under the other when narrower), as drawn. */}
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] items-start gap-x-4 gap-y-7">
                <LabeledField label="Név" error={errors.name?.message}>
                  {(field) => <input {...field} autoComplete="off" className={inputClass} {...form.register('name')} />}
                </LabeledField>
                {isNew ? (
                  <LabeledField
                    label="LuckPerms csoport"
                    hint="A LuckPerms csoport neve, ahogy a játékban van. Később nem módosítható."
                    error={errors.group?.message}
                  >
                    {(field) => (
                      <input
                        {...field}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className={cn(inputClass, 'font-mono md:pointer-fine:text-[13px]')}
                        {...form.register('group')}
                      />
                    )}
                  </LabeledField>
                ) : (
                  <LabeledField label="LuckPerms csoport">
                    {(field) => (
                      // Fixed once the rank is made: disabled, not just read-only, so it takes no click, caret or Tab stop
                      // (owner, 2026-12-04). Not registered: the group stays in the form's default values for the schema.
                      <div className={readOnlyInputClass}>
                        <input
                          {...field}
                          disabled
                          value={values.group}
                          className="h-10.5 min-w-0 flex-1 bg-transparent outline-none max-md:text-base"
                        />
                        <FontAwesomeIcon icon={faLock} className="size-3.5 shrink-0" aria-hidden="true" />
                      </div>
                    )}
                  </LabeledField>
                )}
              </div>
              <RankColorField form={form} values={values} luckpermsLabel={luckpermsLabel(isNew, luckpermsColor)} />
            </FormCard>

            <FormCard title="Ár és elérhetőség">
              <RankPriceFields form={form} values={values} />
              <RankSeasonField form={form} values={values} />
            </FormCard>

            <FormCard title="Képek" className="flex-1">
              {children(values)}
            </FormCard>
          </div>

          <RankDetailsCard form={form} details={values.details} view={detailsView} onViewChange={setDetailsView} />
        </div>

        {footer(form, busy, () => setPreviewOpen(true))}
      </form>

      {/* grid-cols-1 (minmax(0, 1fr)): the card's one-line in-game row must not widen the popup on a narrow phone. */}
      <PopupDialog title="Előnézet" open={previewOpen} onOpenChange={setPreviewOpen} className="grid-cols-1 sm:max-w-110">
        <RankLivePreview values={values} luckpermsColor={luckpermsColor} {...previewImages} />
      </PopupDialog>
    </>
  )
}
