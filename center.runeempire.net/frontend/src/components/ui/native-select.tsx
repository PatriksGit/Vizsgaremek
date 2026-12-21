import { faChevronDown } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type * as React from 'react'

import { cn } from 'cn'

type NativeSelectProps = Omit<React.ComponentProps<'select'>, 'size'> & {
  /** `sm`: a narrower inside on phones, for three filters side by side (the Management players page). */
  size?: 'sm' | 'default'
  /** The wrapper's classes: its width and place in the row. The select fills it. */
  className?: string
}

/**
 * shadcn's native-select (base-nova; review 2026-12-04 M-K2), in the Management filters' look: the browser's own
 * select (its own picker on phones, arrow keys and type-ahead), 44 px, 16 px text on touch screens (no zoom on focus), on the
 * card colour, with a FontAwesome chevron drawn over its right side in place of the browser's arrow. No visible label:
 * pass `aria-label`. Only what the app uses (no OptGroup, no Option wrapper: plain `<option>` children).
 */
function NativeSelect({ className, size = 'default', ...props }: NativeSelectProps) {
  return (
    <div data-slot="native-select-wrapper" data-size={size} className={cn('group/native-select relative flex', className)}>
      <select
        data-slot="native-select"
        className={cn(
          'min-h-11 w-full min-w-0 cursor-pointer appearance-none rounded-[10px] border border-field-line bg-card pr-9.5 pl-3.5 text-base font-semibold text-foreground transition-colors outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/30 disabled:cursor-default disabled:opacity-60 md:pointer-fine:text-sm',
          size === 'sm' && 'max-md:pr-7.5 max-md:pl-3',
          // A filter that is on shows it (an empty value is "mind").
          props.value && 'border-primary/50 text-primary',
        )}
        {...props}
      />
      <FontAwesomeIcon
        icon={faChevronDown}
        aria-hidden="true"
        data-slot="native-select-icon"
        className={cn(
          'pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground',
          size === 'sm' && 'max-md:right-2.25',
        )}
      />
    </div>
  )
}

export { NativeSelect }
