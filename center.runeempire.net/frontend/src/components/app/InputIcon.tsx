import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { cn } from '@/lib/utils'

/** The quiet icon at a field's left edge, in a `relative` box with the input. `className` places it (`left-4`). */
export function InputIcon({ icon, className }: { icon: IconDefinition; className: string }) {
  return (
    <FontAwesomeIcon
      icon={icon}
      aria-hidden="true"
      className={cn('pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted-foreground', className)}
    />
  )
}
