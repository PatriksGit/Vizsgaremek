import { useId } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import { hintClass } from '@/components/app/fieldText'
import { Markdown } from '@/components/app/Markdown'
import { FieldError } from '@/components/ui/field'
import { FormCard } from '@/features/management/shared/cards'
import { Segmented } from '@/features/management/shared/controls'
import { inputClass } from '@/features/management/shared/look'
import { cn } from '@/lib/utils'

import type { RankFormValues } from './rankSchema'

/** The card's two views: the Markdown as typed, or drawn the way the shop shows it. */
export type DetailsView = 'text' | 'preview'

/**
 * "Mit kap a játékos?": the rank's description. The textarea stays mounted (hidden) in the preview, so react-hook-form
 * keeps it registered. The form holds the `view`: a refused description has to bring the textarea back.
 */
export function RankDetailsCard({
  form,
  details,
  view,
  onViewChange,
}: {
  form: UseFormReturn<RankFormValues>
  /** The description as typed. */
  details: string
  view: DetailsView
  onViewChange: (view: DetailsView) => void
}) {
  const id = useId()
  const error = form.formState.errors.details?.message

  return (
    <FormCard title="Mit kap a játékos?">
      <div className="flex flex-1 flex-col gap-2">
        <Segmented
          legend="Nézet"
          name={`${id}-view`}
          options={[
            { value: 'text', label: 'Szöveg' },
            { value: 'preview', label: 'Előnézet' },
          ]}
          value={view}
          onChange={onViewChange}
        />
        <textarea
          rows={10}
          hidden={view === 'preview'}
          aria-label="Leírás"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
          className={cn(inputClass, 'min-h-65 flex-1 resize-y py-3 font-mono leading-relaxed md:pointer-fine:text-[13px]')}
          placeholder={'# Mit kapsz?\n- Színes név a chatben\n- …'}
          {...form.register('details')}
        />
        {view === 'preview' && (
          <div className="min-h-65 flex-1 overflow-auto rounded-[10px] border border-field-line bg-background p-4 text-sm">
            {details.trim() ? <Markdown>{details}</Markdown> : <p className="text-muted-foreground">Nincs még leírás.</p>}
          </div>
        )}
        <p id={`${id}-hint`} className={hintClass}>
          Markdown: # címsor, - lista, **félkövér**.
        </p>
        <FieldError id={`${id}-error`}>{error}</FieldError>
      </div>
    </FormCard>
  )
}
