import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** The centred block of an empty list (artboard JatekosokUres): the icon tile, the title, one line, an optional action. */
export function EmptyState({
  icon,
  title,
  text,
  as: Title = 'p',
  children,
}: {
  icon: IconDefinition
  title: string
  text?: ReactNode
  /** h1 when the block is all the page has (an unknown player). */
  as?: 'p' | 'h1'
  children?: ReactNode
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-5 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-[12px] border border-line bg-raised text-muted-foreground">
        <FontAwesomeIcon icon={icon} className="size-5" aria-hidden="true" />
      </span>
      <Title className={cn('font-bold text-foreground', Title === 'h1' ? 'font-heading text-3xl' : 'text-base')}>{title}</Title>
      {text && <p className="max-w-85 text-sm text-muted-foreground">{text}</p>}
      {children && <div className="mt-1.5">{children}</div>}
    </div>
  )
}
