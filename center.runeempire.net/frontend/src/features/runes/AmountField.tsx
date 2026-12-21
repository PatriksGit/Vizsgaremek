import { textBoxLook } from '@/components/app/interactive'
import { NumberInput } from '@/components/app/NumberInput'
import { FieldError } from '@/components/ui/field'
import { cn } from '@/lib/utils'

type AmountFieldProps = {
  /** The text box's id; the error's is made from it. */
  id: string
  /** As typed: the page checks it on Küldés. */
  value: string
  onChange: (text: string) => void
  error?: string
}

/** How many runes go. */
export function AmountField({ id, value, onChange, error }: AmountFieldProps) {
  const errorId = `${id}-error`

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-soft">
        Mennyit?
      </label>
      {/* A container: where large text leaves the number no room, the "rúna" after it goes (the popup still names it). */}
      <div className="@container relative">
        <NumberInput
          id={id}
          spaces
          // As many digits as parseRuneAmount reads: anything cut here is far above every balance.
          maxLength={15}
          autoComplete="off"
          placeholder="0"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error !== undefined}
          aria-describedby={error && errorId}
          className={cn(textBoxLook, 'h-14 pr-16 pl-4 text-lg font-bold tabular-nums @max-[14rem]:pr-4')}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted-foreground @max-[14rem]:hidden"
        >
          rúna
        </span>
      </div>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  )
}
