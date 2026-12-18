import { faCircleCheck, faCircleExclamation, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

const TONES = {
  danger: { box: 'border-danger/35 bg-danger/10', icon: 'text-danger', mark: faCircleExclamation },
  warn: { box: 'border-warn/35 bg-warn/10', icon: 'text-warn', mark: faTriangleExclamation },
  ok: { box: 'border-ok/35 bg-ok/10', icon: 'text-ok', mark: faCircleCheck },
}

/**
 * The one boxed message of the site, for what stays true while the player reads it (a warning, a transfer that may have
 * gone, a part that cannot go on). A failed request is a toast (lib/toastError), a wrong field says so itself (FieldError).
 */
export function Notice({ tone, className, children, ...props }: ComponentProps<'div'> & { tone: keyof typeof TONES }) {
  const look = TONES[tone]
  return (
    <div className={cn('flex items-start gap-3 rounded-[10px] border px-4 py-3 text-sm text-foreground', look.box, className)} {...props}>
      <FontAwesomeIcon icon={look.mark} aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', look.icon)} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
    </div>
  )
}
