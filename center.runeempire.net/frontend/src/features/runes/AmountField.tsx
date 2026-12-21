import { textBoxLook } from '@/components/app/interactive'
import { LabeledField } from '@/components/app/LabeledField'
import { NumberInput } from '@/components/app/NumberInput'
import { cn } from '@/lib/utils'

type AmountFieldProps = {
  /** The text box's id: the page puts the focus there. */
  id: string
  /** As typed: the page checks it on Küldés. */
  value: string
  onChange: (text: string) => void
  error?: string
}

/** How many runes go. */
export function AmountField({ id, value, onChange, error }: AmountFieldProps) {
  return (
    <LabeledField id={id} label="Mennyit?" error={error}>
      {(field) => (
        // A container: where large text leaves the number no room, the "rúna" after it goes (the popup still names it).
        <div className="@container relative">
          <NumberInput
            {...field}
            spaces
            // As many digits as parseRuneAmount reads: anything cut here is far above every balance.
            maxLength={15}
            autoComplete="off"
            placeholder="0"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className={cn(textBoxLook, 'h-14 pr-16 pl-4 text-lg font-bold tabular-nums @max-[14rem]:pr-4')}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted-foreground @max-[14rem]:hidden"
          >
            rúna
          </span>
        </div>
      )}
    </LabeledField>
  )
}
